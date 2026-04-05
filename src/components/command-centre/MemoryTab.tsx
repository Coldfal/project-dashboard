'use client'
import { useEffect, useState, useCallback } from 'react'
import { Brain, Trash2, Loader2 } from 'lucide-react'

interface Props {
  roomId: string
  hasRunningAgent: boolean
}

export function MemoryTab({ roomId, hasRunningAgent }: Props) {
  const [content, setContent] = useState<string | null>(null)
  const [clearing, setClearing] = useState(false)

  const fetchMemory = useCallback(() => {
    fetch(`/api/command-centre/rooms/${roomId}/memory`)
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (d !== null) setContent(d.content ?? '') })
      .catch(() => {})
  }, [roomId])

  // Initial fetch + polling while agent is running
  useEffect(() => {
    fetchMemory()
    if (!hasRunningAgent) return
    const id = setInterval(fetchMemory, 10_000)
    return () => clearInterval(id)
  }, [fetchMemory, hasRunningAgent])

  async function clearMemory() {
    setClearing(true)
    try {
      await fetch(`/api/command-centre/rooms/${roomId}/memory`, { method: 'DELETE' })
      setContent('')
    } finally {
      setClearing(false)
    }
  }

  const isEmpty = !content?.trim()

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-xs text-slate-400">
          <Brain className="w-3.5 h-3.5 text-violet-400" />
          Workflow Memory
        </span>
        {!isEmpty && (
          <button
            onClick={clearMemory}
            disabled={clearing}
            className="flex items-center gap-1 text-xs text-slate-600 hover:text-red-400 transition-colors"
            title="Clear memory"
          >
            {clearing ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
            Clear
          </button>
        )}
      </div>

      {content === null ? (
        <p className="text-xs text-slate-600 italic">Loading…</p>
      ) : isEmpty ? (
        <div className="text-xs text-slate-600 bg-slate-800/30 rounded px-2.5 py-2 border border-slate-800/50">
          No memory yet. Agents write persistent memory with:<br />
          <code className="text-slate-500">WORKFLOW_MEMORY: your notes here</code>
        </div>
      ) : (
        <pre className="text-xs text-slate-400 bg-slate-800/30 rounded px-2.5 py-2 border border-slate-800/50 font-mono leading-relaxed whitespace-pre-wrap break-words max-h-48 overflow-y-auto">
          {content}
        </pre>
      )}
    </div>
  )
}
