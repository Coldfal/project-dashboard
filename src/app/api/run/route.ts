import { NextRequest } from 'next/server'
import path from 'path'
import { readSettings } from '@/lib/settings'
import { spawnAsSSE } from '@/lib/process-runner'

export async function POST(req: NextRequest) {
  const { command, projectName, cwd } = await req.json()
  const settings = readSettings()
  const workDir = cwd || (projectName ? path.join(settings.projectsRoot, projectName) : settings.projectsRoot)

  const { stream } = spawnAsSSE({ command, cwd: workDir })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  })
}
