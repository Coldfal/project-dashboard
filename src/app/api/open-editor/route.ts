import { NextRequest, NextResponse } from 'next/server'
import { exec } from 'child_process'

export async function POST(req: NextRequest) {
  try {
    const { path, editor } = await req.json()
    const cmd = editor === 'cursor' ? `cursor "${path}"` : `code "${path}"`
    exec(cmd)
    return NextResponse.json({ success: true })
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
