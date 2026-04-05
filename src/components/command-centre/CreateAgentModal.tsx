'use client'
import { useState } from 'react'
import { Modal } from '@/components/ui/Modal'
import { Loader2 } from 'lucide-react'

interface Props {
  roomName: string
  onClose: () => void
  onCreate: (data: { name: string; role: string; system_prompt: string }) => Promise<void>
}

export function CreateAgentModal({ roomName, onClose, onCreate }: Props) {
  const [name, setName] = useState('')
  const [role, setRole] = useState('')
  const [systemPrompt, setSystemPrompt] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit() {
    if (!name.trim() || !role.trim()) return
    setLoading(true); setError('')
    try {
      await onCreate({ name: name.trim(), role: role.trim(), system_prompt: systemPrompt })
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal open title={`New Agent — ${roomName}`} onClose={onClose} size="lg">
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Agent name</label>
            <input
              autoFocus
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="e.g. Alex, Dev Lead"
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Role / title</label>
            <input
              value={role}
              onChange={e => setRole(e.target.value)}
              placeholder="e.g. Senior Developer"
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs text-slate-400 mb-1">
            System prompt <span className="text-slate-600">(optional — shapes how the agent behaves)</span>
          </label>
          <textarea
            value={systemPrompt}
            onChange={e => setSystemPrompt(e.target.value)}
            placeholder="e.g. You are an expert TypeScript developer. Focus on clean, well-typed code. Always suggest tests."
            rows={5}
            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-blue-500 resize-none font-mono"
          />
        </div>
        {error && <p className="text-sm text-red-400">{error}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button onClick={onClose} className="px-3 py-1.5 text-sm rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 transition-colors">Cancel</button>
          <button
            onClick={handleSubmit}
            disabled={loading || !name.trim() || !role.trim()}
            className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-40 transition-colors"
          >
            {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Create Agent
          </button>
        </div>
      </div>
    </Modal>
  )
}
