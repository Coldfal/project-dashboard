import { NextRequest, NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import { v4 as uuidv4 } from 'uuid'
import { ENV_DIR } from '@/lib/constants'
import { encryptValue, decryptValue } from '@/lib/secrets'
import { getAppKey } from '@/lib/settings'

interface EnvVar {
  id: string
  key: string
  encryptedValue: string
  iv: string
  description: string
  secretRef?: string
  required: boolean
  lastUpdated: string
}

interface ProjectEnvFile {
  projectSlug: string
  vars: EnvVar[]
  lastWritten?: string
}

function getEnvFilePath(slug: string) {
  return path.join(ENV_DIR, `${slug}.json`)
}

function readEnvFile(slug: string): ProjectEnvFile {
  const filePath = getEnvFilePath(slug)
  if (!fs.existsSync(filePath)) return { projectSlug: slug, vars: [] }
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf-8'))
  } catch {
    return { projectSlug: slug, vars: [] }
  }
}

function writeEnvFile(data: ProjectEnvFile) {
  if (!fs.existsSync(ENV_DIR)) fs.mkdirSync(ENV_DIR, { recursive: true })
  fs.writeFileSync(getEnvFilePath(data.projectSlug), JSON.stringify(data, null, 2))
}

// GET: list env vars (keys + descriptions only, no decrypted values)
export async function GET(
  _req: NextRequest,
  { params }: { params: { slug: string } }
) {
  try {
    const file = readEnvFile(params.slug)
    // Return metadata only (never decrypted values in list)
    const vars = file.vars.map(({ id, key, description, required, secretRef, lastUpdated, encryptedValue, iv }) => ({
      id,
      key,
      description,
      required,
      secretRef,
      lastUpdated,
      hasValue: !!(encryptedValue && iv),
    }))
    return NextResponse.json({ vars, lastWritten: file.lastWritten })
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

// POST: add a new env var
export async function POST(
  req: NextRequest,
  { params }: { params: { slug: string } }
) {
  try {
    const { key, value, description, required, secretRef } = await req.json()
    if (!key) return NextResponse.json({ error: 'Key is required' }, { status: 400 })

    const file = readEnvFile(params.slug)
    const existing = file.vars.find(v => v.key === key)
    if (existing) return NextResponse.json({ error: `Key "${key}" already exists` }, { status: 409 })

    const appKey = getAppKey()
    const now = new Date().toISOString()
    let encryptedValue = ''
    let iv = ''
    if (value) {
      const enc = encryptValue(value, appKey)
      encryptedValue = enc.encrypted
      iv = enc.iv
    }

    file.vars.push({ id: uuidv4(), key, encryptedValue, iv, description: description || '', required: !!required, secretRef, lastUpdated: now })
    writeEnvFile(file)
    return NextResponse.json({ success: true })
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

// PUT: update an existing env var
export async function PUT(
  req: NextRequest,
  { params }: { params: { slug: string } }
) {
  try {
    const { id, key, value, description, required, secretRef } = await req.json()
    const file = readEnvFile(params.slug)
    const idx = file.vars.findIndex(v => v.id === id)
    if (idx === -1) return NextResponse.json({ error: 'Not found' }, { status: 404 })

    const appKey = getAppKey()
    const existing = file.vars[idx]
    const updates: Partial<EnvVar> = { key: key ?? existing.key, description: description ?? existing.description, required: required ?? existing.required, secretRef: secretRef ?? existing.secretRef, lastUpdated: new Date().toISOString() }
    if (value !== undefined) {
      const enc = encryptValue(value, appKey)
      updates.encryptedValue = enc.encrypted
      updates.iv = enc.iv
    }
    file.vars[idx] = { ...existing, ...updates }
    writeEnvFile(file)
    return NextResponse.json({ success: true })
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

// DELETE: remove an env var by id (query param)
export async function DELETE(
  req: NextRequest,
  { params }: { params: { slug: string } }
) {
  try {
    const { searchParams } = new URL(req.url)
    const id = searchParams.get('id')
    if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 })
    const file = readEnvFile(params.slug)
    file.vars = file.vars.filter(v => v.id !== id)
    writeEnvFile(file)
    return NextResponse.json({ success: true })
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
