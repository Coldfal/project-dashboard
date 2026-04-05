export const runtime = 'nodejs'

import { NextRequest, NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import os from 'os'
import {
  VERCEL_CONFIG_FILE,
  CLAUDE_GLOBAL_MD,
  CLAUDE_VERCEL_TOKEN_FILE,
  APP_DATA_DIR,
} from '@/lib/constants'
import { readSecretsFile, writeSecretsFile, encryptValue } from '@/lib/secrets'
import { readSettings } from '@/lib/settings'
import { injectSection, removeSection, refreshGlobalHeader } from '@/lib/claude-md'
import crypto from 'crypto'

export interface VercelConfig {
  connected: boolean
  accountName?: string
  accountSlug?: string
  teamId?: string
  teamSlug?: string
  connectedAt?: string
}

function readConfig(): VercelConfig {
  try {
    if (!fs.existsSync(VERCEL_CONFIG_FILE)) return { connected: false }
    return JSON.parse(fs.readFileSync(VERCEL_CONFIG_FILE, 'utf-8'))
  } catch {
    return { connected: false }
  }
}

function buildVercelSection(
  tokenFilePath: string,
  accountName: string,
  accountSlug: string,
  teamSlug?: string,
): string {
  const teamLine = teamSlug
    ? `Team: ${teamSlug}`
    : `Account type: personal`

  return `## Vercel

You have access to the Vercel REST API.
Token: read the file at \`${tokenFilePath.replace(/\\/g, '/')}\` to get your Bearer token.
Account: ${accountName} (@${accountSlug})
${teamLine}
API base: https://api.vercel.com
Auth header: \`Authorization: Bearer <token>\`

Useful endpoints:
- List projects: \`GET /v9/projects\`
- List deployments: \`GET /v9/deployments?projectId={id}&limit=5\`
- Project env vars: \`GET /v9/projects/{id}/env\`
- Trigger deploy: \`POST /v13/deployments\`

When working on a Vercel project, check the project's CLAUDE.md for the specific project ID and URL.`
}

// GET — return current connection status
export async function GET() {
  return NextResponse.json(readConfig())
}

// POST — connect with token
export async function POST(req: NextRequest) {
  try {
    const { token, teamSlug } = await req.json() as { token: string; teamSlug?: string }

    if (!token || typeof token !== 'string') {
      return NextResponse.json({ error: 'Token is required' }, { status: 400 })
    }

    // Validate token + fetch account info from Vercel API
    const userRes = await fetch('https://api.vercel.com/v2/user', {
      headers: { Authorization: `Bearer ${token}` },
    })
    if (!userRes.ok) {
      return NextResponse.json({ error: 'Invalid token — Vercel API rejected it' }, { status: 401 })
    }
    const { user } = await userRes.json() as { user: { name: string; username: string } }

    // Optionally resolve team
    let teamId: string | undefined
    let resolvedTeamSlug: string | undefined
    if (teamSlug) {
      const teamsRes = await fetch('https://api.vercel.com/v2/teams', {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (teamsRes.ok) {
        const { teams } = await teamsRes.json() as { teams: { id: string; slug: string }[] }
        const found = teams.find(t => t.slug === teamSlug)
        if (found) { teamId = found.id; resolvedTeamSlug = found.slug }
      }
    }

    // Save token encrypted in vault
    const settings = readSettings()
    const { encrypted, iv } = encryptValue(token, settings.appKey)
    const secretsFile = readSecretsFile()
    // Remove existing VERCEL_TOKEN if present
    secretsFile.secrets = secretsFile.secrets.filter(s => s.name !== 'VERCEL_TOKEN')
    secretsFile.secrets.push({
      id: crypto.randomUUID(),
      name: 'VERCEL_TOKEN',
      description: 'Vercel API token — managed by dashboard Vercel integration',
      category: 'api-key',
      encryptedValue: encrypted,
      iv,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    })
    writeSecretsFile(secretsFile)

    // Write plaintext token to ~/.claude/vercel-token
    fs.mkdirSync(path.join(os.homedir(), '.claude'), { recursive: true })
    fs.writeFileSync(CLAUDE_VERCEL_TOKEN_FILE, token, 'utf-8')

    // Save config
    const config: VercelConfig = {
      connected: true,
      accountName: user.name || user.username,
      accountSlug: user.username,
      teamId,
      teamSlug: resolvedTeamSlug,
      connectedAt: new Date().toISOString(),
    }
    fs.mkdirSync(APP_DATA_DIR, { recursive: true })
    fs.writeFileSync(VERCEL_CONFIG_FILE, JSON.stringify(config, null, 2))

    // Inject ## Vercel section into ~/.claude/CLAUDE.md
    const section = buildVercelSection(
      CLAUDE_VERCEL_TOKEN_FILE,
      config.accountName!,
      config.accountSlug!,
      config.teamSlug,
    )
    injectSection(CLAUDE_GLOBAL_MD, section)
    refreshGlobalHeader()

    return NextResponse.json({ connected: true, accountName: config.accountName, accountSlug: config.accountSlug })
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

// DELETE — disconnect
export async function DELETE() {
  try {
    // Remove vault secret
    const secretsFile = readSecretsFile()
    secretsFile.secrets = secretsFile.secrets.filter(s => s.name !== 'VERCEL_TOKEN')
    writeSecretsFile(secretsFile)

    // Remove token file
    try { fs.unlinkSync(CLAUDE_VERCEL_TOKEN_FILE) } catch { /* already gone */ }

    // Remove config
    try { fs.unlinkSync(VERCEL_CONFIG_FILE) } catch { /* already gone */ }

    // Remove ## Vercel section from global CLAUDE.md
    removeSection(CLAUDE_GLOBAL_MD, '## Vercel')
    refreshGlobalHeader()

    return NextResponse.json({ success: true })
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
