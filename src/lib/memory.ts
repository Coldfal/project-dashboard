import fs from 'fs'
import path from 'path'
import { ROOMS_DIR } from './constants'

const MEMORY_MAX_ENTRIES = 50

export function getMemoryPath(roomId: string): string {
  return path.join(ROOMS_DIR, roomId, 'memory.md')
}

export function readMemory(roomId: string): string {
  try {
    const p = getMemoryPath(roomId)
    if (!fs.existsSync(p)) return ''
    return fs.readFileSync(p, 'utf-8')
  } catch {
    return ''
  }
}

/**
 * Parses agent output for a WORKFLOW_MEMORY: marker and appends the extracted
 * content to the room's memory file, rotated to keep the last 50 entries.
 */
export function appendMemory(roomId: string, agentOutput: string): void {
  // Extract text after WORKFLOW_MEMORY: marker (up to blank line or end of output)
  const match = agentOutput.match(/WORKFLOW_MEMORY:\s*([\s\S]*?)(?:\n\n|$)/i)
  if (!match?.[1]?.trim()) return

  const entry = match[1].trim()
  const timestamp = new Date().toISOString().slice(0, 16).replace('T', ' ')
  const newBlock = `## ${timestamp}\n${entry}`

  const memPath = getMemoryPath(roomId)
  fs.mkdirSync(path.dirname(memPath), { recursive: true })

  const existing = fs.existsSync(memPath) ? fs.readFileSync(memPath, 'utf-8') : ''
  const combined = existing ? `${existing}\n\n${newBlock}` : newBlock

  // Rotate — keep last MEMORY_MAX_ENTRIES entries (split on ## headings)
  const entries = combined.split(/\n(?=## )/).filter(Boolean)
  const trimmed = entries.length > MEMORY_MAX_ENTRIES
    ? entries.slice(entries.length - MEMORY_MAX_ENTRIES)
    : entries

  fs.writeFileSync(memPath, trimmed.join('\n\n'), 'utf-8')
}

export function clearMemory(roomId: string): void {
  const p = getMemoryPath(roomId)
  if (fs.existsSync(p)) fs.unlinkSync(p)
}
