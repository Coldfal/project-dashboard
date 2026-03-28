import { NextRequest, NextResponse } from 'next/server'
import path from 'path'
import fs from 'fs'
import { readSettings } from '@/lib/settings'

const IGNORED = new Set(['node_modules', '.git', '.next', 'dist', 'build', '.cache', '__pycache__', '.DS_Store'])

interface FileNode {
  name: string
  path: string
  type: 'file' | 'directory'
  children?: FileNode[]
  size?: number
  ext?: string
}

function buildTree(dirPath: string, maxDepth = 4, depth = 0): FileNode[] {
  if (depth > maxDepth) return []
  try {
    const entries = fs.readdirSync(dirPath, { withFileTypes: true })
    return entries
      .filter(e => !IGNORED.has(e.name) && !e.name.startsWith('.'))
      .sort((a, b) => {
        if (a.isDirectory() && !b.isDirectory()) return -1
        if (!a.isDirectory() && b.isDirectory()) return 1
        return a.name.localeCompare(b.name)
      })
      .map(e => {
        const fullPath = path.join(dirPath, e.name)
        if (e.isDirectory()) {
          return {
            name: e.name,
            path: fullPath,
            type: 'directory' as const,
            children: buildTree(fullPath, maxDepth, depth + 1),
          }
        }
        const stat = fs.statSync(fullPath)
        return {
          name: e.name,
          path: fullPath,
          type: 'file' as const,
          size: stat.size,
          ext: path.extname(e.name).slice(1).toLowerCase(),
        }
      })
  } catch {
    return []
  }
}

export async function GET(
  req: NextRequest,
  { params }: { params: { project: string } }
) {
  try {
    const settings = readSettings()
    const projectPath = path.join(settings.projectsRoot, params.project)
    if (!fs.existsSync(projectPath)) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }

    // File preview
    const { searchParams } = new URL(req.url)
    const filePath = searchParams.get('file')
    if (filePath) {
      // Security: ensure path is inside project dir
      const resolved = path.resolve(filePath)
      if (!resolved.startsWith(path.resolve(projectPath))) {
        return NextResponse.json({ error: 'Access denied' }, { status: 403 })
      }
      if (!fs.existsSync(resolved)) {
        return NextResponse.json({ error: 'File not found' }, { status: 404 })
      }
      const stat = fs.statSync(resolved)
      if (stat.size > 500_000) {
        return NextResponse.json({ error: 'File too large to preview' }, { status: 413 })
      }
      const content = fs.readFileSync(resolved, 'utf-8')
      return NextResponse.json({ content, path: filePath })
    }

    const tree = buildTree(projectPath)
    return NextResponse.json({ tree, projectPath })
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
