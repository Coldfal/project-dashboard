import { NextRequest, NextResponse } from 'next/server'
import { readSecretsFile, writeSecretsFile, encryptValue } from '@/lib/secrets'
import { getAppKey } from '@/lib/settings'

export async function PUT(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { name, description, category, value } = await req.json()
    const file = readSecretsFile()
    const idx = file.secrets.findIndex(s => s.id === params.id)
    if (idx === -1) return NextResponse.json({ error: 'Not found' }, { status: 404 })

    const existing = file.secrets[idx]
    const updates: Partial<typeof existing> = {
      name: name ?? existing.name,
      description: description ?? existing.description,
      category: category ?? existing.category,
      updatedAt: new Date().toISOString(),
    }
    if (value) {
      const { encrypted, iv } = encryptValue(value, getAppKey())
      updates.encryptedValue = encrypted
      updates.iv = iv
    }
    file.secrets[idx] = { ...existing, ...updates }
    writeSecretsFile(file)
    return NextResponse.json({ success: true })
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const file = readSecretsFile()
    file.secrets = file.secrets.filter(s => s.id !== params.id)
    writeSecretsFile(file)
    return NextResponse.json({ success: true })
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
