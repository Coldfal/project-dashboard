export const runtime = 'nodejs'

import { NextResponse } from 'next/server'
import { readSecretsFile, decryptValue } from '@/lib/secrets'
import { readSettings } from '@/lib/settings'
import { VERCEL_CONFIG_FILE } from '@/lib/constants'
import fs from 'fs'

export interface VercelProject {
  id: string
  name: string
  framework?: string
  url?: string  // production alias
  teamSlug?: string
}

// 60-second in-memory cache
let cache: { projects: VercelProject[]; ts: number } | null = null

export async function GET() {
  try {
    // Check cache
    if (cache && Date.now() - cache.ts < 60_000) {
      return NextResponse.json({ projects: cache.projects })
    }

    // Get token from vault
    const settings = readSettings()
    const { secrets } = readSecretsFile()
    const secret = secrets.find(s => s.name === 'VERCEL_TOKEN')
    if (!secret) {
      return NextResponse.json({ error: 'Not connected to Vercel' }, { status: 401 })
    }
    const token = decryptValue(secret.encryptedValue, secret.iv, settings.appKey)

    // Get team scope if configured
    let teamParam = ''
    try {
      if (fs.existsSync(VERCEL_CONFIG_FILE)) {
        const config = JSON.parse(fs.readFileSync(VERCEL_CONFIG_FILE, 'utf-8'))
        if (config.teamId) teamParam = `?teamId=${config.teamId}`
      }
    } catch { /* ignore */ }

    const res = await fetch(`https://api.vercel.com/v9/projects${teamParam}`, {
      headers: { Authorization: `Bearer ${token}` },
    })

    if (!res.ok) {
      return NextResponse.json({ error: 'Failed to fetch Vercel projects' }, { status: res.status })
    }

    const data = await res.json() as { projects: Array<{
      id: string
      name: string
      framework?: string
      alias?: Array<{ domain: string }>
    }> }

    const projects: VercelProject[] = data.projects.map(p => ({
      id: p.id,
      name: p.name,
      framework: p.framework ?? undefined,
      url: p.alias?.[0]?.domain ? `https://${p.alias[0].domain}` : undefined,
    }))

    cache = { projects, ts: Date.now() }
    return NextResponse.json({ projects })
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
