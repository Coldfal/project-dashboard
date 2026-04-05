export const runtime = 'nodejs'

import { NextRequest, NextResponse } from 'next/server'
import { markMessageRead } from '@/lib/db/db'

type Params = { params: Promise<{ messageId: string }> }

export async function PATCH(_req: NextRequest, { params }: Params) {
  try {
    const { messageId } = await params
    markMessageRead(messageId)
    return NextResponse.json({ ok: true })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
