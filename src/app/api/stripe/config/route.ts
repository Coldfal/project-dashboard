export const runtime = 'nodejs'

import { NextRequest, NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import os from 'os'
import crypto from 'crypto'
import {
  STRIPE_CONFIG_FILE,
  CLAUDE_GLOBAL_MD,
  CLAUDE_STRIPE_KEY_FILE,
  APP_DATA_DIR,
} from '@/lib/constants'
import { readSecretsFile, writeSecretsFile, encryptValue } from '@/lib/secrets'
import { readSettings } from '@/lib/settings'
import { injectSection, removeSection, refreshGlobalHeader } from '@/lib/claude-md'

export interface StripeConfig {
  connected: boolean
  accountId?: string
  accountName?: string
  email?: string
  liveMode?: boolean
  connectedAt?: string
}

function readConfig(): StripeConfig {
  try {
    if (!fs.existsSync(STRIPE_CONFIG_FILE)) return { connected: false }
    return JSON.parse(fs.readFileSync(STRIPE_CONFIG_FILE, 'utf-8'))
  } catch {
    return { connected: false }
  }
}

function buildStripeSection(
  keyFilePath: string,
  accountName: string,
  email: string,
  liveMode: boolean,
): string {
  return `## Stripe

You have Stripe access via MCP tools (preferred) and REST API.
Secret key: read from \`${keyFilePath.replace(/\\/g, '/')}\`
Account: ${accountName} (${email})
Mode: ${liveMode ? 'live' : 'test'}

Prefer MCP tools for Stripe operations — they are available natively:
list_customers, list_subscriptions, list_products, list_prices,
list_payment_intents, list_invoices, list_refunds, retrieve_balance,
create_product, create_price, create_payment_link, create_customer,
create_invoice, create_invoice_item, create_refund, update_subscription

REST API (fallback): https://api.stripe.com/v1
Auth: \`Authorization: Bearer <key>\`

Check the project's CLAUDE.md for per-project Stripe context (mode, webhook URL, key products).`
}

function injectIntoMcpPlugin(secretKey: string): void {
  // Try to inject into the Stripe Claude Code plugin's .mcp.json if it exists
  const pluginMcpPath = path.join(
    os.homedir(), '.claude', 'plugins', 'marketplaces',
    'claude-plugins-official', 'external_plugins', 'stripe', '.mcp.json',
  )
  if (!fs.existsSync(pluginMcpPath)) return
  try {
    const mcp = JSON.parse(fs.readFileSync(pluginMcpPath, 'utf-8'))
    const serverKey = Object.keys(mcp.mcpServers || {})[0]
    if (serverKey) {
      mcp.mcpServers[serverKey].env = {
        ...(mcp.mcpServers[serverKey].env || {}),
        STRIPE_SECRET_KEY: secretKey,
      }
      fs.writeFileSync(pluginMcpPath, JSON.stringify(mcp, null, 2))
    }
  } catch { /* ignore — plugin may update its own config */ }
}

// GET — connection status
export async function GET() {
  return NextResponse.json(readConfig())
}

// POST — connect
export async function POST(req: NextRequest) {
  try {
    const { secretKey } = await req.json() as { secretKey: string }

    if (!secretKey || typeof secretKey !== 'string' || !secretKey.startsWith('sk_')) {
      return NextResponse.json({ error: 'Invalid key — must start with sk_live_ or sk_test_' }, { status: 400 })
    }

    // Validate key + fetch account info from Stripe API
    const stripeRes = await fetch('https://api.stripe.com/v1/account', {
      headers: { Authorization: `Bearer ${secretKey}` },
    })
    if (!stripeRes.ok) {
      return NextResponse.json({ error: 'Invalid key — Stripe rejected it' }, { status: 401 })
    }
    const account = await stripeRes.json() as {
      id: string
      business_profile?: { name?: string }
      email?: string
      settings?: { dashboard?: { display_name?: string } }
      livemode: boolean
    }

    const accountName =
      account.settings?.dashboard?.display_name ||
      account.business_profile?.name ||
      account.id

    const email = account.email || ''
    const liveMode = account.livemode

    // Save to vault (encrypted)
    const settings = readSettings()
    const { encrypted, iv } = encryptValue(secretKey, settings.appKey)
    const secretsFile = readSecretsFile()
    secretsFile.secrets = secretsFile.secrets.filter(s => s.name !== 'STRIPE_SECRET_KEY')
    secretsFile.secrets.push({
      id: crypto.randomUUID(),
      name: 'STRIPE_SECRET_KEY',
      description: `Stripe ${liveMode ? 'live' : 'test'} secret key — managed by dashboard`,
      category: 'api-key',
      encryptedValue: encrypted,
      iv,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    })
    writeSecretsFile(secretsFile)

    // Write plaintext key to ~/.claude/stripe-key
    fs.mkdirSync(path.join(os.homedir(), '.claude'), { recursive: true })
    fs.writeFileSync(CLAUDE_STRIPE_KEY_FILE, secretKey, 'utf-8')

    // Save config
    const config: StripeConfig = {
      connected: true,
      accountId: account.id,
      accountName,
      email,
      liveMode,
      connectedAt: new Date().toISOString(),
    }
    fs.mkdirSync(APP_DATA_DIR, { recursive: true })
    fs.writeFileSync(STRIPE_CONFIG_FILE, JSON.stringify(config, null, 2))

    // Inject ## Stripe into ~/.claude/CLAUDE.md
    const section = buildStripeSection(CLAUDE_STRIPE_KEY_FILE, accountName, email, liveMode)
    injectSection(CLAUDE_GLOBAL_MD, section)
    refreshGlobalHeader()

    // Best-effort: inject into MCP plugin config if installed
    injectIntoMcpPlugin(secretKey)

    return NextResponse.json({ connected: true, accountName, email, liveMode })
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

// DELETE — disconnect
export async function DELETE() {
  try {
    const secretsFile = readSecretsFile()
    secretsFile.secrets = secretsFile.secrets.filter(s => s.name !== 'STRIPE_SECRET_KEY')
    writeSecretsFile(secretsFile)

    try { fs.unlinkSync(CLAUDE_STRIPE_KEY_FILE) } catch { /* already gone */ }
    try { fs.unlinkSync(STRIPE_CONFIG_FILE) } catch { /* already gone */ }

    removeSection(CLAUDE_GLOBAL_MD, '## Stripe')
    refreshGlobalHeader()

    return NextResponse.json({ success: true })
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
