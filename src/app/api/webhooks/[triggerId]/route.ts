import { NextRequest, NextResponse } from 'next/server'
import { getTrigger, updateTrigger } from '@/lib/db/db'
import { internalDispatch } from '@/lib/internal-dispatch'
import { interpolateTemplate } from '@/lib/scheduler'

export async function POST(req: NextRequest, { params }: { params: { triggerId: string } }) {
  const trigger = getTrigger(params.triggerId)
  if (!trigger) {
    return NextResponse.json({ error: 'Trigger not found' }, { status: 404 })
  }

  // Validate webhook secret
  const secret = req.headers.get('x-webhook-secret') ?? ''
  if (!trigger.webhook_secret || secret !== trigger.webhook_secret) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  if (!trigger.enabled) {
    return NextResponse.json({ error: 'Trigger is disabled' }, { status: 403 })
  }

  // Parse payload and build prompt
  let body: Record<string, unknown> = {}
  try { body = await req.json() } catch { /* empty body is fine */ }

  let prompt = interpolateTemplate(trigger.prompt_template, new Date())
  if (Object.keys(body).length > 0) {
    prompt += `\n\nWebhook payload:\n${JSON.stringify(body, null, 2)}`
  }

  try {
    const taskId = internalDispatch({
      agentId: trigger.agent_id,
      roomId: trigger.room_id,
      projectId: '',
      prompt,
    })

    updateTrigger(trigger.id, {
      last_run_at: Date.now(),
      last_run_status: 'running',
    })

    return NextResponse.json({ taskId })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
