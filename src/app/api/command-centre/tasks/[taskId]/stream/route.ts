export const runtime = 'nodejs'

import { NextRequest, NextResponse } from 'next/server'
import path from 'path'
import { getTask, updateTask, appendTaskOutput, updateAgent, getAgent, getRoom, createMessage } from '@/lib/db/db'
import { spawnStreaming } from '@/lib/process-runner'
import { PROJECTS_ROOT } from '@/lib/constants'

type Params = { params: Promise<{ taskId: string }> }

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { taskId } = await params
    const task = getTask(taskId)
    if (!task) return NextResponse.json({ error: 'Task not found' }, { status: 404 })

    const encoder = new TextEncoder()

    // If already finished, replay accumulated output then close
    if (task.finished_at) {
      const stream = new ReadableStream({
        start(controller) {
          const send = (type: string, data: string) => {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type, data })}\n\n`))
          }
          send('start', JSON.stringify({ taskId, projectId: task.project_id, replay: true }))
          if (task.output) send('stdout', task.output)
          const exitCode = task.status === 'done' ? 0 : task.status === 'killed' ? -1 : 1
          send('exit', String(exitCode))
          send('done', task.status)
          controller.close()
        },
      })
      return new Response(stream, sseHeaders())
    }

    // If the task was just created (no pid yet) but dispatch is about to spawn it via
    // setImmediate, wait up to 3 seconds for the pid to appear before deciding to spawn ourselves.
    let resolvedTask = task
    if (resolvedTask.pid === null || resolvedTask.pid === undefined) {
      for (let i = 0; i < 6; i++) {
        await new Promise(r => setTimeout(r, 500))
        const refreshed = getTask(taskId)
        if (!refreshed) break
        resolvedTask = refreshed
        if (resolvedTask.pid !== null && resolvedTask.pid !== undefined) break
        if (resolvedTask.finished_at !== null) break
      }
    }

    // If task finished during the wait (very fast task), replay it
    if (resolvedTask.finished_at) {
      const stream = new ReadableStream({
        start(controller) {
          const send = (type: string, data: string) => {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type, data })}\n\n`))
          }
          send('start', JSON.stringify({ taskId, projectId: resolvedTask.project_id, replay: true }))
          if (resolvedTask.output) send('stdout', resolvedTask.output)
          const exitCode = resolvedTask.status === 'done' ? 0 : resolvedTask.status === 'killed' ? -1 : 1
          send('exit', String(exitCode))
          send('done', resolvedTask.status)
          controller.close()
        },
      })
      return new Response(stream, sseHeaders())
    }

    // Task already spawned by dispatch route (has a pid) — poll DB for live output
    // instead of spawning a second process.
    if (resolvedTask.pid !== null && resolvedTask.pid !== undefined) {
      const liveTask = resolvedTask
      let pollingInterval: ReturnType<typeof setInterval> | undefined

      const stream = new ReadableStream({
        start(controller) {
          const send = (type: string, data: string) => {
            try {
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type, data })}\n\n`))
            } catch { /* client disconnected */ }
          }

          send('start', JSON.stringify({ taskId, projectId: liveTask.project_id, pid: liveTask.pid }))

          // Send all output accumulated so far
          let sentLength = 0
          const initialTask = getTask(taskId)
          if (initialTask?.output) {
            send('stdout', initialTask.output)
            sentLength = initialTask.output.length
          }

          // Poll DB for new output every 400ms
          pollingInterval = setInterval(() => {
            try {
              const current = getTask(taskId)
              if (!current) {
                clearInterval(pollingInterval)
                try { controller.close() } catch { /* already closed */ }
                return
              }

              // Stream any new output since last poll
              if (current.output.length > sentLength) {
                send('stdout', current.output.slice(sentLength))
                sentLength = current.output.length
              }

              // Task finished — send final events and close
              if (current.finished_at !== null) {
                clearInterval(pollingInterval)
                const exitCode = current.status === 'done' ? 0 : current.status === 'killed' ? null : 1
                send('exit', String(exitCode ?? -1))
                send('done', current.status)
                try { controller.close() } catch { /* already closed */ }
              }
            } catch { clearInterval(pollingInterval) }
          }, 400)
        },

        cancel() {
          if (pollingInterval) clearInterval(pollingInterval)
        },
      })

      return new Response(stream, sseHeaders())
    }

    // Not finished and no pid — spawn the claude process (full_prompt via stdin)
    const projectPath = path.join(PROJECTS_ROOT, task.project_id)
    let outputBuffer = ''

    // Check if agent or room has tool auto-approve enabled
    const agent = getAgent(task.agent_id)
    const room = getRoom(task.room_id)
    const allowTools = agent?.allow_tools === 1 || room?.allow_tools === 1

    const stream = new ReadableStream({
      start(controller) {
        const send = (type: string, data: string) => {
          try {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type, data })}\n\n`))
          } catch { /* client disconnected */ }
        }

        // Validate project directory exists before spawning
        try {
          const fs = require('fs') as typeof import('fs')
          if (!fs.existsSync(projectPath)) {
            send('stderr', `Error: project directory not found: ${projectPath}\nMake sure a project is selected and its folder exists.`)
            updateTask(taskId, { status: 'error', finished_at: Date.now() })
            updateAgent(task.agent_id, { status: 'idle', current_pid: null })
            send('done', 'error')
            controller.close()
            return
          }
        } catch { /* ignore fs check failure, let spawn surface the error */ }

        send('start', JSON.stringify({ taskId, projectId: task.project_id }))

        const claudeArgs = allowTools
          ? ['--print', '--dangerously-skip-permissions']
          : ['--print']

        let child: ReturnType<typeof spawnStreaming>
        try {
          child = spawnStreaming(
            {
              command: 'claude',
              args: claudeArgs,
              cwd: projectPath,
              stdinData: task.full_prompt,
              shell: true, // required on Windows where 'claude' is a .cmd script
            },
            (type, data) => {
              send(type, data)
              outputBuffer += data
              appendTaskOutput(taskId, data)
            },
            (code) => {
              const status = code === 0 ? 'done' : (code === null ? 'killed' : 'error')
              updateTask(taskId, { status, finished_at: Date.now() })
              updateAgent(task.agent_id, { status: 'idle', current_pid: null })

              if (status !== 'killed') {
                try {
                  const agentRow = getAgent(task.agent_id)
                  const roomRow = getRoom(task.room_id)
                  if (agentRow && roomRow) {
                    createMessage({
                      agent_id: task.agent_id,
                      agent_name: agentRow.name,
                      room_id: task.room_id,
                      room_name: roomRow.name,
                      task_id: taskId,
                      project_id: task.project_id,
                      content: extractSummary(outputBuffer, status as 'done' | 'error'),
                      type: status === 'done' ? 'done' : 'error',
                    })
                  }
                } catch { /* non-critical */ }
              }

              send('exit', String(code ?? -1))
              send('done', status)
              try { controller.close() } catch { /* already closed */ }
            },
          )
        } catch (spawnErr) {
          const msg = `Failed to start claude: ${spawnErr instanceof Error ? spawnErr.message : String(spawnErr)}`
          send('stderr', msg)
          updateTask(taskId, { status: 'error', finished_at: Date.now() })
          updateAgent(task.agent_id, { status: 'idle', current_pid: null })
          send('done', 'error')
          controller.close()
          return
        }

        const pid = child.pid ?? null
        if (pid) updateTask(taskId, { pid })
        updateAgent(task.agent_id, { status: 'running', current_pid: pid ?? undefined })
      },

      cancel() {
        // Client disconnected — task keeps running, output accumulates in DB
      },
    })

    return new Response(stream, sseHeaders())
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

function sseHeaders() {
  return {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    },
  }
}

function extractSummary(output: string, status: 'done' | 'error'): string {
  // Strip ANSI escape codes
  const clean = output.replace(/\x1b\[[0-9;]*[mGKHF]/g, '').trim()
  if (!clean) return status === 'done' ? 'Task completed with no output.' : 'Task failed with no output.'

  // Look for explicit agent summary marker (preferred)
  const markerMatch = clean.match(/AGENT_SUMMARY:\s*(.+?)(?:\n|$)/i)
  if (markerMatch?.[1]?.trim()) return markerMatch[1].trim()

  // Fallback: detect common intent patterns from last paragraph
  const paragraphs = clean.split(/\n{2,}/).map(p => p.trim()).filter(Boolean)
  const last = paragraphs.at(-1) ?? clean
  const snippet = last.length > 400 ? last.slice(0, 400) + '…' : last

  // Hint the user if it looks like a blocked/question state
  const looksBlocked = /\bpermission|approve|grant|confirm|clarif|cannot|unable|blocked\b/i.test(snippet)
  if (looksBlocked && status === 'done') {
    return `⚠️ ${snippet}`
  }
  return snippet
}
