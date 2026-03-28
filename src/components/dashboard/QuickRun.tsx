'use client'
import { useState, useEffect, useRef, useCallback } from 'react'
import {
  Play, Square, Plus, Trash2, CheckCircle, XCircle,
  Loader2, Clock, Terminal, ChevronDown, ChevronUp
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useApp } from '../AppContext'
import type { Project } from '@/lib/projects'

export interface RunCommand {
  id: string
  label: string
  command: string
  custom?: boolean
}

interface TerminalLine {
  type: 'stdout' | 'stderr' | 'info' | 'exit'
  data: string
}

interface RunState {
  pid: number | null
  running: boolean
  exitCode: number | null
  lines: TerminalLine[]
  elapsed: number
}

function detectCommands(project: Project): RunCommand[] {
  // We rely on the API for project files; here we just return defaults
  // The full list is fetched per-project from run-commands API
  return []
}

export function QuickRun({ project }: { project: Project }) {
  const { toast } = useApp()
  const [commands, setCommands] = useState<RunCommand[]>([])
  const [runState, setRunState] = useState<RunState>({
    pid: null, running: false, exitCode: null, lines: [], elapsed: 0,
  })
  const [activeCmd, setActiveCmd] = useState<string | null>(null)
  const [addCustomOpen, setAddCustomOpen] = useState(false)
  const [customForm, setCustomForm] = useState({ label: '', command: '' })
  const [terminalOpen, setTerminalOpen] = useState(false)
  const terminalRef = useRef<HTMLDivElement>(null)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  // Load commands for this project
  useEffect(() => {
    const load = async () => {
      // Load custom commands
      const res = await fetch(`/api/run-commands/${project.slug}`)
      const saved: RunCommand[] = res.ok ? await res.json() : []

      // Auto-detect from project type (we ask the API for the file list)
      const filesRes = await fetch(`/api/files/${project.slug}`)
      const filesData = filesRes.ok ? await filesRes.json() : {}
      const tree: Array<{ name: string }> = (filesData.tree || [])
      const fileNames = tree.map((f: { name: string }) => f.name)

      const auto: RunCommand[] = []
      if (fileNames.includes('package.json')) {
        auto.push(
          { id: 'npm-install', label: 'Install', command: 'npm install' },
          { id: 'npm-dev', label: 'Dev', command: 'npm run dev' },
          { id: 'npm-build', label: 'Build', command: 'npm run build' },
          { id: 'npm-test', label: 'Test', command: 'npm test' },
        )
      }
      if (fileNames.includes('requirements.txt')) {
        auto.push(
          { id: 'pip-install', label: 'Install', command: 'pip install -r requirements.txt' },
          { id: 'python-run', label: 'Run', command: 'python main.py' },
        )
      }
      if (fileNames.includes('Makefile')) {
        auto.push({ id: 'make', label: 'Make', command: 'make' })
      }
      if (fileNames.includes('Dockerfile')) {
        auto.push(
          { id: 'docker-build', label: 'Docker Build', command: `docker build -t ${project.slug} .` },
          { id: 'docker-run', label: 'Docker Run', command: `docker run ${project.slug}` },
        )
      }

      // Merge: auto first, then custom (custom overrides auto by label)
      const allCmds = [...auto]
      for (const c of saved) {
        if (!allCmds.find(a => a.id === c.id)) allCmds.push(c)
      }
      setCommands(allCmds)
    }
    load()
  }, [project.slug])

  const saveCommands = async (cmds: RunCommand[]) => {
    await fetch(`/api/run-commands/${project.slug}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cmds.filter(c => c.custom)),
    })
  }

  const runCommand = useCallback(async (cmd: RunCommand) => {
    if (runState.running) return

    setActiveCmd(cmd.id)
    setTerminalOpen(true)
    setRunState({ pid: null, running: true, exitCode: null, lines: [], elapsed: 0 })

    const startTime = Date.now()
    timerRef.current = setInterval(() => {
      setRunState(prev => ({ ...prev, elapsed: Math.floor((Date.now() - startTime) / 1000) }))
    }, 1000)

    abortRef.current = new AbortController()

    try {
      const res = await fetch('/api/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command: cmd.command, projectName: project.slug }),
        signal: abortRef.current.signal,
      })

      if (!res.body) throw new Error('No stream')
      const reader = res.body.getReader()
      const decoder = new TextDecoder()

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        const text = decoder.decode(value)
        const events = text.split('\n\n').filter(Boolean)
        for (const event of events) {
          const dataLine = event.replace(/^data: /, '')
          try {
            const msg = JSON.parse(dataLine)
            if (msg.type === 'start') {
              setRunState(prev => ({ ...prev, pid: msg.pid }))
            } else if (msg.type === 'stdout' || msg.type === 'stderr') {
              setRunState(prev => ({
                ...prev,
                lines: [...prev.lines, { type: msg.type, data: msg.data }],
              }))
            } else if (msg.type === 'exit') {
              const code = parseInt(msg.data)
              setRunState(prev => ({
                ...prev,
                running: false,
                exitCode: code,
                lines: [...prev.lines, {
                  type: 'info',
                  data: `\nProcess exited with code ${code}`,
                }],
              }))
            }
          } catch {}
        }
      }
    } catch (err: unknown) {
      if ((err as Error).name !== 'AbortError') {
        setRunState(prev => ({
          ...prev,
          running: false,
          exitCode: -1,
          lines: [...prev.lines, { type: 'stderr', data: String(err) }],
        }))
      }
    } finally {
      if (timerRef.current) clearInterval(timerRef.current)
    }
  }, [project.slug, runState.running])

  const stopProcess = async () => {
    if (runState.pid) {
      await fetch(`/api/run/${runState.pid}`, { method: 'DELETE' })
    }
    abortRef.current?.abort()
    if (timerRef.current) clearInterval(timerRef.current)
    setRunState(prev => ({ ...prev, running: false }))
  }

  const addCustomCommand = async () => {
    if (!customForm.label || !customForm.command) return
    const cmd: RunCommand = {
      id: `custom-${Date.now()}`,
      label: customForm.label,
      command: customForm.command,
      custom: true,
    }
    const updated = [...commands, cmd]
    setCommands(updated)
    await saveCommands(updated)
    setCustomForm({ label: '', command: '' })
    setAddCustomOpen(false)
    toast(`Command "${cmd.label}" added`)
  }

  const removeCustomCommand = async (id: string) => {
    const updated = commands.filter(c => c.id !== id)
    setCommands(updated)
    await saveCommands(updated)
  }

  // Auto-scroll terminal
  useEffect(() => {
    if (terminalRef.current) {
      terminalRef.current.scrollTop = terminalRef.current.scrollHeight
    }
  }, [runState.lines])

  return (
    <div className="space-y-3">
      {/* Command buttons */}
      <div className="flex flex-wrap gap-2">
        {commands.map(cmd => {
          const isActive = activeCmd === cmd.id && runState.running
          return (
            <div key={cmd.id} className="flex items-center gap-0.5">
              <button
                onClick={() => runCommand(cmd)}
                disabled={runState.running}
                className={cn(
                  'flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-l-lg transition-colors disabled:opacity-40',
                  isActive
                    ? 'bg-amber-600 text-white'
                    : 'bg-slate-700 hover:bg-slate-600 text-slate-200'
                )}
              >
                {isActive ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
                {cmd.label}
              </button>
              {cmd.custom && (
                <button
                  onClick={() => removeCustomCommand(cmd.id)}
                  className="bg-slate-700 hover:bg-red-900 text-slate-500 hover:text-red-400 px-1.5 py-1.5 rounded-r-lg transition-colors text-xs"
                  title="Remove command"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
              {!cmd.custom && <div className="w-0" />}
            </div>
          )
        })}

        <button
          onClick={() => setAddCustomOpen(v => !v)}
          className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-dashed border-slate-600 text-slate-500 hover:text-slate-300 hover:border-slate-400 transition-colors"
        >
          <Plus className="w-3 h-3" /> Add command
        </button>
      </div>

      {/* Add custom command form */}
      {addCustomOpen && (
        <div className="flex gap-2 p-3 bg-slate-800/60 rounded-lg">
          <input
            value={customForm.label}
            onChange={e => setCustomForm(p => ({ ...p, label: e.target.value }))}
            placeholder="Label"
            className="w-24 bg-slate-700 border border-slate-600 rounded px-2 py-1 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
          />
          <input
            value={customForm.command}
            onChange={e => setCustomForm(p => ({ ...p, command: e.target.value }))}
            onKeyDown={e => e.key === 'Enter' && addCustomCommand()}
            placeholder="shell command"
            className="flex-1 bg-slate-700 border border-slate-600 rounded px-2 py-1 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-blue-500 font-mono"
          />
          <button onClick={addCustomCommand} className="text-xs bg-blue-600 hover:bg-blue-500 text-white px-2.5 py-1 rounded transition-colors">Add</button>
        </div>
      )}

      {/* Terminal output */}
      {terminalOpen && (
        <div className="bg-slate-950 rounded-lg border border-slate-700 overflow-hidden">
          {/* Terminal header */}
          <div className="flex items-center justify-between px-3 py-2 border-b border-slate-800 bg-slate-900">
            <div className="flex items-center gap-2">
              <Terminal className="w-3.5 h-3.5 text-slate-500" />
              <span className="text-xs text-slate-400 font-mono">
                {activeCmd && commands.find(c => c.id === activeCmd)?.command}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {runState.running && (
                <div className="flex items-center gap-1.5 text-xs text-slate-500">
                  <Clock className="w-3 h-3" />
                  {runState.elapsed}s
                </div>
              )}
              {runState.running ? (
                <button
                  onClick={stopProcess}
                  className="flex items-center gap-1 text-xs text-red-400 hover:text-red-300 px-2 py-0.5 rounded hover:bg-red-900/20 transition-colors"
                >
                  <Square className="w-3 h-3" /> Stop
                </button>
              ) : runState.exitCode !== null ? (
                runState.exitCode === 0 ? (
                  <CheckCircle className="w-4 h-4 text-green-400" />
                ) : (
                  <div className="flex items-center gap-1 text-xs text-red-400">
                    <XCircle className="w-4 h-4" /> exit {runState.exitCode}
                  </div>
                )
              ) : null}
              <button
                onClick={() => setTerminalOpen(false)}
                className="text-slate-600 hover:text-slate-400 transition-colors text-xs"
              >
                ✕
              </button>
            </div>
          </div>

          {/* Terminal content */}
          <div
            ref={terminalRef}
            className="terminal-output h-48 overflow-y-auto p-3 space-y-px"
          >
            {runState.lines.map((line, i) => (
              <div key={i} className={cn('whitespace-pre-wrap break-words', {
                'text-slate-300': line.type === 'stdout',
                'text-red-400': line.type === 'stderr',
                'text-blue-400': line.type === 'info',
              })}>
                {line.data}
              </div>
            ))}
            {runState.running && (
              <div className="flex items-center gap-1 text-slate-600">
                <span className="animate-pulse">▋</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
