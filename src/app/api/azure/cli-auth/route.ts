export const runtime = 'nodejs'

import { NextResponse } from 'next/server'
import { execSync, exec } from 'child_process'
import fs from 'fs'
import path from 'path'
import os from 'os'
import { readAzureConfig } from '@/lib/azure'
import { CLAUDE_GLOBAL_MD, APP_DATA_DIR } from '@/lib/constants'
import { injectSection, removeSection, refreshGlobalHeader } from '@/lib/claude-md'

interface CliStatus {
  installed: boolean
  authenticated: boolean
  account?: { name: string; id: string; tenantId: string }
  error?: string
}

function checkCli(): CliStatus {
  // Check installed
  try {
    execSync('az --version', { timeout: 5000, stdio: 'pipe' })
  } catch {
    return { installed: false, authenticated: false }
  }

  // Check authenticated
  try {
    const raw = execSync('az account show --output json', { timeout: 8000, stdio: 'pipe' }).toString()
    const account = JSON.parse(raw)
    return {
      installed: true,
      authenticated: true,
      account: { name: account.name, id: account.id, tenantId: account.tenantId },
    }
  } catch {
    return { installed: true, authenticated: false }
  }
}

function buildAzureSection(
  accountName: string,
  subscriptionId: string,
  tenantId: string,
  clientId: string,
  vaultUrl: string,
  reauthScriptPath: string,
): string {
  const vaultName = vaultUrl.replace('https://', '').replace('.vault.azure.net', '').replace(/\/$/, '')

  return `## Azure

You have access to Azure CLI, authenticated as a service principal.
Subscription: ${accountName} (${subscriptionId})
Tenant ID: ${tenantId}
App (Client) ID: ${clientId}
Key Vault: ${vaultName} (${vaultUrl})

Use \`az\` commands to manage all Azure resources:
- Confirm auth: \`az account show\`
- List resource groups: \`az group list -o table\`
- List all resources: \`az resource list -o table\`
- Key Vault secrets: \`az keyvault secret list --vault-name ${vaultName} -o table\`
- App Services: \`az webapp list -o table\`
- Storage accounts: \`az storage account list -o table\`

If auth expires, run: \`${reauthScriptPath.replace(/\\/g, '/')}\``
}

function writeReauthScript(tenantId: string, clientId: string, clientSecret: string): string {
  const scriptPath = path.join(APP_DATA_DIR, 'azure-reauth.ps1')
  fs.mkdirSync(APP_DATA_DIR, { recursive: true })
  fs.writeFileSync(scriptPath, [
    `# Azure CLI re-authentication script`,
    `# Run this if 'az account show' fails or returns an error`,
    `az login --service-principal -u '${clientId}' -p '${clientSecret}' --tenant '${tenantId}'`,
    `Write-Host "Azure CLI re-authenticated." -ForegroundColor Green`,
    `az account show --output table`,
  ].join('\n'))
  return scriptPath
}

// GET — check CLI install + auth status
export async function GET() {
  return NextResponse.json(checkCli())
}

// POST — authenticate CLI using stored SP credentials + inject CLAUDE.md section
export async function POST() {
  try {
    const config = readAzureConfig()
    if (!config) {
      return NextResponse.json({ error: 'Azure not connected — configure Key Vault first' }, { status: 400 })
    }

    const { tenantId, clientId, clientSecret, vaultUrl } = config

    // Run az login --service-principal (synchronous, short timeout)
    try {
      execSync(
        `az login --service-principal -u "${clientId}" -p "${clientSecret}" --tenant "${tenantId}" --output none`,
        { timeout: 20000, stdio: 'pipe' },
      )
    } catch (e) {
      return NextResponse.json({ error: `az login failed: ${String(e).split('\n')[0]}` }, { status: 500 })
    }

    // Get account info
    const accountRaw = execSync('az account show --output json', { timeout: 8000, stdio: 'pipe' }).toString()
    const account = JSON.parse(accountRaw)

    // Write re-auth script
    const reauthPath = writeReauthScript(tenantId, clientId, clientSecret)

    // Inject ## Azure section into ~/.claude/CLAUDE.md
    const section = buildAzureSection(
      account.name,
      account.id,
      tenantId,
      clientId,
      vaultUrl,
      reauthPath,
    )
    injectSection(CLAUDE_GLOBAL_MD, section)
    refreshGlobalHeader()

    return NextResponse.json({
      success: true,
      account: { name: account.name, id: account.id, tenantId },
    })
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

// DELETE — logout + remove CLAUDE.md section
export async function DELETE() {
  try {
    exec('az logout', { timeout: 5000 })
  } catch { /* ignore */ }

  removeSection(CLAUDE_GLOBAL_MD, '## Azure')
  refreshGlobalHeader()

  // Remove re-auth script
  try {
    const scriptPath = path.join(APP_DATA_DIR, 'azure-reauth.ps1')
    if (fs.existsSync(scriptPath)) fs.unlinkSync(scriptPath)
  } catch { /* ignore */ }

  return NextResponse.json({ success: true })
}
