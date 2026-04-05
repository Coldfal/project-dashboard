export const runtime = 'nodejs'

import { NextRequest, NextResponse } from 'next/server'
import { getRoom, getAgentsByRoom, createAgent } from '@/lib/db/db'

type Params = { params: Promise<{ roomId: string }> }

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { roomId } = await params
    if (!getRoom(roomId)) return NextResponse.json({ error: 'Room not found' }, { status: 404 })
    return NextResponse.json(getAgentsByRoom(roomId))
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

export async function POST(req: NextRequest, { params }: Params) {
  try {
    const { roomId } = await params
    if (!getRoom(roomId)) return NextResponse.json({ error: 'Room not found' }, { status: 404 })

    const { name, role, system_prompt = '' } = await req.json()
    if (!name?.trim()) return NextResponse.json({ error: 'name required' }, { status: 400 })
    if (!role?.trim()) return NextResponse.json({ error: 'role required' }, { status: 400 })

    const agent = createAgent({ room_id: roomId, name: name.trim(), role: role.trim(), system_prompt })
    return NextResponse.json(agent, { status: 201 })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
