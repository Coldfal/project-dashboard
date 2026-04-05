export const runtime = 'nodejs'

import { NextRequest, NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import Anthropic from '@anthropic-ai/sdk'
import { readSettings } from '@/lib/settings'
import { readSecretsFile, decryptValue } from '@/lib/secrets'
import { CLAUDE_MD_FILE } from '@/lib/constants'
import { buildSharedAccessSection } from '@/lib/claude-md'

// GET: check if ANTHROPIC_API_KEY exists in vault
export async function GET() {
  const { secrets } = readSecretsFile()
  const hasKey = secrets.some(s => s.name === 'ANTHROPIC_API_KEY')
  return NextResponse.json({ hasKey })
}

interface ProjectScaffold {
  slug: string
  description: string
  status: string
  techStack: string[]
  phases: Array<{ name: string; items: string[] }>
  nextActions: string[]
  openQuestions: string[]
  contextArchitecture: string
  contextActiveWork: string
  contextConventions: string
}

function buildPlanMd(scaffold: ProjectScaffold, today: string): string {
  const techList = scaffold.techStack.map(t => `"${t}"`).join(', ')
  const phases = scaffold.phases
    .map((p, i) => {
      const items = p.items.map(item => `- [ ] ${item}`).join('\n')
      return `## Phase ${i + 1} — ${p.name}\n\n${items}`
    })
    .join('\n\n')
  const nextActions = scaffold.nextActions.map(a => `- [ ] ${a}`).join('\n')
  const openQuestions = scaffold.openQuestions.map(q => `- ${q}`).join('\n')

  return `---
description: "${scaffold.description}"
status: "${scaffold.status}"
tech: [${techList}]
created: "${today}"
---

# ${scaffold.slug}

${scaffold.description}

${phases}

## Next Actions

${nextActions}

## Open Questions

${openQuestions}

## Key Links

## Progress Log

### ${today}

Project created via Quick Start.
`
}

function buildContextMd(scaffold: ProjectScaffold, today: string): string {
  return `# ${scaffold.slug} — Context

## Architecture

${scaffold.contextArchitecture}

## Active Work

${scaffold.contextActiveWork}

## Known Issues

<!-- Bugs, workarounds, and things not to accidentally "fix" -->

## Decisions Log

### ${today}
- Project created via Quick Start

## Environment

<!-- Required env vars (names only), port numbers, external services -->
- Port:
- External services:

## Conventions

${scaffold.contextConventions}
`
}

export async function POST(req: NextRequest) {
  const body = await req.json()
  const { idea } = body as { idea: string }

  if (!idea || typeof idea !== 'string' || idea.trim().length < 3) {
    return NextResponse.json({ error: 'Idea is required' }, { status: 400 })
  }

  // Get API key from vault
  const { secrets } = readSecretsFile()
  const keySecret = secrets.find(s => s.name === 'ANTHROPIC_API_KEY')
  if (!keySecret) {
    return NextResponse.json({ error: 'no_api_key' }, { status: 402 })
  }

  const settings = readSettings()
  let apiKey: string
  try {
    apiKey = decryptValue(keySecret.encryptedValue, keySecret.iv, settings.appKey)
  } catch {
    return NextResponse.json({ error: 'Failed to decrypt API key' }, { status: 500 })
  }

  // Read global CLAUDE.md for developer context
  let globalContext = ''
  try {
    if (fs.existsSync(CLAUDE_MD_FILE)) {
      globalContext = fs.readFileSync(CLAUDE_MD_FILE, 'utf-8')
    }
  } catch { /* ignore */ }

  const systemPrompt = `You are a senior software architect helping a developer scaffold a new project.
${globalContext ? `\nThe developer's profile and preferences:\n${globalContext}\n` : ''}
Your job: given a raw project idea, produce a complete, realistic project scaffold as a single JSON object.

Rules:
- slug: lowercase, hyphens only, max 40 chars, descriptive (e.g. "price-tracker-chrome-ext")
- description: one clear sentence, 10-20 words
- status: always "planning"
- techStack: 2-6 specific technologies, frameworks, or tools (strings)
- phases: 2-4 phases, each with a short name (no "Phase N" prefix) and 3-6 actionable checklist items
- nextActions: 3-5 immediate first steps to get moving
- openQuestions: 2-4 genuine unknowns or decisions to make
- contextArchitecture: 2-4 sentences describing the system structure, entry points, key modules
- contextActiveWork: one sentence about the starting point (e.g. "Starting from scratch.")
- contextConventions: 1-3 bullet points of project-specific patterns to follow

Respond with ONLY a valid JSON object, no markdown fences, no explanation.`

  const userMessage = `Project idea: ${idea.trim()}`

  // Stream SSE response
  const encoder = new TextEncoder()
  const stream = new ReadableStream({
    async start(controller) {
      const send = (type: string, data: string) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type, data })}\n\n`))
      }

      try {
        send('status', 'Thinking about your idea...')

        const anthropic = new Anthropic({ apiKey })
        const message = await anthropic.messages.create({
          model: 'claude-opus-4-6',
          max_tokens: 2048,
          system: systemPrompt,
          messages: [{ role: 'user', content: userMessage }],
        })

        const raw = message.content[0].type === 'text' ? message.content[0].text : ''
        let scaffold: ProjectScaffold
        try {
          scaffold = JSON.parse(raw)
        } catch {
          // Try to extract JSON if there's any surrounding text
          const match = raw.match(/\{[\s\S]*\}/)
          if (!match) throw new Error('Claude returned invalid JSON')
          scaffold = JSON.parse(match[0])
        }

        // Validate slug
        if (!scaffold.slug || !/^[a-zA-Z0-9_-]+$/.test(scaffold.slug)) {
          throw new Error('Invalid project slug generated')
        }

        send('status', `Creating project "${scaffold.slug}"...`)

        const projectPath = path.join(settings.projectsRoot, scaffold.slug)
        if (fs.existsSync(projectPath)) {
          throw new Error(`Project "${scaffold.slug}" already exists`)
        }

        fs.mkdirSync(projectPath, { recursive: true })

        const today = new Date().toISOString().split('T')[0]
        fs.writeFileSync(path.join(projectPath, 'PLAN.md'), buildPlanMd(scaffold, today))
        fs.writeFileSync(path.join(projectPath, 'CONTEXT.md'), buildContextMd(scaffold, today))

        // Auto-create CLAUDE.md with shared access context
        const claudeMd = `# ${scaffold.slug}\n\n<!-- Auto-generated by dashboard on ${today}. Edit freely. -->\n\n${buildSharedAccessSection()}\n`
        fs.writeFileSync(path.join(projectPath, 'CLAUDE.md'), claudeMd)

        send('status', 'Done!')
        send('result', JSON.stringify({ slug: scaffold.slug, description: scaffold.description }))
      } catch (err: unknown) {
        send('error', err instanceof Error ? err.message : String(err))
      } finally {
        controller.close()
      }
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  })
}
