export const runtime = 'nodejs'

import { NextRequest, NextResponse } from 'next/server'
import { getAgent, getTasksByAgent } from '@/lib/db/db'

type Params = { params: Promise<{ roomId: string; agentId: string }> }

export async function GET(req: NextRequest, { params }: Params) {
  try {
    const { agentId } = await params
    if (!getAgent(agentId)) return NextResponse.json({ error: 'Agent not found' }, { status: 404 })
    const url = new URL(req.url)
    const limit = parseInt(url.searchParams.get('limit') ?? '20', 10)
    return NextResponse.json(getTasksByAgent(agentId, limit))
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
