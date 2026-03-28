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
    const contextPath = path.join(settings.projectsRoot, params.name, 'CONTEXT.md')
    if (!fs.existsSync(contextPath)) {
      return NextResponse.json({ content: null })
    }
    const content = fs.readFileSync(contextPath, 'utf-8')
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
    const contextPath = path.join(settings.projectsRoot, params.name, 'CONTEXT.md')
    fs.writeFileSync(contextPath, content, 'utf-8')
    return NextResponse.json({ success: true })
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
