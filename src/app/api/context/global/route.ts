import { NextRequest, NextResponse } from 'next/server'
import fs from 'fs'
import { CLAUDE_MD_FILE, APP_DATA_DIR } from '@/lib/constants'
import { syncDeveloperProfile, refreshGlobalHeader } from '@/lib/claude-md'

const DEFAULT_CLAUDE_MD = `# Claude Context — Developer Profile

## Developer Profile

<!-- Who you are, what you build, preferred stack -->
- Language: TypeScript
- Frameworks: Next.js, React, Tailwind CSS
- Editor: VS Code / Cursor

## Global Conventions

<!-- Rules Claude should follow in every project -->
- Always use TypeScript strict mode
- Prefer functional components and hooks
- Never commit .env files or secrets
- Follow Conventional Commits format

## Current Focus

<!-- Active goals, ongoing initiatives -->

## Accounts & Infrastructure

<!-- GitHub username, Vercel team, Railway prefix, etc. -->

## Standing Instructions

<!-- Anything else Claude should know across all sessions -->
`

export async function GET() {
  try {
    if (!fs.existsSync(CLAUDE_MD_FILE)) {
      return NextResponse.json({ content: DEFAULT_CLAUDE_MD, exists: false })
    }
    const content = fs.readFileSync(CLAUDE_MD_FILE, 'utf-8')
    return NextResponse.json({ content, exists: true })
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

export async function PUT(req: NextRequest) {
  try {
    const { content } = await req.json()
    if (!fs.existsSync(APP_DATA_DIR)) fs.mkdirSync(APP_DATA_DIR, { recursive: true })
    fs.writeFileSync(CLAUDE_MD_FILE, content, 'utf-8')
    // Sync developer profile into ~/.claude/CLAUDE.md so Claude Code sees it in every session
    syncDeveloperProfile(content)
    refreshGlobalHeader()
    return NextResponse.json({ success: true })
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
