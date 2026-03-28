import { NextRequest, NextResponse } from 'next/server'
import path from 'path'
import fs from 'fs'
import { readSettings } from '@/lib/settings'

export async function GET(
  _req: NextRequest,
  { params }: { params: { name: string } }
) {
  try {
    const settings = readSettings()
    const planPath = path.join(settings.projectsRoot, params.name, 'PLAN.md')
    if (!fs.existsSync(planPath)) {
      return NextResponse.json({ content: null })
    }
    const content = fs.readFileSync(planPath, 'utf-8')
    return NextResponse.json({ content })
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: { name: string } }
) {
  try {
    const { content } = await req.json()
    const settings = readSettings()
    const planPath = path.join(settings.projectsRoot, params.name, 'PLAN.md')
    fs.writeFileSync(planPath, content, 'utf-8')
    return NextResponse.json({ success: true })
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
