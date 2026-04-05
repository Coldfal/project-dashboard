import path from 'path'
import fs from 'fs'
import {
  getAgent,
  getRoom,
  createTask,
  updateAgent,
  updateTask,
  appendTaskOutput,
  createMessage,
  getTask,
} from '@/lib/db/db'
import { buildContextPrompt } from '@/lib/prompt-builder'
import { spawnStreaming } from '@/lib/process-runner'
import { PROJECTS_ROOT } from '@/lib/constants'
import { computeTaskCost } from '@/lib/cost'
import { readSettings } from '@/lib/settings'
import { appendMemory } from '@/lib/memory'
import { sendNotification } from '@/lib/notification-webhook'

export interface InternalDispatchParams {
  agentId: string
  roomId: string
  projectId: string
  prompt: string
  stepId?: string       // linked orchestration step (for HITL messages)
  allowNoProject?: boolean  // skip project folder check (for Master chat dispatches)
  onComplete?: (taskId: string, status: string, output: string) => void
}

/**
 * Dispatch a task to an agent internally (no HTTP round-trip).
 * Returns taskId immediately. Actual execution begins via setImmediate.
 */
export function internalDispatch(params: InternalDispatchParams): string {
  const { agentId, roomId, projectId, prompt, stepId, allowNoProject, onComplete } = params

  const agent = getAgent(agentId)
  if (!agent) throw new Error(`Agent ${agentId} not found`)

  const room = getRoom(roomId)
  if (!room) throw new Error(`Room ${roomId} not found`)

  let projectPath: string
  if (allowNoProject || !projectId) {
    projectPath = PROJECTS_ROOT
  } else {
    projectPath = path.join(PROJECTS_ROOT, projectId)
    if (!fs.existsSync(projectPath)) {
      throw new Error(`Project folder not found: ${projectPath}`)
    }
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

  const allowTools = agent.allow_tools === 1 || (room.allow_tools === 1)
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

          let output = ''
          try {
            const agentRow = getAgent(agentId)
            const roomRow = getRoom(roomId)
            output = (getTask(task.id)?.output ?? '')

            // Cost tracking
            try {
              const settings = readSettings()
              const cost = computeTaskCost(task.full_prompt, output, settings)
              updateTask(task.id, cost)
            } catch { /* non-critical */ }

            // Persistent memory — write if agent output contains WORKFLOW_MEMORY: marker
            try {
              if (output.includes('WORKFLOW_MEMORY:')) {
                appendMemory(roomId, output)
              }
            } catch { /* non-critical */ }

            if (agentRow && roomRow) {
              const summary = extractSummary(output, status as 'done' | 'error')

              // HITL — if output requests human help, create an action_required message
              const hitlMatch = output.replace(/\x1b\[[0-9;]*[mGKHF]/g, '').match(/NEEDS_HUMAN:\s*([\s\S]+?)(?:\n\n|$)/i)
              if (hitlMatch?.[1]?.trim() && status === 'done') {
                try {
                  createMessage({
                    agent_id: agentId,
                    agent_name: agentRow.name,
                    room_id: roomId,
                    room_name: roomRow.name,
                    task_id: task.id,
                    step_id: stepId,
                    project_id: projectId,
                    content: hitlMatch[1].trim(),
                    type: 'action_required',
                  })
                } catch { /* non-critical */ }
              }

              createMessage({
                agent_id: agentId,
                agent_name: agentRow.name,
                room_id: roomId,
                room_name: roomRow.name,
                task_id: task.id,
                project_id: projectId,
                content: summary,
                type: status === 'done' ? 'done' : 'error',
              })

              // Outbound notification
              try {
                sendNotification({
                  event: status === 'done' ? 'task.done' : 'task.error',
                  taskId: task.id,
                  roomId,
                  status,
                  summary,
                  triggeredAt: new Date().toISOString(),
                })
              } catch { /* non-critical */ }
            }
          } catch { /* non-critical */ }

          try {
            onComplete?.(task.id, status, output)
          } catch { /* non-critical */ }
        },
      )
      const pid = child.pid ?? null
      if (pid) updateTask(task.id, { pid })
      updateAgent(agentId, { current_pid: pid ?? undefined })
    } catch (err) {
      updateTask(task.id, { status: 'error', finished_at: Date.now() })
      updateAgent(agentId, { status: 'idle', current_pid: null })
      appendTaskOutput(task.id, `Failed to start: ${err}`)
      try {
        onComplete?.(task.id, 'error', `Failed to start: ${err}`)
      } catch { /* non-critical */ }
    }
  })

  return task.id
}

export function extractSummary(output: string, status: 'done' | 'error'): string {
  const clean = output.replace(/\x1b\[[0-9;]*[mGKHF]/g, '').trim()
  if (!clean) return status === 'done' ? 'Task completed with no output.' : 'Task failed with no output.'
  const markerMatch = clean.match(/AGENT_SUMMARY:\s*(.+?)(?:\n|$)/i)
  if (markerMatch?.[1]?.trim()) return markerMatch[1].trim()
  const paragraphs = clean.split(/\n{2,}/).map(p => p.trim()).filter(Boolean)
  const last = paragraphs.at(-1) ?? clean
  const snippet = last.length > 400 ? last.slice(0, 400) + '…' : last
  return /\bpermission|approve|grant|cannot|unable|blocked\b/i.test(snippet) ? `⚠️ ${snippet}` : snippet
}
