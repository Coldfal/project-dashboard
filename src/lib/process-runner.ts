import { spawn, ChildProcess } from 'child_process'

export type ChunkType = 'stdout' | 'stderr'

export interface SpawnOptions {
  command: string
  args?: string[]
  cwd: string
  /** If provided, write this to stdin then close it (avoids Windows arg-length limits) */
  stdinData?: string
  env?: NodeJS.ProcessEnv
  /** Override shell mode. Defaults to true when no args are given (legacy /api/run), false otherwise. */
  shell?: boolean
}

/**
 * Spawn a child process and stream its output via callbacks.
 * Returns the ChildProcess so callers can kill it if needed.
 */
export function spawnStreaming(
  opts: SpawnOptions,
  onChunk: (type: ChunkType, data: string) => void,
  onExit: (code: number | null) => void,
): ChildProcess {
  const child = spawn(opts.command, opts.args ?? [], {
    cwd: opts.cwd,
    shell: opts.shell ?? (opts.args === undefined || opts.args.length === 0),
    env: { ...process.env, FORCE_COLOR: '1', ...(opts.env ?? {}) },
    stdio: opts.stdinData !== undefined ? ['pipe', 'pipe', 'pipe'] : ['ignore', 'pipe', 'pipe'],
  })

  if (opts.stdinData !== undefined && child.stdin) {
    child.stdin.write(opts.stdinData)
    child.stdin.end()
  }

  child.stdout?.on('data', (chunk: Buffer) => onChunk('stdout', chunk.toString()))
  child.stderr?.on('data', (chunk: Buffer) => onChunk('stderr', chunk.toString()))

  child.on('close', (code) => onExit(code))
  child.on('error', (err) => {
    onChunk('stderr', err.message)
    onExit(-1)
  })

  return child
}

/**
 * Build a Server-Sent Events ReadableStream from a spawned process.
 * Each SSE event is: data: <JSON>\n\n
 */
export function spawnAsSSE(
  opts: SpawnOptions,
  extraStartData?: Record<string, unknown>,
  onChunk?: (type: ChunkType, data: string) => void,
  onFinish?: (code: number | null) => void,
): { stream: ReadableStream; pid: number | undefined } {
  const encoder = new TextEncoder()
  let pid: number | undefined

  const stream = new ReadableStream({
    start(controller) {
      const send = (type: string, data: string, extraPid?: number) => {
        try {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ type, data, pid: extraPid })}\n\n`)
          )
        } catch { /* controller already closed */ }
      }

      const child = spawnStreaming(
        opts,
        (type, data) => {
          send(type, data, child.pid)
          onChunk?.(type, data)
        },
        (code) => {
          send('exit', String(code ?? -1), child.pid)
          onFinish?.(code)
          try { controller.close() } catch { /* already closed */ }
        },
      )

      pid = child.pid
      send('start', JSON.stringify({ pid: child.pid, command: opts.command, cwd: opts.cwd, ...extraStartData }), child.pid)
    },
  })

  return { stream, pid }
}
