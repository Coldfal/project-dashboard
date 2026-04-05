export const runtime = 'nodejs'

import { NextRequest, NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import { getRoomsByProject, getGlobalRooms, createRoom, getAgentsByRoom, getSourcesByRoom } from '@/lib/db/db'
import { ROOMS_DIR } from '@/lib/constants'

export async function GET(req: NextRequest) {
  try {
    const projectId = req.nextUrl.searchParams.get('projectId')
    const rooms = projectId ? getRoomsByProject(projectId) : getGlobalRooms()
    const withCounts = rooms.map(r => ({
      ...r,
      agents: getAgentsByRoom(r.id),
      sources: getSourcesByRoom(r.id),
    }))
    return NextResponse.json(withCounts)
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const { name, description = '', theme = 'default', context_md = '', projectId } = await req.json()
    if (!name?.trim()) return NextResponse.json({ error: 'name required' }, { status: 400 })

    const room = createRoom({ name: name.trim(), description, theme, context_md, project_id: projectId ?? null })

    // Write context.md to disk for git-friendliness
    const roomDir = path.join(ROOMS_DIR, room.id)
    fs.mkdirSync(roomDir, { recursive: true })
    if (context_md) fs.writeFileSync(path.join(roomDir, 'context.md'), context_md, 'utf-8')

    return NextResponse.json(room, { status: 201 })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
