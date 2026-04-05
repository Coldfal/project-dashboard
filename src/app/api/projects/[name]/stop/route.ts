export const runtime = 'nodejs'

import { NextRequest, NextResponse } from 'next/server'
import { getRunningTasksByProject, updateTask, updateAgent } from '@/lib/db/db'

type Params = { params: Promise<{ name: string }> }

export async function POST(_req: NextRequest, { params }: Params) {
  try {
    const { name } = await params
    const running = getRunningTasksByProject(name)

    for (const task of running) {
      if (task.pid) {
        try { process.kill(task.pid, 'SIGTERM') } catch { /* already dead */ }
      }
      updateTask(task.id, { status: 'killed', finished_at: Date.now() })
      updateAgent(task.agent_id, { status: 'idle', current_pid: null })
    }

    return NextResponse.json({ stopped: running.length })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
