export const runtime = 'nodejs'

import { NextRequest, NextResponse } from 'next/server'
import { ensureProjectMasterRoom } from '@/lib/db/db'
import { internalDispatch } from '@/lib/internal-dispatch'

type Params = { params: Promise<{ name: string }> }

export async function POST(_req: NextRequest, { params }: Params) {
  try {
    const { name } = await params
    const { room, agent } = ensureProjectMasterRoom(name)

    const resumePrompt =
      `You are the Master Orchestrator for project "${name}".\n\n` +
      `Review the project state and any prior work in your memory, then continue where you left off — or plan the first steps if this is a fresh start.\n\n` +
      `Use the agents available in your team to make progress on the project goals.`

    internalDispatch({
      agentId: agent.id,
      roomId: room.id,
      projectId: name,
      prompt: resumePrompt,
      allowNoProject: true,
    })

    return NextResponse.json({ started: true })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
