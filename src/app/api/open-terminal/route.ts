import { NextRequest, NextResponse } from 'next/server'
import { exec } from 'child_process'
import os from 'os'

export async function POST(req: NextRequest) {
  try {
    const { path } = await req.json()
    const platform = os.platform()
    let cmd: string
    if (platform === 'win32') {
      cmd = `start cmd /K "cd /d ${path}"`
    } else if (platform === 'darwin') {
      cmd = `open -a Terminal "${path}"`
    } else {
      cmd = `x-terminal-emulator --working-directory="${path}" || gnome-terminal --working-directory="${path}" || xterm -e "cd ${path} && bash"`
    }
    exec(cmd)
    return NextResponse.json({ success: true })
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
