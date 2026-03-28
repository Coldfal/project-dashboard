import fs from 'fs'
import path from 'path'
import { APP_DATA_DIR } from './constants'

const AZURE_FILE = path.join(APP_DATA_DIR, 'azure.json')

export interface AzureConfig {
  tenantId: string
  clientId: string
  clientSecret: string   // stored plain — file is local, git-ignored
  vaultUrl: string
  connectedAt?: string
}

export function readAzureConfig(): AzureConfig | null {
  try {
    if (!fs.existsSync(AZURE_FILE)) return null
    const raw = JSON.parse(fs.readFileSync(AZURE_FILE, 'utf-8'))
    // Migrate old encrypted format transparently
    if (raw.clientSecretEncrypted) return null
    return raw
  } catch {
    return null
  }
}

export function writeAzureConfig(config: AzureConfig): void {
  fs.mkdirSync(APP_DATA_DIR, { recursive: true })
  fs.writeFileSync(AZURE_FILE, JSON.stringify(config, null, 2))
}

export function deleteAzureConfig(): void {
  if (fs.existsSync(AZURE_FILE)) fs.unlinkSync(AZURE_FILE)
}
