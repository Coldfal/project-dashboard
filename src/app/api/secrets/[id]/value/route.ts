import { NextRequest, NextResponse } from 'next/server'
import { readSecretsFile, decryptValue } from '@/lib/secrets'
import { getAppKey } from '@/lib/settings'

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { secrets } = readSecretsFile()
    const secret = secrets.find(s => s.id === params.id)
    if (!secret) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    const value = decryptValue(secret.encryptedValue, secret.iv, getAppKey())
    return NextResponse.json({ value })
  } catch {
    return NextResponse.json({ error: 'Decryption failed' }, { status: 500 })
  }
}

// Keep POST for backwards compat but ignore masterPassword
export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  return GET(req, { params })
}
