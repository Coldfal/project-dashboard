export const runtime = 'nodejs'

import { NextRequest, NextResponse } from 'next/server'
import { getTask, updateTask, updateAgent } from '@/lib/db/db'

type Params = { params: Promise<{ taskId: string }> }

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { taskId } = await params
    const task = getTask(taskId)
    if (!task) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    return NextResponse.json(task)
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const { taskId } = await params
    const task = getTask(taskId)
    if (!task) return NextResponse.json({ error: 'Not found' }, { status: 404 })

    if (task.pid) {
      try { process.kill(task.pid, 'SIGTERM') } catch { /* already dead */ }
    }

    updateTask(taskId, { status: 'killed', finished_at: Date.now() })
    updateAgent(task.agent_id, { status: 'idle', current_pid: null })

    return NextResponse.json({ success: true })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
