import * as cron from 'node-cron'
import type { ScheduledTask } from 'node-cron'
import { getAllEnabledTriggers, getTrigger, updateTrigger } from '@/lib/db/db'
import { internalDispatch } from '@/lib/internal-dispatch'
import type { Trigger } from '@/lib/db/types'

// ── Hot-reload safe handle storage ────────────────────────────────────────────
// Stored on globalThis so Next.js dev-mode hot reloads don't accumulate handles.
const HANDLES_KEY = Symbol.for('__dashboard_scheduler_handles')

function getHandles(): Map<string, ScheduledTask> {
  if (!(globalThis as Record<symbol, unknown>)[HANDLES_KEY]) {
    ;(globalThis as Record<symbol, unknown>)[HANDLES_KEY] = new Map<string, ScheduledTask>()
  }
  return (globalThis as Record<symbol, unknown>)[HANDLES_KEY] as Map<string, ScheduledTask>
}

// ── Template interpolation ────────────────────────────────────────────────────

export function interpolateTemplate(template: string, date: Date): string {
  return template
    .replace(/\{date\}/g, date.toLocaleDateString('en-CA'))                                          // 2026-04-04
    .replace(/\{time\}/g, date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })) // 08:30
    .replace(/\{datetime\}/g, date.toISOString().slice(0, 16).replace('T', ' '))                    // 2026-04-04 08:30
    .replace(/\{day_of_week\}/g, date.toLocaleDateString('en-US', { weekday: 'long' }))             // Saturday
}

// ── Trigger fire ──────────────────────────────────────────────────────────────

function fireTrigger(trigger: Trigger): string {
  const prompt = interpolateTemplate(trigger.prompt_template, new Date())

  let taskId: string
  try {
    taskId = internalDispatch({
      agentId: trigger.agent_id,
      roomId: trigger.room_id,
      projectId: '',
      prompt,
      onComplete: (_id, status) => {
        updateTrigger(trigger.id, { last_run_status: status })
      },
    })
  } catch (err) {
    updateTrigger(trigger.id, { last_run_status: 'error' })
    throw err
  }

  updateTrigger(trigger.id, { last_run_at: Date.now(), last_run_status: 'running' })
  return taskId
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Initialise (or reinitialise) the scheduler.
 * Stops all existing handles, then reschedules all enabled triggers.
 * Safe to call multiple times — used by Next.js instrumentation hook and
 * called after any trigger CRUD operation.
 */
export function initScheduler(): void {
  // Stop all existing handles first
  for (const task of getHandles().values()) {
    try { task.stop() } catch { /* ignore */ }
  }
  getHandles().clear()

  let triggers: Trigger[] = []
  try {
    triggers = getAllEnabledTriggers().filter(t => t.cron_expression.trim() !== '')
  } catch {
    // DB may not be ready yet on first boot — that's OK
    return
  }

  for (const trigger of triggers) {
    if (!cron.validate(trigger.cron_expression)) continue
    const task = cron.schedule(trigger.cron_expression, () => {
      try { fireTrigger(trigger) } catch { /* logged in fireTrigger */ }
    })
    getHandles().set(trigger.id, task)
  }
}

/** Reload the scheduler (call after any trigger create/update/delete). */
export function reload(): void {
  initScheduler()
}

/** Run a trigger immediately regardless of its schedule. */
export async function runTriggerNow(triggerId: string): Promise<string> {
  const trigger = getTrigger(triggerId)
  if (!trigger) throw new Error(`Trigger ${triggerId} not found`)
  return fireTrigger(trigger)
}
