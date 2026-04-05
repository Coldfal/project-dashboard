export const runtime = 'nodejs'

import { NextRequest, NextResponse } from 'next/server'
import { getMessages, getMessagesByProject, createMessage, getUnreadCount, getUnreadCountByProject, markAllMessagesRead, markAllMessagesReadByProject } from '@/lib/db/db'

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const limit = parseInt(searchParams.get('limit') ?? '60', 10)
    const projectId = searchParams.get('projectId')
    const messages = projectId ? getMessagesByProject(projectId, limit) : getMessages(limit)
    const unread = projectId ? getUnreadCountByProject(projectId) : getUnreadCount()
    return NextResponse.json({ messages, unread })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const { agent_id, agent_name, room_id, room_name, task_id, project_id, content } = await req.json()
    if (!agent_id || !content) return NextResponse.json({ error: 'agent_id and content required' }, { status: 400 })
    const msg = createMessage({ agent_id, agent_name: agent_name ?? '', room_id, room_name: room_name ?? '', task_id: task_id ?? null, project_id: project_id ?? '', content, type: 'user' })
    return NextResponse.json(msg, { status: 201 })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const projectId = new URL(req.url).searchParams.get('projectId')
    if (projectId) {
      markAllMessagesReadByProject(projectId)
    } else {
      markAllMessagesRead()
    }
    return NextResponse.json({ ok: true })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
