import { NextResponse } from 'next/server'
import fs from 'fs'
import { GITHUB_FILE } from '@/lib/constants'

export async function GET() {
  try {
    if (!fs.existsSync(GITHUB_FILE)) {
      return NextResponse.json({ connected: false })
    }
    const data = JSON.parse(fs.readFileSync(GITHUB_FILE, 'utf-8'))
    return NextResponse.json({ connected: true, ...data })
  } catch {
    return NextResponse.json({ connected: false })
  }
}
