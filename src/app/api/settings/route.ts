import { NextRequest, NextResponse } from 'next/server'
import { readSettings, writeSettings } from '@/lib/settings'

export async function GET() {
  return NextResponse.json(readSettings())
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json()
    const updated = writeSettings(body)
    return NextResponse.json(updated)
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
