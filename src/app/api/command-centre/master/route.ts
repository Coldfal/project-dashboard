import { NextResponse } from 'next/server'
import { getMasterAgent } from '@/lib/db/db'

/** Returns Master agent + room info for the global chat dispatch. */
export async function GET() {
  const result = getMasterAgent()
  if (!result) {
    return NextResponse.json({ error: 'Command Centre not set up yet' }, { status: 404 })
  }
  return NextResponse.json({
    agentId: result.agent.id,
    agentName: result.agent.name,
    roomId: result.room.id,
    roomName: result.room.name,
  })
}
