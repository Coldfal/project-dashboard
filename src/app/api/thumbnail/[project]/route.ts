import { NextRequest, NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import { THUMBNAILS_DIR } from '@/lib/constants'

export async function GET(
  _req: NextRequest,
  { params }: { params: { project: string } }
) {
  fs.mkdirSync(THUMBNAILS_DIR, { recursive: true })
  const extensions = ['jpg', 'jpeg', 'png', 'gif', 'webp']
  for (const ext of extensions) {
    const filePath = path.join(THUMBNAILS_DIR, `${params.project}.${ext}`)
    if (fs.existsSync(filePath)) {
      const data = fs.readFileSync(filePath)
      const mimeTypes: Record<string, string> = {
        jpg: 'image/jpeg',
        jpeg: 'image/jpeg',
        png: 'image/png',
        gif: 'image/gif',
        webp: 'image/webp',
      }
      return new Response(data, {
        headers: { 'Content-Type': mimeTypes[ext] || 'image/jpeg' },
      })
    }
  }
  return NextResponse.json({ error: 'Not found' }, { status: 404 })
}

export async function POST(
  req: NextRequest,
  { params }: { params: { project: string } }
) {
  try {
    fs.mkdirSync(THUMBNAILS_DIR, { recursive: true })
    const formData = await req.formData()
    const file = formData.get('file') as File | null
    if (!file) return NextResponse.json({ error: 'No file' }, { status: 400 })

    const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg'
    const allowed = ['jpg', 'jpeg', 'png', 'gif', 'webp']
    if (!allowed.includes(ext)) {
      return NextResponse.json({ error: 'Invalid file type' }, { status: 400 })
    }

    // Remove old thumbnails
    for (const e of allowed) {
      const old = path.join(THUMBNAILS_DIR, `${params.project}.${e}`)
      if (fs.existsSync(old)) fs.unlinkSync(old)
    }

    const arrayBuffer = await file.arrayBuffer()
    const buffer = Buffer.from(arrayBuffer)
    fs.writeFileSync(path.join(THUMBNAILS_DIR, `${params.project}.${ext}`), buffer)

    return NextResponse.json({ success: true, url: `/api/thumbnail/${params.project}` })
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
