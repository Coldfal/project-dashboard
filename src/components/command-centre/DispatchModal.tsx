'use client'
import { useState } from 'react'
import { Send, Loader2 } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'

interface Props {
  agentName: string
  agentRole: string
  projectId: string | null
  onDispatch: (prompt: string) => Promise<void>
  onClose: () => void
}

export function DispatchModal({ agentName, agentRole, projectId, onDispatch, onClose }: Props) {
  const [prompt, setPrompt] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit() {
    if (!prompt.trim()) return
    if (!projectId) { setError('Select a project first'); return }
    setLoading(true)
    setError('')
    try {
      await onDispatch(prompt)
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal open title={`Dispatch task → ${agentName}`} onClose={onClose} size="lg">
      <div className="space-y-4">
        <div className="flex items-center gap-2 text-sm text-slate-400">
          <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-xs">{agentRole}</span>
          {projectId ? (
            <span className="text-slate-500">Project: <span className="text-blue-400">{projectId}</span></span>
          ) : (
            <span className="text-amber-400">⚠ No project selected — choose one from the top bar</span>
          )}
        </div>

        <textarea
          autoFocus
          value={prompt}
          onChange={e => setPrompt(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) handleSubmit()
          }}
          placeholder="Describe the task for this agent…"
          rows={6}
          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-blue-500 resize-none font-mono"
        />

        {error && <p className="text-sm text-red-400">{error}</p>}

        <div className="flex items-center justify-between">
          <span className="text-xs text-slate-600">⌘ + Enter to submit</span>
          <div className="flex gap-2">
            <button onClick={onClose} className="px-3 py-1.5 text-sm rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 transition-colors">
              Cancel
            </button>
            <button
              onClick={handleSubmit}
              disabled={loading || !prompt.trim() || !projectId}
              className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              Dispatch
            </button>
          </div>
        </div>
      </div>
    </Modal>
  )
}
