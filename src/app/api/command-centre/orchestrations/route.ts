export const runtime = 'nodejs'

import { NextRequest, NextResponse } from 'next/server'
import { getOrchestrationPlanByTask, getOrchestrationSteps } from '@/lib/db/db'

export async function GET(req: NextRequest) {
  try {
    const taskId = req.nextUrl.searchParams.get('taskId')
    if (!taskId) {
      return NextResponse.json({ error: 'taskId query param required' }, { status: 400 })
    }

    const plan = getOrchestrationPlanByTask(taskId)
    if (!plan) {
      return NextResponse.json(null)
    }

    const steps = getOrchestrationSteps(plan.id)
    return NextResponse.json({ plan, steps })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
