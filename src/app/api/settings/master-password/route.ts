import { NextResponse } from 'next/server'

// Master password is no longer used — encryption is handled by auto-generated appKey
export async function POST() {
  return NextResponse.json({ success: true })
}
