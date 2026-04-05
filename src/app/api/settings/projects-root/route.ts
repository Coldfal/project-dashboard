export const runtime = 'nodejs'

import { NextRequest, NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import { writeSettings } from '@/lib/settings'

export async function POST(req: NextRequest) {
  try {
    const { path: projectsPath } = await req.json() as { path: string }
    if (!projectsPath?.trim()) {
      return NextResponse.json({ error: 'path required' }, { status: 400 })
    }

    const normalised = projectsPath.trim()

    // 1. Persist to settings.json (shown in UI, used as future default)
    writeSettings({ projectsRoot: normalised })

    // 2. Write / update .env.local so PROJECTS_ROOT is picked up on next startup
    const envLocalPath = path.join(process.cwd(), '.env.local')
    let envContent = ''
    try {
      envContent = fs.readFileSync(envLocalPath, 'utf-8')
    } catch { /* file may not exist yet */ }

    const key = 'PROJECTS_ROOT'
    const newLine = `${key}=${normalised}`

    if (envContent.includes(`${key}=`)) {
      // Replace existing entry
      envContent = envContent.replace(new RegExp(`^${key}=.*$`, 'm'), newLine)
    } else {
      envContent = envContent ? `${envContent.trimEnd()}\n${newLine}\n` : `${newLine}\n`
    }

    fs.writeFileSync(envLocalPath, envContent, 'utf-8')

    return NextResponse.json({ ok: true, projectsRoot: normalised })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
