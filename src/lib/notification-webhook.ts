import { readSettings } from './settings'

export interface NotificationPayload {
  event: 'orchestration.done' | 'orchestration.error' | 'task.done' | 'task.error'
  planId?: string
  taskId?: string
  roomId: string
  status: string
  stepsCompleted?: number
  totalCostUsd?: number
  summary?: string
  triggeredAt: string  // ISO timestamp
}

/**
 * Fire-and-forget outbound webhook notification.
 * Posts to notificationWebhookUrl from settings if configured.
 * Silently does nothing if no URL is set.
 */
export function sendNotification(payload: NotificationPayload): void {
  const url = readSettings().notificationWebhookUrl
  if (!url?.trim()) return
  fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }).catch(() => { /* fire-and-forget */ })
}
