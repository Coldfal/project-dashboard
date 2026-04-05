export const runtime = 'nodejs'

import { NextRequest, NextResponse } from 'next/server'
import fs from 'fs'
import { getSource, deleteSource } from '@/lib/db/db'

type Params = { params: Promise<{ roomId: string; sourceId: string }> }

export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const { sourceId } = await params
    const source = getSource(sourceId)
    if (!source) return NextResponse.json({ error: 'Not found' }, { status: 404 })

    try { fs.unlinkSync(source.stored_path) } catch { /* already gone */ }
    deleteSource(sourceId)

    return NextResponse.json({ success: true })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
