export const runtime = 'nodejs'

import { NextRequest, NextResponse } from 'next/server'
import { getAgent, updateAgent, deleteAgent, getTasksByAgent } from '@/lib/db/db'

type Params = { params: Promise<{ roomId: string; agentId: string }> }

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { agentId } = await params
    const agent = getAgent(agentId)
    if (!agent) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    return NextResponse.json({ ...agent, recent_tasks: getTasksByAgent(agentId, 10) })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const { agentId } = await params
    const data = await req.json()
    const allowed = ['name', 'role', 'system_prompt', 'allow_tools'] as const
    const update = Object.fromEntries(
      allowed.filter(k => k in data).map(k => [k, data[k]])
    ) as Partial<{ name: string; role: string; system_prompt: string; allow_tools: number }>

    const agent = updateAgent(agentId, update)
    if (!agent) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    return NextResponse.json(agent)
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const { agentId } = await params
    const agent = getAgent(agentId)
    if (!agent) return NextResponse.json({ error: 'Not found' }, { status: 404 })

    // Kill any running process
    if (agent.current_pid) {
      try { process.kill(agent.current_pid, 'SIGTERM') } catch { /* already dead */ }
    }

    deleteAgent(agentId)
    return NextResponse.json({ success: true })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
