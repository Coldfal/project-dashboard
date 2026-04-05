export const runtime = 'nodejs'

import { NextResponse } from 'next/server'
import { exec, execSync } from 'child_process'
import path from 'path'
import os from 'os'

const TASK_NAME = 'ProjectDashboard'
// __dirname not available in Next.js edge-style imports, use process.cwd()
const DASHBOARD_PATH = path.join(process.cwd())

function getTaskState(): { registered: boolean; running: boolean } {
  if (os.platform() !== 'win32') return { registered: false, running: false }
  try {
    const out = execSync(
      `powershell -Command "(Get-ScheduledTask -TaskName '${TASK_NAME}' -ErrorAction SilentlyContinue).State"`,
      { timeout: 5000 }
    ).toString().trim()
    if (!out) return { registered: false, running: false }
    return { registered: true, running: out === 'Running' }
  } catch {
    return { registered: false, running: false }
  }
}

// GET — return current autostart status
export async function GET() {
  if (os.platform() !== 'win32') {
    return NextResponse.json({ supported: false })
  }
  const state = getTaskState()
  return NextResponse.json({ supported: true, ...state })
}

// POST — action: 'start' | 'stop' | 'remove'
export async function POST(req: Request) {
  if (os.platform() !== 'win32') {
    return NextResponse.json({ error: 'Not supported on this platform' }, { status: 400 })
  }

  const { action } = await req.json()

  try {
    if (action === 'start') {
      execSync(`powershell -Command "Start-ScheduledTask -TaskName '${TASK_NAME}'"`, { timeout: 5000 })
    } else if (action === 'stop') {
      execSync(`powershell -Command "Stop-ScheduledTask -TaskName '${TASK_NAME}'"`, { timeout: 5000 })
    } else if (action === 'remove') {
      execSync(`powershell -Command "Stop-ScheduledTask -TaskName '${TASK_NAME}' -ErrorAction SilentlyContinue; Unregister-ScheduledTask -TaskName '${TASK_NAME}' -Confirm:\\$false"`, { timeout: 5000 })
    } else if (action === 'setup') {
      // Launch setup script in a visible PowerShell window
      const script = path.join(DASHBOARD_PATH, 'setup-autostart.ps1')
      exec(`start powershell -File "${script}"`)
    } else {
      return NextResponse.json({ error: 'Unknown action' }, { status: 400 })
    }
    return NextResponse.json({ success: true })
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
