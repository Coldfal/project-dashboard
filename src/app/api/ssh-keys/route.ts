import { NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import os from 'os'
import { execSync } from 'child_process'

export async function GET() {
  try {
    const sshDir = path.join(os.homedir(), '.ssh')
    if (!fs.existsSync(sshDir)) return NextResponse.json([])

    const files = fs.readdirSync(sshDir)
    const pubKeys = files.filter(f => f.endsWith('.pub'))

    const keys = pubKeys.map(file => {
      const fullPath = path.join(sshDir, file)
      const content = fs.readFileSync(fullPath, 'utf-8').trim()
      let fingerprint = ''
      try {
        const out = execSync(`ssh-keygen -lf "${fullPath}" 2>/dev/null || ssh-keygen -lf "${fullPath}"`, {
          encoding: 'utf-8',
          timeout: 3000,
        })
        fingerprint = out.trim().split(' ').slice(1, 2).join('')
      } catch {
        fingerprint = 'unavailable'
      }
      const parts = content.split(' ')
      return {
        name: file,
        type: parts[0] || 'unknown',
        fingerprint,
        publicKey: content,
      }
    })

    return NextResponse.json(keys)
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
