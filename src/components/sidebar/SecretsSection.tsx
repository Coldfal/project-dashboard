'use client'
import { useState, useEffect, useCallback } from 'react'
import { Plus, Copy, Eye, EyeOff, Trash2, Loader2 } from 'lucide-react'
import { useApp } from '../AppContext'
import { Modal } from '../ui/Modal'
import { CategoryBadge } from '../ui/Badge'

interface SecretMeta {
  id: string
  name: string
  description: string
  category: string
  createdAt: string
}

const CATEGORIES = ['api-key', 'token', 'password', 'ssh', 'other'] as const

export function SecretsSection() {
  const { toast } = useApp()
  const [secrets, setSecrets] = useState<SecretMeta[]>([])
  const [loading, setLoading] = useState(true)
  const [addOpen, setAddOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState<SecretMeta | null>(null)
  const [revealedValues, setRevealedValues] = useState<Record<string, string>>({})
  const [form, setForm] = useState({ name: '', description: '', value: '', category: 'api-key' as const })
  const [saving, setSaving] = useState(false)

  const fetchSecrets = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/secrets')
      if (res.ok) setSecrets(await res.json())
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { fetchSecrets() }, [fetchSecrets])

  const addSecret = async () => {
    if (!form.name || !form.value) { toast('Name and value required', 'error'); return }
    setSaving(true)
    try {
      const res = await fetch('/api/secrets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      if (res.ok) {
        toast('Secret saved')
        setAddOpen(false)
        setForm({ name: '', description: '', value: '', category: 'api-key' })
        fetchSecrets()
      } else {
        const d = await res.json()
        toast(d.error || 'Failed to save', 'error')
      }
    } finally {
      setSaving(false)
    }
  }

  const copyValue = async (id: string) => {
    const res = await fetch(`/api/secrets/${id}/value`)
    const data = await res.json()
    if (!res.ok) { toast(data.error || 'Failed', 'error'); return }
    await navigator.clipboard.writeText(data.value)
    toast('Copied to clipboard', 'info')
  }

  const revealValue = async (id: string) => {
    if (revealedValues[id]) {
      setRevealedValues(prev => { const n = { ...prev }; delete n[id]; return n })
      return
    }
    const res = await fetch(`/api/secrets/${id}/value`)
    const data = await res.json()
    if (!res.ok) { toast(data.error || 'Failed', 'error'); return }
    setRevealedValues(prev => ({ ...prev, [id]: data.value }))
    setTimeout(() => {
      setRevealedValues(prev => { const n = { ...prev }; delete n[id]; return n })
    }, 15000)
  }

  const deleteSecret = async (id: string) => {
    await fetch(`/api/secrets/${id}`, { method: 'DELETE' })
    toast('Secret deleted')
    setConfirmDelete(null)
    fetchSecrets()
  }

  if (loading) {
    return <div className="flex justify-center py-2"><Loader2 className="w-4 h-4 animate-spin text-slate-500" /></div>
  }

  return (
    <div className="space-y-2">
      {secrets.length === 0 ? (
        <p className="text-xs text-slate-500">No secrets yet.</p>
      ) : (
        <div className="space-y-1.5">
          {secrets.map(s => (
            <div key={s.id} className="bg-slate-800/60 rounded p-2 space-y-1">
              <div className="flex items-start justify-between gap-1">
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-medium text-slate-200 truncate">{s.name}</div>
                  {s.description && <div className="text-xs text-slate-500 truncate">{s.description}</div>}
                </div>
                <CategoryBadge category={s.category} />
              </div>
              {revealedValues[s.id] && (
                <div className="font-mono text-xs text-green-400 bg-slate-900 px-2 py-1 rounded break-all select-all">
                  {revealedValues[s.id]}
                </div>
              )}
              <div className="flex items-center gap-1">
                <button
                  onClick={() => copyValue(s.id)}
                  className="flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200 transition-colors px-1.5 py-0.5 rounded hover:bg-slate-700"
                >
                  <Copy className="w-3 h-3" /> Copy
                </button>
                <button
                  onClick={() => revealValue(s.id)}
                  className="flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200 transition-colors px-1.5 py-0.5 rounded hover:bg-slate-700"
                >
                  {revealedValues[s.id] ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                  {revealedValues[s.id] ? 'Hide' : 'Reveal'}
                </button>
                <button
                  onClick={() => setConfirmDelete(s)}
                  className="ml-auto text-xs text-red-500/60 hover:text-red-400 transition-colors px-1.5 py-0.5 rounded hover:bg-slate-700"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <button
        onClick={() => setAddOpen(true)}
        className="flex items-center gap-1.5 text-xs text-blue-400 hover:text-blue-300 transition-colors"
      >
        <Plus className="w-3.5 h-3.5" /> Add secret
      </button>

      {/* Add secret modal — no master password field */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add Secret">
        <div className="space-y-3">
          <div>
            <label className="text-xs text-slate-400 mb-1 block">Name *</label>
            <input
              value={form.name}
              onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
              placeholder="e.g. OPENAI_API_KEY"
              className="w-full bg-slate-800 border border-slate-600 rounded px-3 py-2 text-sm text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
              autoFocus
            />
          </div>
          <div>
            <label className="text-xs text-slate-400 mb-1 block">Description</label>
            <input
              value={form.description}
              onChange={e => setForm(p => ({ ...p, description: e.target.value }))}
              placeholder="What is this used for?"
              className="w-full bg-slate-800 border border-slate-600 rounded px-3 py-2 text-sm text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="text-xs text-slate-400 mb-1 block">Category</label>
            <select
              value={form.category}
              onChange={e => setForm(p => ({ ...p, category: e.target.value as typeof form.category }))}
              className="w-full bg-slate-800 border border-slate-600 rounded px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-blue-500"
            >
              {CATEGORIES.map(c => (
                <option key={c} value={c}>{c.replace('-', ' ').replace(/\b\w/g, l => l.toUpperCase())}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs text-slate-400 mb-1 block">Value *</label>
            <input
              type="password"
              value={form.value}
              onChange={e => setForm(p => ({ ...p, value: e.target.value }))}
              onKeyDown={e => e.key === 'Enter' && addSecret()}
              placeholder="Secret value"
              className="w-full bg-slate-800 border border-slate-600 rounded px-3 py-2 text-sm text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-blue-500 font-mono"
            />
          </div>
          <div className="flex gap-2 justify-end pt-1">
            <button onClick={() => setAddOpen(false)} className="text-xs text-slate-400 hover:text-slate-200 px-3 py-1.5 rounded hover:bg-slate-800">Cancel</button>
            <button onClick={addSecret} disabled={saving} className="text-xs bg-blue-600 hover:bg-blue-500 text-white px-3 py-1.5 rounded flex items-center gap-1.5 disabled:opacity-50">
              {saving && <Loader2 className="w-3 h-3 animate-spin" />} Save Secret
            </button>
          </div>
        </div>
      </Modal>

      {/* Delete confirmation */}
      <Modal open={!!confirmDelete} onClose={() => setConfirmDelete(null)} title="Delete Secret" size="sm">
        <div className="space-y-3">
          <p className="text-sm text-slate-300">Delete <strong className="text-slate-100">{confirmDelete?.name}</strong>? This cannot be undone.</p>
          <div className="flex gap-2 justify-end">
            <button onClick={() => setConfirmDelete(null)} className="text-xs text-slate-400 hover:text-slate-200 px-3 py-1.5 rounded hover:bg-slate-800">Cancel</button>
            <button onClick={() => confirmDelete && deleteSecret(confirmDelete.id)} className="text-xs bg-red-600 hover:bg-red-500 text-white px-3 py-1.5 rounded">Delete</button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
