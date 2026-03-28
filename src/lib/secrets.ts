import crypto from 'crypto'
import fs from 'fs'
import { SECRETS_FILE, APP_DATA_DIR } from './constants'

export type SecretCategory = 'api-key' | 'token' | 'password' | 'ssh' | 'other'

export interface Secret {
  id: string
  name: string
  description: string
  category: SecretCategory
  encryptedValue: string
  iv: string
  createdAt: string
  updatedAt: string
}

export interface SecretsFile {
  secrets: Secret[]
}

const ALGORITHM = 'aes-256-gcm'

function deriveKey(masterPassword: string, salt: Buffer): Buffer {
  return crypto.pbkdf2Sync(masterPassword, salt, 100000, 32, 'sha256')
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex')
  const hash = crypto.createHmac('sha256', salt).update(password).digest('hex')
  return `${salt}:${hash}`
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, hash] = storedHash.split(':')
  const computed = crypto.createHmac('sha256', salt).update(password).digest('hex')
  return computed === hash
}

export function encryptValue(plaintext: string, masterPassword: string): { encrypted: string; iv: string } {
  const salt = crypto.randomBytes(16)
  const key = deriveKey(masterPassword, salt)
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv) as crypto.CipherGCM
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf-8'), cipher.final()])
  const tag = cipher.getAuthTag()
  // Store: salt(16) + tag(16) + encrypted
  const combined = Buffer.concat([salt, tag, encrypted])
  return {
    encrypted: combined.toString('base64'),
    iv: iv.toString('base64'),
  }
}

export function decryptValue(encryptedBase64: string, ivBase64: string, masterPassword: string): string {
  const combined = Buffer.from(encryptedBase64, 'base64')
  const iv = Buffer.from(ivBase64, 'base64')
  const salt = combined.subarray(0, 16)
  const tag = combined.subarray(16, 32)
  const encrypted = combined.subarray(32)
  const key = deriveKey(masterPassword, salt)
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv) as crypto.DecipherGCM
  decipher.setAuthTag(tag)
  return decipher.update(encrypted) + decipher.final('utf-8')
}

export function readSecretsFile(): SecretsFile {
  try {
    fs.mkdirSync(APP_DATA_DIR, { recursive: true })
    if (!fs.existsSync(SECRETS_FILE)) return { secrets: [] }
    return JSON.parse(fs.readFileSync(SECRETS_FILE, 'utf-8'))
  } catch {
    return { secrets: [] }
  }
}

export function writeSecretsFile(data: SecretsFile): void {
  fs.mkdirSync(APP_DATA_DIR, { recursive: true })
  fs.writeFileSync(SECRETS_FILE, JSON.stringify(data, null, 2))
}
