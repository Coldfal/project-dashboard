import { NextResponse } from 'next/server'
import { readAzureConfig } from '@/lib/azure'

export async function GET() {
  try {
    const config = readAzureConfig()
    if (!config) return NextResponse.json({ error: 'Azure not configured' }, { status: 400 })

    const { ClientSecretCredential } = await import('@azure/identity')
    const { SecretClient } = await import('@azure/keyvault-secrets')

    const credential = new ClientSecretCredential(config.tenantId, config.clientId, config.clientSecret)
    const client = new SecretClient(config.vaultUrl, credential)

    const secrets: Array<{
      name: string
      enabled: boolean
      contentType: string | undefined
      updatedOn: string | undefined
      tags: Record<string, string> | undefined
    }> = []

    for await (const props of client.listPropertiesOfSecrets()) {
      secrets.push({
        name: props.name,
        enabled: props.enabled ?? true,
        contentType: props.contentType,
        updatedOn: props.updatedOn?.toISOString(),
        tags: props.tags as Record<string, string> | undefined,
      })
    }

    return NextResponse.json({ secrets, vaultUrl: config.vaultUrl })
  } catch (err: unknown) {
    const msg = String(err)
    if (msg.includes('AADSTS') || msg.includes('401') || msg.includes('Unauthorized')) {
      return NextResponse.json({ error: 'Azure authentication failed.' }, { status: 401 })
    }
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
