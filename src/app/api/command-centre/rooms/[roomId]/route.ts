export const runtime = 'nodejs'

import { NextRequest, NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import { getRoom, updateRoom, deleteRoom, getAgentsByRoom, getSourcesByRoom } from '@/lib/db/db'
import { ROOMS_DIR, SOURCES_DIR } from '@/lib/constants'

type Params = { params: Promise<{ roomId: string }> }

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { roomId } = await params
    const room = getRoom(roomId)
    if (!room) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    return NextResponse.json({
      ...room,
      agents: getAgentsByRoom(roomId),
      sources: getSourcesByRoom(roomId, null),
    })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const { roomId } = await params
    const data = await req.json()
    const allowed = ['name', 'description', 'theme', 'context_md', 'allow_tools'] as const
    const update = Object.fromEntries(
      allowed.filter(k => k in data).map(k => [k, data[k]])
    ) as Partial<{ name: string; description: string; theme: string; context_md: string }>

    const room = updateRoom(roomId, update)
    if (!room) return NextResponse.json({ error: 'Not found' }, { status: 404 })

    // Sync context_md to disk
    if ('context_md' in update) {
      const roomDir = path.join(ROOMS_DIR, roomId)
      fs.mkdirSync(roomDir, { recursive: true })
      fs.writeFileSync(path.join(roomDir, 'context.md'), update.context_md ?? '', 'utf-8')
    }

    return NextResponse.json(room)
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const { roomId } = await params
    const sources = getSourcesByRoom(roomId)
    // Remove source files from disk
    for (const s of sources) {
      try { fs.unlinkSync(s.stored_path) } catch { /* already gone */ }
    }
    // Remove room dir
    const roomDir = path.join(ROOMS_DIR, roomId)
    try { fs.rmSync(roomDir, { recursive: true, force: true }) } catch { /* ignore */ }
    // Remove sources dir for room
    const srcDir = path.join(SOURCES_DIR, roomId)
    try { fs.rmSync(srcDir, { recursive: true, force: true }) } catch { /* ignore */ }

    deleteRoom(roomId) // cascades agents + tasks + sources in DB
    return NextResponse.json({ success: true })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
