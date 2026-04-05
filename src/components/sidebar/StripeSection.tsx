'use client'
import { useState, useEffect, useCallback } from 'react'
import {
  Loader2, CheckCircle, AlertCircle, Link2, Unlink,
  ChevronDown, ChevronUp, RefreshCw, CreditCard,
} from 'lucide-react'
import { useApp } from '../AppContext'
import { Modal } from '../ui/Modal'
import { cn } from '@/lib/utils'

interface StripeConfig {
  connected: boolean
  accountName?: string
  email?: string
  liveMode?: boolean
}

export function StripeSection() {
  const { toast, projects } = useApp()
  const [status, setStatus] = useState<StripeConfig>({ connected: false })
  const [loading, setLoading] = useState(true)
  const [configOpen, setConfigOpen] = useState(false)
  const [linkOpen, setLinkOpen] = useState(false)

  const fetchStatus = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/stripe/config')
      setStatus(await res.json())
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { fetchStatus() }, [fetchStatus])

  const disconnect = async () => {
    await fetch('/api/stripe/config', { method: 'DELETE' })
    setStatus({ connected: false })
    setLinkOpen(false)
    toast('Stripe disconnected — key removed from ~/.claude/')
  }

  if (loading) {
    return <div className="flex justify-center py-2"><Loader2 className="w-4 h-4 animate-spin text-slate-500" /></div>
  }

  if (!status.connected) {
    return (
      <>
        <button
          onClick={() => setConfigOpen(true)}
          className="flex items-center gap-2 text-xs text-slate-300 hover:text-slate-100 bg-slate-800 hover:bg-slate-700 px-3 py-2 rounded transition-colors w-full"
        >
          <CreditCard className="w-3.5 h-3.5" />
          Connect Stripe
        </button>
        {configOpen && (
          <ConnectModal
            onClose={() => setConfigOpen(false)}
            onConnected={(s) => { setStatus(s); setConfigOpen(false) }}
          />
        )}
      </>
    )
  }

  return (
    <div className="space-y-2">
      {/* Connected status */}
      <div className="flex items-center gap-2">
        <CheckCircle className="w-3.5 h-3.5 text-green-400 flex-shrink-0" />
        <div className="flex-1 min-w-0">
          <p className="text-xs text-slate-200 truncate">{status.accountName}</p>
          <div className="flex items-center gap-1.5">
            <span className={cn(
              'text-xs px-1.5 py-0.5 rounded font-mono',
              status.liveMode
                ? 'bg-green-500/20 text-green-400'
                : 'bg-amber-500/20 text-amber-400',
            )}>
              {status.liveMode ? 'live' : 'test'}
            </span>
            {status.email && <span className="text-xs text-slate-500 truncate">{status.email}</span>}
          </div>
        </div>
        <button onClick={fetchStatus} className="text-slate-600 hover:text-slate-400 transition-colors flex-shrink-0">
          <RefreshCw className="w-3 h-3" />
        </button>
      </div>

      {/* Link a project */}
      <button
        onClick={() => setLinkOpen(v => !v)}
        className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 transition-colors w-full"
      >
        <Link2 className="w-3.5 h-3.5" />
        <span className="flex-1 text-left">Link a project</span>
        {linkOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
      </button>

      {linkOpen && (
        <LinkPanel
          defaultMode={status.liveMode ? 'live' : 'test'}
          dashboardProjects={projects.map(p => ({ slug: p.slug, name: p.name }))}
          onLinked={(slug) => toast(`Linked "${slug}" to Stripe — CLAUDE.md updated`)}
        />
      )}

      {/* Disconnect */}
      <button
        onClick={disconnect}
        className="flex items-center gap-1.5 text-xs text-slate-600 hover:text-red-400 transition-colors"
      >
        <Unlink className="w-3 h-3" />
        Disconnect
      </button>
    </div>
  )
}

function ConnectModal({ onClose, onConnected }: {
  onClose: () => void
  onConnected: (config: StripeConfig) => void
}) {
  const [secretKey, setSecretKey] = useState('')
  const [connecting, setConnecting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const connect = async () => {
    if (!secretKey.trim()) return
    setConnecting(true)
    setError(null)
    try {
      const res = await fetch('/api/stripe/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ secretKey: secretKey.trim() }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error || 'Connection failed'); return }
      onConnected({ connected: true, ...data })
    } finally {
      setConnecting(false)
    }
  }

  return (
    <Modal open onClose={onClose} title="Connect Stripe">
      <div className="space-y-3">
        <p className="text-xs text-slate-400">
          Find your secret key at{' '}
          <span className="text-slate-300">dashboard.stripe.com/apikeys</span>.
          Use a restricted key scoped to what you need, or the full secret key.
          It will be stored encrypted and written to{' '}
          <code className="text-slate-300 bg-slate-800 px-1 rounded">~/.claude/stripe-key</code>
          {' '}for Claude Code MCP access.
        </p>

        <div>
          <label className="text-xs text-slate-400 mb-1 block">Secret key *</label>
          <input
            type="password"
            value={secretKey}
            onChange={e => setSecretKey(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') connect() }}
            placeholder="sk_live_... or sk_test_..."
            autoFocus
            className="w-full bg-slate-800 border border-slate-600 rounded px-3 py-2 text-sm text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-slate-400 font-mono"
          />
          <p className="text-xs text-slate-600 mt-1">
            Live keys start with <code>sk_live_</code>, test keys with <code>sk_test_</code>
          </p>
        </div>

        {error && (
          <div className="flex items-start gap-2 bg-red-500/10 border border-red-500/30 rounded p-2.5">
            <AlertCircle className="w-3.5 h-3.5 text-red-400 flex-shrink-0 mt-0.5" />
            <p className="text-xs text-red-300">{error}</p>
          </div>
        )}

        <div className="flex gap-2 justify-end pt-1">
          <button onClick={onClose} className="text-xs text-slate-400 hover:text-slate-200 px-3 py-1.5 rounded hover:bg-slate-800">
            Cancel
          </button>
          <button
            onClick={connect}
            disabled={connecting || !secretKey.trim()}
            className="flex items-center gap-1.5 text-xs bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 rounded transition-colors disabled:opacity-50"
          >
            {connecting ? <Loader2 className="w-3 h-3 animate-spin" /> : <CreditCard className="w-3 h-3" />}
            {connecting ? 'Connecting…' : 'Connect'}
          </button>
        </div>
      </div>
    </Modal>
  )
}

function LinkPanel({ defaultMode, dashboardProjects, onLinked }: {
  defaultMode: 'live' | 'test'
  dashboardProjects: { slug: string; name: string }[]
  onLinked: (slug: string) => void
}) {
  const [selectedProject, setSelectedProject] = useState('')
  const [mode, setMode] = useState<'live' | 'test'>(defaultMode)
  const [webhookUrl, setWebhookUrl] = useState('')
  const [notes, setNotes] = useState('')
  const [linking, setLinking] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const link = async () => {
    if (!selectedProject) return
    setLinking(true)
    setError(null)
    try {
      const res = await fetch('/api/projects/link-stripe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectSlug: selectedProject,
          mode,
          webhookUrl: webhookUrl.trim() || undefined,
          notes: notes.trim() || undefined,
        }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error || 'Link failed'); return }
      onLinked(selectedProject)
      setSelectedProject('')
      setWebhookUrl('')
      setNotes('')
    } finally {
      setLinking(false)
    }
  }

  return (
    <div className="bg-slate-800/50 rounded-lg p-2.5 space-y-2 border border-slate-700/50">
      <div>
        <label className="text-xs text-slate-500 mb-1 block">Dashboard project</label>
        <select
          value={selectedProject}
          onChange={e => setSelectedProject(e.target.value)}
          className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-slate-500"
        >
          <option value="">Select…</option>
          {dashboardProjects.map(p => (
            <option key={p.slug} value={p.slug}>{p.name}</option>
          ))}
        </select>
      </div>

      <div>
        <label className="text-xs text-slate-500 mb-1 block">Mode</label>
        <div className="flex gap-1">
          {(['live', 'test'] as const).map(m => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={cn(
                'flex-1 text-xs py-1 rounded transition-colors',
                mode === m
                  ? m === 'live' ? 'bg-green-500/20 text-green-400 border border-green-500/30' : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                  : 'bg-slate-700 text-slate-500 hover:text-slate-300',
              )}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="text-xs text-slate-500 mb-1 block">Webhook URL <span className="text-slate-600">(optional)</span></label>
        <input
          value={webhookUrl}
          onChange={e => setWebhookUrl(e.target.value)}
          placeholder="https://yourapp.com/api/stripe/webhook"
          className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-slate-500 font-mono"
        />
      </div>

      <div>
        <label className="text-xs text-slate-500 mb-1 block">Notes <span className="text-slate-600">(optional — e.g. key products, pricing model)</span></label>
        <textarea
          value={notes}
          onChange={e => setNotes(e.target.value)}
          rows={2}
          placeholder="e.g. Subscription SaaS — monthly/yearly plans, trial period 14 days"
          className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-slate-500 resize-none"
        />
      </div>

      {error && <p className="text-xs text-red-400">{error}</p>}

      <button
        onClick={link}
        disabled={!selectedProject || linking}
        className="flex items-center gap-1.5 text-xs bg-slate-700 hover:bg-slate-600 text-slate-200 px-2.5 py-1.5 rounded w-full justify-center transition-colors disabled:opacity-50"
      >
        {linking ? <Loader2 className="w-3 h-3 animate-spin" /> : <Link2 className="w-3 h-3" />}
        {linking ? 'Linking…' : 'Link — write to CLAUDE.md'}
      </button>

      <p className="text-xs text-slate-600 leading-relaxed">
        Writes Stripe context to <code className="text-slate-500">{selectedProject || '{project}'}/CLAUDE.md</code> so Claude Code knows the Stripe mode and webhook for this project.
      </p>
    </div>
  )
}
