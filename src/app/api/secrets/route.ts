import { NextRequest, NextResponse } from 'next/server'
import { v4 as uuidv4 } from 'uuid'
import { readSecretsFile, writeSecretsFile, encryptValue } from '@/lib/secrets'
import { getAppKey } from '@/lib/settings'

export async function GET() {
  const { secrets } = readSecretsFile()
  const safe = secrets.map(({ id, name, description, category, createdAt, updatedAt }) => ({
    id, name, description, category, createdAt, updatedAt,
  }))
  return NextResponse.json(safe)
}

export async function POST(req: NextRequest) {
  try {
    const { name, description, category, value } = await req.json()
    if (!name || !value) {
      return NextResponse.json({ error: 'Name and value are required' }, { status: 400 })
    }

    const { encrypted, iv } = encryptValue(value, getAppKey())
    const file = readSecretsFile()
    const now = new Date().toISOString()
    const secret = {
      id: uuidv4(),
      name,
      description: description || '',
      category: category || 'other',
      encryptedValue: encrypted,
      iv,
      createdAt: now,
      updatedAt: now,
    }
    file.secrets.push(secret)
    writeSecretsFile(file)
    return NextResponse.json({ id: secret.id, name, description, category })
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
