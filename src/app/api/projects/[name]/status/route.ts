export const runtime = 'nodejs'

import { NextRequest, NextResponse } from 'next/server'
import { getRunningTasksByProject, getUnreadCountByProject } from '@/lib/db/db'

type Params = { params: Promise<{ name: string }> }

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { name } = await params
    const tasks = getRunningTasksByProject(name)
    const unreadCount = getUnreadCountByProject(name)
    return NextResponse.json({ running: tasks.length > 0, runningCount: tasks.length, unreadCount })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
