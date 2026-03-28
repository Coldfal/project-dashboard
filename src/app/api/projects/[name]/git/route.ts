import { NextRequest, NextResponse } from 'next/server'
import path from 'path'
import fs from 'fs'
import { execSync } from 'child_process'
import { readSettings } from '@/lib/settings'
import { GIT_CACHE_DIR } from '@/lib/constants'

function exec(cmd: string, cwd: string): string {
  try {
    return execSync(cmd, { cwd, encoding: 'utf-8', timeout: 5000 }).trim()
  } catch {
    return ''
  }
}

export async function GET(
  _req: NextRequest,
  { params }: { params: { name: string } }
) {
  try {
    const settings = readSettings()
    const projectPath = path.join(settings.projectsRoot, params.name)

    if (!fs.existsSync(path.join(projectPath, '.git'))) {
      return NextResponse.json({ isGitRepo: false })
    }

    const branch = exec('git rev-parse --abbrev-ref HEAD', projectPath) || 'HEAD'
    const statusOutput = exec('git status --porcelain', projectPath)
    const uncommittedCount = statusOutput ? statusOutput.split('\n').filter(Boolean).length : 0
    const dirty = uncommittedCount > 0

    const logLine = exec('git log -1 --format=%s|%ci', projectPath)
    const [lastCommitMessage, lastCommitDate] = logLine ? logLine.split('|') : ['', '']

    let ahead = 0
    let behind = 0
    const aheadBehind = exec('git rev-list --left-right --count HEAD...@{upstream}', projectPath)
    if (aheadBehind) {
      const parts = aheadBehind.split(/\s+/)
      ahead = parseInt(parts[0]) || 0
      behind = parseInt(parts[1]) || 0
    }

    const result = {
      isGitRepo: true,
      branch,
      dirty,
      uncommittedCount,
      lastCommitMessage: lastCommitMessage?.trim() || '',
      lastCommitDate: lastCommitDate?.trim() || '',
      ahead,
      behind,
    }

    // Write cache
    if (!fs.existsSync(GIT_CACHE_DIR)) fs.mkdirSync(GIT_CACHE_DIR, { recursive: true })
    fs.writeFileSync(
      path.join(GIT_CACHE_DIR, `${params.name}.json`),
      JSON.stringify({ ...result, fetchedAt: new Date().toISOString() }, null, 2)
    )

    return NextResponse.json(result)
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
