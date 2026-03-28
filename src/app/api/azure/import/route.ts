import { NextRequest, NextResponse } from 'next/server'
import { readAzureConfig } from '@/lib/azure'
import { encryptValue, readSecretsFile, writeSecretsFile } from '@/lib/secrets'
import { getAppKey } from '@/lib/settings'
import { v4 as uuidv4 } from 'uuid'

export async function POST(req: NextRequest) {
  try {
    const { secretNames } = await req.json()

    const config = readAzureConfig()
    if (!config) return NextResponse.json({ error: 'Azure not configured' }, { status: 400 })

    const { ClientSecretCredential } = await import('@azure/identity')
    const { SecretClient } = await import('@azure/keyvault-secrets')

    const credential = new ClientSecretCredential(config.tenantId, config.clientId, config.clientSecret)
    const client = new SecretClient(config.vaultUrl, credential)
    const appKey = getAppKey()

    const file = readSecretsFile()
    const now = new Date().toISOString()
    const imported: string[] = []
    const skipped: string[] = []

    const toImport: string[] = secretNames?.length > 0 ? secretNames : []
    if (toImport.length === 0) {
      for await (const props of client.listPropertiesOfSecrets()) {
        if (props.enabled !== false) toImport.push(props.name)
      }
    }

    for (const name of toImport) {
      try {
        const secret = await client.getSecret(name)
        if (!secret.value) { skipped.push(name); continue }

        const existing = file.secrets.find(s => s.name === name)
        const { encrypted, iv } = encryptValue(secret.value, appKey)

        const entry = {
          id: existing?.id || uuidv4(),
          name,
          description: `From Azure Key Vault — ${config.vaultUrl}`,
          category: 'api-key' as const,
          encryptedValue: encrypted,
          iv,
          createdAt: existing?.createdAt || now,
          updatedAt: now,
        }

        file.secrets = existing
          ? file.secrets.map(s => s.id === existing.id ? entry : s)
          : [...file.secrets, entry]

        imported.push(name)
      } catch {
        skipped.push(name)
      }
    }

    writeSecretsFile(file)
    return NextResponse.json({ imported, skipped })
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
