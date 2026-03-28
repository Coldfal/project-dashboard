import { NextRequest, NextResponse } from 'next/server'
import path from 'path'
import fs from 'fs'
import { readSettings } from '@/lib/settings'
import { scanProjects, parsePlanMd } from '@/lib/projects'

export async function GET(
  _req: NextRequest,
  { params }: { params: { name: string } }
) {
  try {
    const settings = readSettings()
    const projects = scanProjects(settings.projectsRoot)
    const project = projects.find(p => p.slug === params.name)
    if (!project) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    return NextResponse.json(project)
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
