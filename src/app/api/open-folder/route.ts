import { NextRequest, NextResponse } from 'next/server'
import { exec } from 'child_process'
import os from 'os'

export async function POST(req: NextRequest) {
  try {
    const { path } = await req.json()
    const platform = os.platform()
    let cmd: string
    if (platform === 'win32') {
      cmd = `explorer "${path}"`
    } else if (platform === 'darwin') {
      cmd = `open "${path}"`
    } else {
      cmd = `xdg-open "${path}"`
    }
    exec(cmd)
    return NextResponse.json({ success: true })
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
