import { NextRequest, NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import { v4 as uuidv4 } from 'uuid'
import { DEPLOYMENTS_DIR } from '@/lib/constants'

export interface DeploymentTarget {
  id: string
  name: string
  url: string
  provider: string
  envLabel?: string
  lastDeployedAt?: string
  notes?: string
}

function getFilePath(slug: string) {
  return path.join(DEPLOYMENTS_DIR, `${slug}.json`)
}

function readDeployments(slug: string): DeploymentTarget[] {
  const fp = getFilePath(slug)
  if (!fs.existsSync(fp)) return []
  try { return JSON.parse(fs.readFileSync(fp, 'utf-8')) } catch { return [] }
}

function writeDeployments(slug: string, targets: DeploymentTarget[]) {
  if (!fs.existsSync(DEPLOYMENTS_DIR)) fs.mkdirSync(DEPLOYMENTS_DIR, { recursive: true })
  fs.writeFileSync(getFilePath(slug), JSON.stringify(targets, null, 2))
}

export async function GET(
  _req: NextRequest,
  { params }: { params: { slug: string } }
) {
  try {
    return NextResponse.json(readDeployments(params.slug))
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: { slug: string } }
) {
  try {
    const { name, url, provider, envLabel, notes } = await req.json()
    if (!name || !url) return NextResponse.json({ error: 'name and url required' }, { status: 400 })
    const targets = readDeployments(params.slug)
    targets.push({ id: uuidv4(), name, url, provider: provider || 'other', envLabel, notes })
    writeDeployments(params.slug, targets)
    return NextResponse.json({ success: true })
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: { slug: string } }
) {
  try {
    const { id, ...updates } = await req.json()
    const targets = readDeployments(params.slug)
    const idx = targets.findIndex(t => t.id === id)
    if (idx === -1) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    targets[idx] = { ...targets[idx], ...updates }
    writeDeployments(params.slug, targets)
    return NextResponse.json({ success: true })
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: { slug: string } }
) {
  try {
    const { searchParams } = new URL(req.url)
    const id = searchParams.get('id')
    if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 })
    const targets = readDeployments(params.slug)
    writeDeployments(params.slug, targets.filter(t => t.id !== id))
    return NextResponse.json({ success: true })
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
