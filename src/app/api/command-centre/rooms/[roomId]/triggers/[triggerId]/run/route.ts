import { NextRequest, NextResponse } from 'next/server'
import { runTriggerNow } from '@/lib/scheduler'

type Ctx = { params: { roomId: string; triggerId: string } }

export async function POST(_req: NextRequest, { params }: Ctx) {
  try {
    const taskId = await runTriggerNow(params.triggerId)
    return NextResponse.json({ taskId })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
