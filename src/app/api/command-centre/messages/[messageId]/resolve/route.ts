import { NextRequest, NextResponse } from 'next/server'
import { resolveMessage } from '@/lib/db/db'

export async function POST(req: NextRequest, { params }: { params: { messageId: string } }) {
  try {
    const { reply = '' } = await req.json().catch(() => ({}))
    resolveMessage(params.messageId, String(reply).trim())
    return NextResponse.json({ success: true })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
