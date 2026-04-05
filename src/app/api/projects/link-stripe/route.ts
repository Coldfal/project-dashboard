export const runtime = 'nodejs'

import { NextRequest, NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import { readSettings } from '@/lib/settings'
import { STRIPE_CONFIG_FILE } from '@/lib/constants'

interface LinkBody {
  projectSlug: string
  mode: 'live' | 'test'
  webhookUrl?: string
  notes?: string
}

function injectStripeSection(filePath: string, section: string): void {
  let existing = ''
  try { existing = fs.readFileSync(filePath, 'utf-8') } catch { /* new file */ }

  if (existing.includes('## Stripe')) {
    existing = existing.replace(/## Stripe[\s\S]*?(?=\n## |\n---|\s*$)/, section)
  } else {
    existing = (existing.trimEnd() + '\n\n' + section).trimStart()
  }

  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  fs.writeFileSync(filePath, existing.trim() + '\n')
}

export async function POST(req: NextRequest) {
  try {
    const { projectSlug, mode, webhookUrl, notes } = await req.json() as LinkBody

    if (!projectSlug) {
      return NextResponse.json({ error: 'projectSlug is required' }, { status: 400 })
    }

    const settings = readSettings()
    const projectPath = path.join(settings.projectsRoot, projectSlug)

    if (!fs.existsSync(projectPath)) {
      return NextResponse.json({ error: `Project "${projectSlug}" not found` }, { status: 404 })
    }

    let accountName = 'Stripe'
    try {
      if (fs.existsSync(STRIPE_CONFIG_FILE)) {
        const cfg = JSON.parse(fs.readFileSync(STRIPE_CONFIG_FILE, 'utf-8'))
        if (cfg.accountName) accountName = cfg.accountName
      }
    } catch { /* ignore */ }

    const section = [
      `## Stripe`,
      ``,
      `Account: ${accountName}`,
      `Mode: ${mode}`,
      webhookUrl ? `Webhook endpoint: ${webhookUrl}` : `Webhook endpoint: (not set)`,
      `Secret key: read from \`~/.claude/stripe-key\` — also available as STRIPE_SECRET_KEY vault secret`,
      notes ? `\n${notes}` : '',
      ``,
      `Use MCP tools (list_customers, list_subscriptions, create_payment_link, etc.) for Stripe operations.`,
    ].filter(l => l !== undefined).join('\n')

    const claudeMdPath = path.join(projectPath, 'CLAUDE.md')
    injectStripeSection(claudeMdPath, section)

    return NextResponse.json({ success: true })
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
