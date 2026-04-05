import {
  getAllAgents,
  getAgent,
  getTask,
  createOrchestrationPlan,
  createOrchestrationStep,
  getOrchestrationSteps,
  updateOrchestrationStep,
  updateOrchestrationPlan,
  sumPlanCost,
  getMasterAgent,
  getResolvedHitlByStep,
  resolveStaleHitlForPlan,
  createRoom,
  createAgent,
  getRoomByName,
  createMessage,
} from '@/lib/db/db'
import { internalDispatch } from './internal-dispatch'
import { sendNotification } from './notification-webhook'
import { readSettings } from './settings'
import type { OrchestrationStep } from './db/types'

export interface PlanStep {
  id: string              // user-defined key like "1", "step-1"
  agent: string           // agent name to look up
  prompt: string
  depends_on: string[]
  // Provision-only fields (type === 'provision')
  type?: 'task' | 'provision'
  room?: string           // room name to add the agent to (created if missing)
  role?: string           // agent role description
  system_prompt?: string  // agent system prompt
  reason?: string         // why this agent is needed
}

interface ProvisionSpec {
  room: string
  role: string
  system_prompt: string
  reason: string
}

// ── Plan parsing ───────────────────────────────────────────────────────────────

export function parseOrchestrationPlan(output: string): PlanStep[] | null {
  const clean = output.replace(/\x1b\[[0-9;]*[mGKHF]/g, '')

  // Try fenced: ORCHESTRATION_PLAN:\n```json\n[...]\n```
  const fenced = clean.match(/ORCHESTRATION_PLAN:\s*\n```(?:json)?\s*\n([\s\S]*?)\n```/i)
  if (fenced?.[1]) {
    try {
      const p = JSON.parse(fenced[1].trim())
      if (Array.isArray(p) && p.length > 0) return p as PlanStep[]
    } catch { /* fall through */ }
  }

  // Try bare array after marker
  const markerIdx = clean.search(/ORCHESTRATION_PLAN:/i)
  if (markerIdx !== -1) {
    const after = clean.slice(markerIdx)
    const arr = after.match(/(\[[\s\S]*?\])/)
    if (arr?.[1]) {
      try {
        const p = JSON.parse(arr[1])
        if (Array.isArray(p) && p.length > 0) return p as PlanStep[]
      } catch { /* fall through */ }
    }
  }

  return null
}

export function isDoneSentinel(output: string): boolean {
  return /ORCHESTRATION_DONE/i.test(output.replace(/\x1b\[[0-9;]*[mGKHF]/g, ''))
}

// ── Helpers ────────────────────────────────────────────────────────────────────

function sleep(ms: number) { return new Promise<void>(r => setTimeout(r, ms)) }

function cleanOutput(s: string) { return s.replace(/\x1b\[[0-9;]*[mGKHF]/g, '').trim() }

function findTransitiveDependents(failedKey: string, steps: OrchestrationStep[]): string[] {
  const affected = new Set<string>()
  const queue = [failedKey]
  while (queue.length > 0) {
    const key = queue.shift()!
    for (const s of steps) {
      const deps = JSON.parse(s.depends_on || '[]') as string[]
      if (deps.includes(key) && !affected.has(s.step_key)) {
        affected.add(s.step_key)
        queue.push(s.step_key)
      }
    }
  }
  return Array.from(affected)
}

/** Build the prompt Master receives after each phase completes */
function buildCheckpointPrompt(
  completedSteps: OrchestrationStep[],
  originalTask: string,
  roundIndex: number,
): string {
  const stepSections = completedSteps.map(step => {
    let output = ''
    if (step.task_id) {
      const task = getTask(step.task_id)
      output = task?.output ? cleanOutput(task.output) : '(no output)'
      if (output.length > 2000) output = output.slice(0, 2000) + '\n…[truncated]'
    }
    return `### Step "${step.step_key}" — ${step.agent_name} (${step.status.toUpperCase()})\n${output}`
  }).join('\n\n---\n\n')

  return `[ORCHESTRATION CHECKPOINT — Round ${roundIndex}]

You are the Master Orchestrator reviewing completed work before deciding what to do next.

## Original Task
${originalTask}

## Completed Steps This Phase
${stepSections}

---

Based on these results, decide what to do next:

Option A — More work needed: output a new plan for the next steps.
Option B — User action required: If you detect that a blocker (missing credentials, approval needed, manual configuration, etc.) requires direct human intervention, output this INSTEAD of declaring done:
  NEEDS_HUMAN: <specific request explaining exactly what you need from the user and why>
Option C — Task is complete (or cannot proceed): output ORCHESTRATION_DONE: <brief reason>

For Option B (NEEDS_HUMAN), be very clear about:
- What specific information or action you need
- Why it's needed (which step/agent requires it)
- Any format or details about how the user should provide it
Example: NEEDS_HUMAN: Please provide Samsung Seller Portal API credentials (client_id, secret_key). These are required for the deployment phase to complete.

If you choose Option A, use this EXACT format at the END of your response:

ORCHESTRATION_PLAN:
\`\`\`json
[
  {
    "id": "1",
    "agent": "AgentName",
    "prompt": "Detailed task for this agent, informed by the completed steps above...",
    "depends_on": []
  }
]
\`\`\`

AGENT_SUMMARY: <first-person summary of what was accomplished and what you decided>`
}

/** Create a DB orchestration step from a parsed plan step, handling provision type. */
function seedStep(step: PlanStep, planId: string, stepIndex: number, round: number): void {
  const roundKey = `r${round}-${step.id}`
  const depsJson = JSON.stringify((step.depends_on ?? []).map(k => `r${round}-${k}`))
  if (step.type === 'provision') {
    const spec: ProvisionSpec = {
      room: step.room ?? 'Command Centre',
      role: step.role ?? '',
      system_prompt: step.system_prompt ?? '',
      reason: step.reason ?? '',
    }
    createOrchestrationStep({
      plan_id: planId, step_index: stepIndex, step_key: roundKey,
      agent_name: step.agent, prompt: JSON.stringify(spec),
      depends_on: depsJson, round, step_type: 'provision',
    })
  } else {
    createOrchestrationStep({
      plan_id: planId, step_index: stepIndex, step_key: roundKey,
      agent_name: step.agent, prompt: step.prompt,
      depends_on: depsJson, round,
    })
  }
}

/** Execute a provision spec: find-or-create room, create agent, return new agent id. */
function executeProvision(agentName: string, spec: ProvisionSpec, projectId: string): string {
  const targetRoom = getRoomByName(spec.room) ?? createRoom({
    name: spec.room, description: spec.reason, theme: 'slate', context_md: '', project_id: projectId,
  })
  const newAgent = createAgent({
    room_id: targetRoom.id,
    name: agentName,
    role: spec.role,
    system_prompt: spec.system_prompt,
  })
  return newAgent.id
}

// ── Execution engine ───────────────────────────────────────────────────────────

/**
 * Dynamic orchestration: after each phase of steps completes, Master reviews
 * the results and decides whether to continue (with a new set of steps) or stop.
 *
 * This means Master is consulted after every phase — it can change direction,
 * add steps, or declare the task complete based on what actually happened.
 */
export function executeOrchestrationPlan(
  initialSteps: PlanStep[],
  masterTaskId: string,
  masterAgentId: string,
  roomId: string,
  projectId: string,
): void {
  const plan = createOrchestrationPlan({
    master_task_id: masterTaskId,
    master_agent_id: masterAgentId,
    room_id: roomId,
    project_id: projectId,
  })

  // Seed with round-0 steps from initial Master plan
  let stepCounter = 0
  for (const step of initialSteps) {
    seedStep(step, plan.id, stepCounter++, 0)
  }

  setImmediate(async () => {
    let roundIndex = 0

    // Get original task prompt for checkpoint context
    const originalTask = getTask(masterTaskId)?.prompt ?? '(unknown task)'

    while (true) {
      // ── 1. Update running steps ──────────────────────────────────────────────
      const allSteps = getOrchestrationSteps(plan.id)

      // Resume waiting steps whose HITL message has been resolved
      for (const step of allSteps.filter(s => s.status === 'waiting')) {
        const hitl = getResolvedHitlByStep(step.id)
        if (!hitl) continue

        // ── Provision approval ──────────────────────────────────────────────────
        if (step.step_type === 'provision') {
          const approved = /^(yes|y|approve|ok)\b/i.test(hitl.user_reply.trim())
          if (approved) {
            try {
              const spec = JSON.parse(step.prompt) as ProvisionSpec
              const newAgentId = executeProvision(step.agent_name, spec, projectId)
              updateOrchestrationStep(step.id, { status: 'done', agent_id: newAgentId, finished_at: Date.now() })
            } catch {
              updateOrchestrationStep(step.id, { status: 'error', finished_at: Date.now() })
            }
          } else {
            updateOrchestrationStep(step.id, { status: 'skipped', finished_at: Date.now() })
            const dependents = findTransitiveDependents(step.step_key, allSteps)
            for (const depKey of dependents) {
              const dep = allSteps.find(x => x.step_key === depKey && x.status === 'pending')
              if (dep) updateOrchestrationStep(dep.id, { status: 'skipped', finished_at: Date.now() })
            }
          }
          continue
        }

        // ── Regular task HITL resume ────────────────────────────────────────────
        if (!step.agent_id || !step.task_id) continue
        const replyPrompt = `[FOLLOW-UP FROM USER]\n\nThe user replied to your request for help:\n"${hitl.user_reply}"\n\n[YOUR ORIGINAL TASK]\n${step.prompt}`
        try {
          const taskId = internalDispatch({
            agentId: step.agent_id,
            roomId: plan.room_id,
            projectId,
            prompt: replyPrompt,
            stepId: step.id,
          })
          updateOrchestrationStep(step.id, { status: 'running', task_id: taskId })
        } catch {
          updateOrchestrationStep(step.id, { status: 'error', finished_at: Date.now() })
        }
      }

      for (const step of allSteps.filter(s => s.status === 'running' && s.task_id)) {
        const task = getTask(step.task_id!)
        if (task?.finished_at !== null) {
          const taskOutput = cleanOutput(task?.output ?? '')
          // If agent is asking for human help, mark step as waiting
          if (/NEEDS_HUMAN:/i.test(taskOutput) && task!.status === 'done') {
            updateOrchestrationStep(step.id, { status: 'waiting', finished_at: task!.finished_at! })
          } else {
            const s = task!.status === 'done' ? 'done' : 'error'
            updateOrchestrationStep(step.id, { status: s, finished_at: task!.finished_at! })
            // Propagate errors to dependents
            if (s === 'error') {
              const dependents = findTransitiveDependents(step.step_key, allSteps)
              for (const depKey of dependents) {
                const dep = allSteps.find(x => x.step_key === depKey && x.status === 'pending')
                if (dep) updateOrchestrationStep(dep.id, { status: 'skipped', finished_at: Date.now() })
              }
            }
          }
        }
      }

      // ── 2. Dispatch ready (pending + deps satisfied) steps ───────────────────
      const freshSteps = getOrchestrationSteps(plan.id)
      const statusByKey = new Map(freshSteps.map(s => [s.step_key, s.status]))
      const agents = getAllAgents()

      const readySteps = freshSteps.filter(step => {
        if (step.status !== 'pending') return false
        const deps = JSON.parse(step.depends_on || '[]') as string[]
        return deps.every(k => statusByKey.get(k) === 'done')
      })

      for (const step of readySteps) {
        // ── Provision step: create (or request creation of) a new agent ─────────
        if (step.step_type === 'provision') {
          const spec = JSON.parse(step.prompt) as ProvisionSpec
          const autoProvision = readSettings().autoProvisionAgents ?? false

          if (autoProvision) {
            try {
              const newAgentId = executeProvision(step.agent_name, spec, projectId)
              updateOrchestrationStep(step.id, { status: 'done', agent_id: newAgentId, finished_at: Date.now() })
            } catch {
              updateOrchestrationStep(step.id, { status: 'error', finished_at: Date.now() })
            }
          } else {
            // HITL — ask user for approval before creating anything
            const masterInfo = getMasterAgent()
            if (masterInfo) {
              createMessage({
                agent_id: masterInfo.agent.id,
                agent_name: masterInfo.agent.name,
                room_id: masterInfo.room.id,
                room_name: masterInfo.room.name,
                task_id: null,
                step_id: step.id,
                project_id: projectId,
                content: `I'd like to create a new **${step.agent_name}** agent` +
                  (spec.room ? ` in the **${spec.room}** room` : '') +
                  `.\n\n**Role:** ${spec.role}\n\n**Reason:** ${spec.reason}\n\nReply **YES** to approve or **NO** to skip this step.`,
                type: 'action_required',
              })
            }
            updateOrchestrationStep(step.id, { status: 'waiting' })
          }
          continue
        }

        let agent = agents.find(a => a.name.toLowerCase() === step.agent_name.toLowerCase())

        // ── Auto-fallback: no matching agent → delegate to this plan's Master ──
        if (!agent) {
          const masterAgent = getAgent(masterAgentId)
          if (masterAgent) {
            agent = masterAgent
            const fallbackNote = `[NOTE: The original plan asked for agent "${step.agent_name}" but no such agent exists. Please handle this task directly or output NEEDS_HUMAN: to ask the user to create the required agent.]\n\n`
            step.prompt = fallbackNote + step.prompt
          } else {
            // Can't find agent and can't fallback — fail
            updateOrchestrationStep(step.id, { status: 'error', finished_at: Date.now() })
            const dependents = findTransitiveDependents(step.step_key, freshSteps)
            for (const depKey of dependents) {
              const dep = freshSteps.find(x => x.step_key === depKey && x.status === 'pending')
              if (dep) updateOrchestrationStep(dep.id, { status: 'skipped', finished_at: Date.now() })
            }
            continue
          }
        }

        if (agent.status === 'running') continue // busy, retry next iteration

        // Enrich prompt with dependency outputs
        const deps = JSON.parse(step.depends_on || '[]') as string[]
        let prompt = step.prompt
        if (deps.length > 0) {
          const ctx = deps.map(depKey => {
            const depStep = freshSteps.find(s => s.step_key === depKey)
            if (!depStep?.task_id) return ''
            const depTask = getTask(depStep.task_id)
            if (!depTask?.output) return ''
            const out = cleanOutput(depTask.output)
            return `## Output from "${depKey}" (${depStep.agent_name}):\n${out.length > 2000 ? out.slice(0, 2000) + '\n…[truncated]' : out}`
          }).filter(Boolean).join('\n\n')
          if (ctx) prompt = `[CONTEXT FROM PREVIOUS STEPS]\n\n${ctx}\n\n[YOUR TASK]\n${step.prompt}`
        }

        try {
          const taskId = internalDispatch({
            agentId: agent.id,
            roomId: agent.room_id,
            projectId,
            prompt,
            stepId: step.id,
          })
          updateOrchestrationStep(step.id, { status: 'running', agent_id: agent.id, task_id: taskId })
        } catch {
          updateOrchestrationStep(step.id, { status: 'error', finished_at: Date.now() })
        }
      }

      // ── 3. Check if all steps for this round have reached a terminal state ────
      const currentSteps = getOrchestrationSteps(plan.id)
      const hasWaiting = currentSteps.some(s => s.status === 'waiting')
      const allTerminal = !hasWaiting && currentSteps.every(s =>
        s.status === 'done' || s.status === 'error' || s.status === 'skipped'
      )

      // If steps are waiting for user, sleep and re-check rather than calling Master
      if (hasWaiting && !currentSteps.some(s => s.status === 'pending' || s.status === 'running')) {
        await sleep(2000)
        continue
      }

      if (allTerminal) {
        // ── 4. Call Master to review and decide next steps ──────────────────────
        roundIndex++

        const completedThisRound = currentSteps.filter(
          s => s.status === 'done' || s.status === 'error'
        )

        const checkpoint = buildCheckpointPrompt(completedThisRound, originalTask, roundIndex)

        // Dispatch to Master and await its response
        let planDone = false
        let masterNeedsHuman = false
        await new Promise<void>(resolve => {
          try {
            internalDispatch({
              agentId: masterAgentId,
              roomId,
              projectId,
              prompt: checkpoint,
              onComplete: (_taskId, _status, output) => {
                // Check for NEEDS_HUMAN first (takes precedence)
                const needsHumanMatch = output.match(/NEEDS_HUMAN:\s*(.+?)(?:\n|$)/i)
                if (needsHumanMatch) {
                  const request = needsHumanMatch[1].trim()
                  // Create a synthetic step to track the master's HITL waiting state
                  const masterWaitingStep = createOrchestrationStep({
                    plan_id: plan.id,
                    step_index: stepCounter++,
                    step_key: `r${roundIndex}-master-waiting`,
                    agent_name: 'Master',
                    prompt: checkpoint, // store the checkpoint for later re-dispatch
                    depends_on: '[]',
                    round: roundIndex,
                    step_type: 'task', // treat as task to leverage existing HITL flow
                  })
                  // Update step with agent and task IDs so resume logic can find it
                  updateOrchestrationStep(masterWaitingStep.id, { 
                    agent_id: masterAgentId, 
                    task_id: _taskId,
                    status: 'waiting',
                    finished_at: Date.now()
                  })
                  // Create action_required message asking user for input
                  createMessage({
                    agent_id: masterAgentId,
                    agent_name: 'Master',
                    room_id: roomId,
                    room_name: 'Command Centre',
                    task_id: _taskId,
                    step_id: masterWaitingStep.id,
                    project_id: projectId,
                    content: `I need your input to continue:\n\n**${request}**\n\nPlease provide the required information in your reply.`,
                    type: 'action_required',
                  })
                  masterNeedsHuman = true
                  resolve()
                  return
                }

                if (isDoneSentinel(output)) {
                  planDone = true
                  resolve()
                  return
                }

                const newSteps = parseOrchestrationPlan(output)
                if (!newSteps || newSteps.length === 0) {
                  // Master gave no plan → treat as done
                  planDone = true
                  resolve()
                  return
                }

                // Add new steps to plan for next phase
                for (const step of newSteps) {
                  seedStep(step, plan.id, stepCounter++, roundIndex)
                }
                resolve()
              },
            })
          } catch {
            // If Master dispatch fails, end the plan gracefully
            planDone = true
            resolve()
          }
        })

        if (planDone) {
          const finalSteps = getOrchestrationSteps(plan.id)
          const anyError = finalSteps.some(s => s.status === 'error')
          const planStatus = anyError ? 'error' : 'done'
          const totalCost = sumPlanCost(plan.id)
          // Clean up any stale HITL messages for this plan's steps
          resolveStaleHitlForPlan(plan.id)
          updateOrchestrationPlan(plan.id, {
            status: planStatus,
            finished_at: Date.now(),
            total_cost_usd: totalCost,
          })
          try {
            sendNotification({
              event: planStatus === 'done' ? 'orchestration.done' : 'orchestration.error',
              planId: plan.id,
              roomId,
              status: planStatus,
              stepsCompleted: finalSteps.filter(s => s.status === 'done').length,
              totalCostUsd: totalCost,
              triggeredAt: new Date().toISOString(),
            })
          } catch { /* non-critical */ }
          break
        }

        // If master needs human input, loop continues to handle the waiting step
        // Otherwise if no new steps were added, continue the loop
        continue
      }

      await sleep(2000)
    }
  })
}
