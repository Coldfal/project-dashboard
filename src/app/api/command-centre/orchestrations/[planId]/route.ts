export const runtime = 'nodejs'

import { NextRequest, NextResponse } from 'next/server'
import { getOrchestrationPlan, getOrchestrationSteps } from '@/lib/db/db'

type Params = { params: Promise<{ planId: string }> }

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { planId } = await params

    const plan = getOrchestrationPlan(planId)
    if (!plan) {
      return NextResponse.json({ error: 'Plan not found' }, { status: 404 })
    }

    const steps = getOrchestrationSteps(plan.id)
    return NextResponse.json({ plan, steps })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
