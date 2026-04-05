export const runtime = 'nodejs'

import { NextRequest, NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import { getRoom, getSourcesByRoom, createSource } from '@/lib/db/db'
import { SOURCES_DIR } from '@/lib/constants'

type Params = { params: Promise<{ roomId: string }> }

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { roomId } = await params
    if (!getRoom(roomId)) return NextResponse.json({ error: 'Room not found' }, { status: 404 })
    return NextResponse.json(getSourcesByRoom(roomId, null))
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

export async function POST(req: NextRequest, { params }: Params) {
  try {
    const { roomId } = await params
    if (!getRoom(roomId)) return NextResponse.json({ error: 'Room not found' }, { status: 404 })

    const formData = await req.formData()
    const file = formData.get('file') as File | null
    if (!file) return NextResponse.json({ error: 'No file provided' }, { status: 400 })

    const roomSrcDir = path.join(SOURCES_DIR, roomId)
    fs.mkdirSync(roomSrcDir, { recursive: true })

    const bytes = await file.arrayBuffer()
    const buffer = Buffer.from(bytes)
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
    const stored_path = path.join(roomSrcDir, `${Date.now()}-${safeName}`)
    fs.writeFileSync(stored_path, buffer)

    const source = createSource({
      room_id: roomId,
      agent_id: null,
      original_name: file.name,
      stored_path,
      mime_type: file.type || 'application/octet-stream',
      size_bytes: buffer.byteLength,
    })

    return NextResponse.json(source, { status: 201 })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
