import { NextRequest, NextResponse } from 'next/server'
import { getTrigger, updateTrigger, deleteTrigger } from '@/lib/db/db'
import { reload } from '@/lib/scheduler'

type Ctx = { params: { roomId: string; triggerId: string } }

export async function GET(_req: NextRequest, { params }: Ctx) {
  const trigger = getTrigger(params.triggerId)
  if (!trigger) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json(trigger)
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const body = await req.json()
    const { name, promptTemplate, cronExpression, enabled, webhookSecret } = body

    const updates: Parameters<typeof updateTrigger>[1] = {}
    if (name !== undefined) updates.name = name
    if (promptTemplate !== undefined) updates.prompt_template = promptTemplate
    if (cronExpression !== undefined) updates.cron_expression = cronExpression
    if (enabled !== undefined) updates.enabled = enabled ? 1 : 0
    if (webhookSecret !== undefined) updates.webhook_secret = webhookSecret

    const updated = updateTrigger(params.triggerId, updates)
    if (!updated) return NextResponse.json({ error: 'Not found' }, { status: 404 })

    try { reload() } catch { /* non-critical */ }

    return NextResponse.json(updated)
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  try {
    deleteTrigger(params.triggerId)
    try { reload() } catch { /* non-critical */ }
    return NextResponse.json({ success: true })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
