import { NextResponse } from 'next/server'
import { getUsageStats } from '@/lib/db/db'

export async function GET() {
  try {
    const stats = getUsageStats()
    return NextResponse.json(stats)
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
