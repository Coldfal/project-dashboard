import { NextRequest, NextResponse } from 'next/server'
import { getTriggersByRoom, createTrigger } from '@/lib/db/db'
import { reload } from '@/lib/scheduler'

export async function GET(_req: NextRequest, { params }: { params: { roomId: string } }) {
  try {
    const triggers = getTriggersByRoom(params.roomId)
    return NextResponse.json(triggers)
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

export async function POST(req: NextRequest, { params }: { params: { roomId: string } }) {
  try {
    const body = await req.json()
    const { agentId, name, promptTemplate, cronExpression = '', webhookSecret = '' } = body

    if (!agentId || !name || !promptTemplate) {
      return NextResponse.json({ error: 'agentId, name, and promptTemplate are required' }, { status: 400 })
    }

    const trigger = createTrigger({
      room_id: params.roomId,
      agent_id: agentId,
      name,
      prompt_template: promptTemplate,
      cron_expression: cronExpression,
      webhook_secret: webhookSecret,
    })

    // Reload scheduler so new cron trigger activates immediately
    try { reload() } catch { /* non-critical if scheduler not init yet */ }

    return NextResponse.json(trigger, { status: 201 })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
