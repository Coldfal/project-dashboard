import { NextRequest, NextResponse } from 'next/server'
import { readMemory, clearMemory } from '@/lib/memory'

export async function GET(_req: NextRequest, { params }: { params: { roomId: string } }) {
  try {
    const content = readMemory(params.roomId)
    return NextResponse.json({ content })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: { roomId: string } }) {
  try {
    clearMemory(params.roomId)
    return NextResponse.json({ success: true })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
