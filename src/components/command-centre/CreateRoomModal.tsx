'use client'
import { useState } from 'react'
import { Modal } from '@/components/ui/Modal'
import { Loader2 } from 'lucide-react'

const THEMES = [
  { id: 'default',    label: 'General',    icon: '🏠' },
  { id: 'dev',        label: 'Dev',        icon: '💻' },
  { id: 'research',   label: 'Research',   icon: '🔬' },
  { id: 'marketing',  label: 'Marketing',  icon: '📣' },
  { id: 'design',     label: 'Design',     icon: '🎨' },
  { id: 'ops',        label: 'Ops',        icon: '⚙️' },
  { id: 'data',       label: 'Data',       icon: '📊' },
  { id: 'writing',    label: 'Writing',    icon: '✍️' },
]

interface Props {
  onClose: () => void
  onCreate: (data: { name: string; description: string; theme: string }) => Promise<void>
}

export function CreateRoomModal({ onClose, onCreate }: Props) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [theme, setTheme] = useState('default')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit() {
    if (!name.trim()) return
    setLoading(true); setError('')
    try {
      await onCreate({ name: name.trim(), description, theme })
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal open title="New Room" onClose={onClose}>
      <div className="space-y-4">
        <div>
          <label className="block text-xs text-slate-400 mb-1">Room name</label>
          <input
            autoFocus
            value={name}
            onChange={e => setName(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleSubmit()}
            placeholder="e.g. Dev, Marketing, Research"
            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-blue-500"
          />
        </div>
        <div>
          <label className="block text-xs text-slate-400 mb-1">Description <span className="text-slate-600">(optional)</span></label>
          <input
            value={description}
            onChange={e => setDescription(e.target.value)}
            placeholder="What does this room focus on?"
            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-blue-500"
          />
        </div>
        <div>
          <label className="block text-xs text-slate-400 mb-2">Theme</label>
          <div className="grid grid-cols-4 gap-2">
            {THEMES.map(t => (
              <button
                key={t.id}
                onClick={() => setTheme(t.id)}
                className={`flex flex-col items-center gap-1 p-2 rounded-lg border text-xs transition-colors ${
                  theme === t.id
                    ? 'border-blue-500 bg-blue-500/10 text-blue-300'
                    : 'border-slate-700 bg-slate-800/50 text-slate-400 hover:border-slate-600'
                }`}
              >
                <span className="text-lg">{t.icon}</span>
                {t.label}
              </button>
            ))}
          </div>
        </div>
        {error && <p className="text-sm text-red-400">{error}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button onClick={onClose} className="px-3 py-1.5 text-sm rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 transition-colors">Cancel</button>
          <button
            onClick={handleSubmit}
            disabled={loading || !name.trim()}
            className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-40 transition-colors"
          >
            {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Create Room
          </button>
        </div>
      </div>
    </Modal>
  )
}
