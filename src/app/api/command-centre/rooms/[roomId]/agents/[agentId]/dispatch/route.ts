export const runtime = 'nodejs'

import path from 'path'
import fs from 'fs'
import { NextRequest, NextResponse } from 'next/server'
import { getAgent, getRoom, updateAgent, updateTask, createTask, appendTaskOutput, createMessage } from '@/lib/db/db'
import { buildContextPrompt } from '@/lib/prompt-builder'
import { spawnStreaming } from '@/lib/process-runner'
import { PROJECTS_ROOT } from '@/lib/constants'

type Params = { params: Promise<{ roomId: string; agentId: string }> }

export async function POST(req: NextRequest, { params }: Params) {
  try {
    const { roomId, agentId } = await params
    const { prompt, projectId } = await req.json() as { prompt: string; projectId: string }

    if (!prompt?.trim()) return NextResponse.json({ error: 'prompt required' }, { status: 400 })
    if (!projectId?.trim()) return NextResponse.json({ error: 'projectId required' }, { status: 400 })

    const agent = getAgent(agentId)
    if (!agent) return NextResponse.json({ error: 'Agent not found' }, { status: 404 })
    if (agent.status === 'running') {
      return NextResponse.json({ error: 'Agent is already running a task' }, { status: 409 })
    }

    const projectPath = path.join(PROJECTS_ROOT, projectId)
    if (!fs.existsSync(projectPath)) {
      return NextResponse.json({ error: `Project folder not found: ${projectPath}` }, { status: 400 })
    }

    const { fullPrompt } = buildContextPrompt({ agentId, roomId, projectId, userPrompt: prompt })

    const task = createTask({
      agent_id: agentId,
      room_id: roomId,
      project_id: projectId,
      prompt: prompt.trim(),
      full_prompt: fullPrompt,
      pid: null,
    })

    updateAgent(agentId, { status: 'running' })

    // Spawn the process immediately in the background — do NOT wait for the stream to open.
    // Output accumulates in DB so the terminal can replay it at any time.
    const room = getRoom(roomId)
    const allowTools = agent.allow_tools === 1 || (room?.allow_tools === 1)
    const claudeArgs = allowTools ? ['--print', '--dangerously-skip-permissions'] : ['--print']

    setImmediate(() => {
      try {
        const child = spawnStreaming(
          { command: 'claude', args: claudeArgs, cwd: projectPath, stdinData: fullPrompt, shell: true },
          (_type, data) => { appendTaskOutput(task.id, data) },
          (code) => {
            const status = code === 0 ? 'done' : (code === null ? 'killed' : 'error')
            updateTask(task.id, { status, finished_at: Date.now() })
            updateAgent(agentId, { status: 'idle', current_pid: null })
            // Post to agent comms
            let taskOutput = ''
            try {
              const agentRow = getAgent(agentId)
              const roomRow = getRoom(roomId)
              if (agentRow && roomRow) {
                taskOutput = (require('@/lib/db/db').getTask(task.id)?.output ?? '') as string
                createMessage({
                  agent_id: agentId,
                  agent_name: agentRow.name,
                  room_id: roomId,
                  room_name: roomRow.name,
                  task_id: task.id,
                  project_id: projectId,
                  content: extractSummary(taskOutput, status as 'done' | 'error'),
                  type: status === 'done' ? 'done' : 'error',
                })
              }
            } catch { /* non-critical */ }
            // Orchestration trigger: if Master/Orchestrator agent outputs a plan, execute it
            try {
              const agentRow = getAgent(agentId)
              if (
                agentRow &&
                agentRow.role.toLowerCase().includes('orchestrat') &&
                status !== 'killed' &&
                taskOutput.match(/ORCHESTRATION_PLAN:/i)
              ) {
                const { parseOrchestrationPlan, executeOrchestrationPlan } = require('@/lib/orchestration')
                const planSteps = parseOrchestrationPlan(taskOutput)
                if (planSteps && planSteps.length > 0) {
                  executeOrchestrationPlan(planSteps, task.id, agentId, roomId, projectId)
                }
              }
            } catch { /* non-critical — orchestration failure must not crash the dispatch */ }
          },
        )
        const pid = child.pid ?? null
        if (pid) updateTask(task.id, { pid })
        updateAgent(agentId, { current_pid: pid ?? undefined })
      } catch (err) {
        // Spawn failed — mark task as error so it doesn't stay stuck
        updateTask(task.id, { status: 'error', finished_at: Date.now() })
        updateAgent(agentId, { status: 'idle', current_pid: null })
        appendTaskOutput(task.id, `Failed to start: ${err}`)
      }
    })

    return NextResponse.json({ taskId: task.id })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

function extractSummary(output: string, status: 'done' | 'error'): string {
  const clean = output.replace(/\x1b\[[0-9;]*[mGKHF]/g, '').trim()
  if (!clean) return status === 'done' ? 'Task completed with no output.' : 'Task failed with no output.'
  const markerMatch = clean.match(/AGENT_SUMMARY:\s*(.+?)(?:\n|$)/i)
  if (markerMatch?.[1]?.trim()) return markerMatch[1].trim()
  const paragraphs = clean.split(/\n{2,}/).map(p => p.trim()).filter(Boolean)
  const last = paragraphs.at(-1) ?? clean
  const snippet = last.length > 400 ? last.slice(0, 400) + '…' : last
  return /\bpermission|approve|grant|cannot|unable|blocked\b/i.test(snippet) ? `⚠️ ${snippet}` : snippet
}
