import { NextRequest } from 'next/server'
import { spawn } from 'child_process'
import path from 'path'
import { readSettings } from '@/lib/settings'

// Track running processes
const processes = new Map<number, ReturnType<typeof spawn>>()

export async function POST(req: NextRequest) {
  const { command, projectName, cwd } = await req.json()
  const settings = readSettings()
  const workDir = cwd || (projectName ? path.join(settings.projectsRoot, projectName) : settings.projectsRoot)

  const encoder = new TextEncoder()

  const stream = new ReadableStream({
    start(controller) {
      const child = spawn(command, {
        cwd: workDir,
        shell: true,
        env: { ...process.env, FORCE_COLOR: '1' },
      })

      processes.set(child.pid!, child)

      const send = (type: string, data: string) => {
        const line = JSON.stringify({ type, data, pid: child.pid }) + '\n'
        try {
          controller.enqueue(encoder.encode(`data: ${line}\n\n`))
        } catch {}
      }

      send('start', JSON.stringify({ pid: child.pid, command, cwd: workDir }))

      child.stdout.on('data', (chunk: Buffer) => {
        send('stdout', chunk.toString())
      })
      child.stderr.on('data', (chunk: Buffer) => {
        send('stderr', chunk.toString())
      })
      child.on('close', (code: number | null) => {
        processes.delete(child.pid!)
        send('exit', String(code ?? -1))
        controller.close()
      })
      child.on('error', (err: Error) => {
        processes.delete(child.pid!)
        send('error', err.message)
        controller.close()
      })
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  })
}
