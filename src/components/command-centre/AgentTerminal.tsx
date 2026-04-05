'use client'
import { useEffect, useRef, useState } from 'react'
import { X, Square, Loader2, CheckCircle, AlertCircle, Clock } from 'lucide-react'
import { useAgentStream } from '@/hooks/useAgentStream'
import type { TaskStatus } from '@/lib/db/types'

interface Props {
  taskId: string | null
  agentName: string
  onDone?: () => void
  onClose: () => void
}

const statusIcon = {
  connecting: <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-400" />,
  running: <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />,
  done: <CheckCircle className="w-3.5 h-3.5 text-green-400" />,
  error: <AlertCircle className="w-3.5 h-3.5 text-red-400" />,
  killed: <Square className="w-3.5 h-3.5 text-slate-400" />,
  idle: <Clock className="w-3.5 h-3.5 text-slate-500" />,
}

const statusLabel: Record<TaskStatus | 'connecting' | 'idle', string> = {
  connecting: 'Connecting…',
  running: 'Running',
  done: 'Done',
  error: 'Error',
  killed: 'Killed',
  idle: 'Idle',
}

export function AgentTerminal({ taskId, agentName, onDone, onClose }: Props) {
  const { lines, status, kill } = useAgentStream(taskId)
  const [costUsd, setCostUsd] = useState<number | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const prevStatus = useRef(status)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [lines])

  // Call onDone once when task transitions to a finished state
  useEffect(() => {
    if (prevStatus.current === 'running' && (status === 'done' || status === 'error' || status === 'killed')) {
      onDone?.()
    }
    prevStatus.current = status
  }, [status, onDone])

  // Fetch cost once task finishes
  useEffect(() => {
    if (!taskId) return
    const terminal = status === 'done' || status === 'error' || status === 'killed'
    if (!terminal) return
    fetch(`/api/command-centre/tasks/${taskId}`)
      .then(r => r.ok ? r.json() : null)
      .then(t => { if (t?.cost_usd > 0) setCostUsd(t.cost_usd) })
      .catch(() => {})
  }, [taskId, status])

  return (
    <div className="flex flex-col h-full bg-slate-950 rounded-lg border border-slate-800 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-slate-800 bg-slate-900 shrink-0">
        <div className="flex items-center gap-2">
          <span className="text-xs font-mono text-slate-400">{agentName}</span>
          <span className="flex items-center gap-1 text-xs text-slate-500">
            {statusIcon[status]}
            {statusLabel[status]}
          </span>
          {costUsd !== null && (
            <span className="text-xs text-slate-600 font-mono" title="Estimated cost">~${costUsd.toFixed(4)}</span>
          )}
        </div>
        <div className="flex items-center gap-1">
          {(status === 'running' || status === 'connecting') && (
            <button
              onClick={kill}
              className="px-2 py-0.5 text-xs rounded bg-red-500/10 text-red-400 hover:bg-red-500/20 border border-red-500/20 transition-colors"
            >
              Kill
            </button>
          )}
          <button onClick={onClose} className="p-1 rounded hover:bg-slate-700 text-slate-500 hover:text-slate-300 transition-colors">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Output */}
      <div className="flex-1 overflow-y-auto p-3 font-mono text-xs leading-relaxed">
        {!taskId && (
          <p className="text-slate-600">No task selected. Dispatch a task to see output here.</p>
        )}
        {lines.length === 0 && taskId && status === 'connecting' && (
          <p className="text-slate-600 animate-pulse">Starting…</p>
        )}
        {lines.length === 0 && taskId && status === 'error' && (
          <p className="text-red-400/70 text-xs">Task failed with no output. Possible causes: project folder missing, claude not found, or spawn error. Check that a valid project is selected.</p>
        )}
        {lines.map((line, i) => (
          <pre key={i} className={`whitespace-pre-wrap break-words ${line.startsWith('Error') || line.startsWith('Failed') ? 'text-red-400' : 'text-slate-300'}`}>{line}</pre>
        ))}
        <div ref={bottomRef} />
      </div>
    </div>
  )
}
