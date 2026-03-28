import { NextRequest, NextResponse } from 'next/server'
import { execSync } from 'child_process'

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { pid: string } }
) {
  try {
    const pid = parseInt(params.pid)
    if (isNaN(pid)) return NextResponse.json({ error: 'Invalid pid' }, { status: 400 })
    process.kill(pid, 'SIGTERM')
    return NextResponse.json({ success: true })
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
