import { NextRequest, NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import { RUN_COMMANDS_DIR, APP_DATA_DIR } from '@/lib/constants'

export interface RunCommand {
  id: string
  label: string
  command: string
  custom?: boolean
}

export async function GET(
  _req: NextRequest,
  { params }: { params: { project: string } }
) {
  try {
    fs.mkdirSync(RUN_COMMANDS_DIR, { recursive: true })
    const filePath = path.join(RUN_COMMANDS_DIR, `${params.project}.json`)
    if (!fs.existsSync(filePath)) {
      return NextResponse.json([])
    }
    return NextResponse.json(JSON.parse(fs.readFileSync(filePath, 'utf-8')))
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: { project: string } }
) {
  try {
    fs.mkdirSync(RUN_COMMANDS_DIR, { recursive: true })
    const commands = await req.json()
    const filePath = path.join(RUN_COMMANDS_DIR, `${params.project}.json`)
    fs.writeFileSync(filePath, JSON.stringify(commands, null, 2))
    return NextResponse.json({ success: true })
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
