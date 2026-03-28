import { NextRequest, NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import { ACTIVITY_DIR } from '@/lib/constants'

export type ActivityEventType = 'run' | 'plan-edit' | 'context-edit' | 'status-change' | 'env-write' | 'note'

export interface ActivityEvent {
  ts: string
  type: ActivityEventType
  summary: string
  detail?: string
}

function getLogPath(slug: string) {
  return path.join(ACTIVITY_DIR, `${slug}.jsonl`)
}

export function appendActivityEvent(slug: string, event: Omit<ActivityEvent, 'ts'>) {
  if (!fs.existsSync(ACTIVITY_DIR)) fs.mkdirSync(ACTIVITY_DIR, { recursive: true })
  const line = JSON.stringify({ ...event, ts: new Date().toISOString() }) + '\n'
  fs.appendFileSync(getLogPath(slug), line, 'utf-8')
}

export async function GET(
  req: NextRequest,
  { params }: { params: { slug: string } }
) {
  try {
    const { searchParams } = new URL(req.url)
    const limit = parseInt(searchParams.get('limit') || '50')
    const logPath = getLogPath(params.slug)
    if (!fs.existsSync(logPath)) return NextResponse.json([])
    const lines = fs.readFileSync(logPath, 'utf-8').split('\n').filter(Boolean)
    const events: ActivityEvent[] = lines.slice(-limit).map(l => JSON.parse(l)).reverse()
    return NextResponse.json(events)
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: { slug: string } }
) {
  try {
    const { type, summary, detail } = await req.json()
    if (!type || !summary) return NextResponse.json({ error: 'type and summary required' }, { status: 400 })
    appendActivityEvent(params.slug, { type, summary, detail })
    return NextResponse.json({ success: true })
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
