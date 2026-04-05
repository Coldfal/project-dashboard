export const runtime = 'nodejs'

import { NextRequest, NextResponse } from 'next/server'
import { getMasterAgent } from '@/lib/db/db'
import { internalDispatch } from '@/lib/internal-dispatch'

/**
 * Dispatch a message directly to the Master agent.
 * Used by the global chat input in Agent Comms.
 * projectId is optional — Master can work without a project context.
 */
export async function POST(req: NextRequest) {
  try {
    const { prompt, projectId = '' } = await req.json() as { prompt: string; projectId?: string }

    if (!prompt?.trim()) {
      return NextResponse.json({ error: 'prompt required' }, { status: 400 })
    }

    const masterInfo = getMasterAgent()
    if (!masterInfo) {
      return NextResponse.json({ error: 'Command Centre not found — ensure it is set up first' }, { status: 404 })
    }

    const { agent, room } = masterInfo

    if (agent.status === 'running') {
      return NextResponse.json({ error: 'Master is currently busy with another task' }, { status: 409 })
    }

    const taskId = internalDispatch({
      agentId: agent.id,
      roomId: room.id,
      projectId,
      prompt: prompt.trim(),
      allowNoProject: !projectId,
    })

    return NextResponse.json({ taskId, agentId: agent.id, roomId: room.id })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
