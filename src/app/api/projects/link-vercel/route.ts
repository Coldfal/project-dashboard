export const runtime = 'nodejs'

import { NextRequest, NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import { readSettings } from '@/lib/settings'
import { VERCEL_CONFIG_FILE } from '@/lib/constants'

interface LinkBody {
  projectSlug: string       // dashboard project folder name
  vercelProjectId: string
  vercelProjectName: string
  url?: string
}

function buildVercelProjectSection(
  vercelProjectName: string,
  vercelProjectId: string,
  teamSlug: string | undefined,
  url: string | undefined,
): string {
  const dashboardUrl = teamSlug
    ? `https://vercel.com/${teamSlug}/${vercelProjectName}`
    : `https://vercel.com/dashboard`

  return `## Vercel

Project: ${vercelProjectName}
Project ID: ${vercelProjectId}
${teamSlug ? `Team: ${teamSlug}` : 'Account type: personal'}
${url ? `Production URL: ${url}` : ''}
Dashboard: ${dashboardUrl}

Use the global Vercel token (see ~/.claude/CLAUDE.md) when making API calls for this project.`
}

function injectVercelSection(filePath: string, section: string): void {
  let existing = ''
  try { existing = fs.readFileSync(filePath, 'utf-8') } catch { /* new file */ }

  if (existing.includes('## Vercel')) {
    existing = existing.replace(/## Vercel[\s\S]*?(?=\n## |\n---|\s*$)/, section)
  } else {
    existing = (existing.trimEnd() + '\n\n' + section).trimStart()
  }

  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  fs.writeFileSync(filePath, existing.trim() + '\n')
}

export async function POST(req: NextRequest) {
  try {
    const { projectSlug, vercelProjectId, vercelProjectName, url } = await req.json() as LinkBody

    if (!projectSlug || !vercelProjectId || !vercelProjectName) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    const settings = readSettings()
    const projectPath = path.join(settings.projectsRoot, projectSlug)

    if (!fs.existsSync(projectPath)) {
      return NextResponse.json({ error: `Project "${projectSlug}" not found` }, { status: 404 })
    }

    // Get team slug from vercel config
    let teamSlug: string | undefined
    try {
      if (fs.existsSync(VERCEL_CONFIG_FILE)) {
        const config = JSON.parse(fs.readFileSync(VERCEL_CONFIG_FILE, 'utf-8'))
        teamSlug = config.teamSlug
      }
    } catch { /* ignore */ }

    const section = buildVercelProjectSection(vercelProjectName, vercelProjectId, teamSlug, url)

    // Write/update project root CLAUDE.md (Claude Code reads this automatically)
    const claudeMdPath = path.join(projectPath, 'CLAUDE.md')
    injectVercelSection(claudeMdPath, section)

    return NextResponse.json({ success: true })
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
