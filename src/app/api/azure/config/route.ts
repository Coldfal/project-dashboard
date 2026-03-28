import { NextRequest, NextResponse } from 'next/server'
import { readAzureConfig, writeAzureConfig, deleteAzureConfig } from '@/lib/azure'

export async function GET() {
  const config = readAzureConfig()
  if (!config) return NextResponse.json({ connected: false })
  const { clientSecret, ...safe } = config
  return NextResponse.json({ connected: true, ...safe })
}

export async function POST(req: NextRequest) {
  try {
    const { tenantId, clientId, clientSecret, vaultUrl } = await req.json()

    if (!tenantId || !clientId || !clientSecret || !vaultUrl) {
      return NextResponse.json({ error: 'All fields are required' }, { status: 400 })
    }

    const normalizedUrl = vaultUrl.trim().replace(/\/$/, '')

    // Test the connection before saving by fetching a token directly
    const { ClientSecretCredential } = await import('@azure/identity')
    const { SecretClient } = await import('@azure/keyvault-secrets')

    try {
      const credential = new ClientSecretCredential(tenantId, clientId, clientSecret)
      // Get a token first — this is the real auth test
      await credential.getToken('https://vault.azure.net/.default')
    } catch (err: unknown) {
      return NextResponse.json({
        error: `Azure authentication failed: ${String(err).split('\n')[0]}`,
      }, { status: 401 })
    }

    writeAzureConfig({
      tenantId,
      clientId,
      clientSecret,
      vaultUrl: normalizedUrl,
      connectedAt: new Date().toISOString(),
    })

    return NextResponse.json({ success: true, tenantId, clientId, vaultUrl: normalizedUrl })
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

export async function DELETE() {
  deleteAzureConfig()
  return NextResponse.json({ success: true })
}
