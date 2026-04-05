'use client'
import { useState, useEffect, useCallback } from 'react'
import {
  Triangle, Loader2, CheckCircle, AlertCircle,
  RefreshCw, Link2, Unlink, ChevronDown, ChevronUp, ExternalLink,
} from 'lucide-react'
import { useApp } from '../AppContext'
import { Modal } from '../ui/Modal'

interface VercelConfig {
  connected: boolean
  accountName?: string
  accountSlug?: string
  teamSlug?: string
}

interface VercelProject {
  id: string
  name: string
  framework?: string
  url?: string
}

export function VercelSection() {
  const { toast, projects } = useApp()
  const [status, setStatus] = useState<VercelConfig>({ connected: false })
  const [loading, setLoading] = useState(true)
  const [configOpen, setConfigOpen] = useState(false)
  const [linkOpen, setLinkOpen] = useState(false)

  const fetchStatus = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/vercel/config')
      setStatus(await res.json())
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { fetchStatus() }, [fetchStatus])

  const disconnect = async () => {
    await fetch('/api/vercel/config', { method: 'DELETE' })
    setStatus({ connected: false })
    setLinkOpen(false)
    toast('Vercel disconnected — token removed from ~/.claude/')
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
          <Triangle className="w-3.5 h-3.5" />
          Connect Vercel
        </button>
        {configOpen && (
          <ConnectModal onClose={() => setConfigOpen(false)} onConnected={(s) => { setStatus(s); setConfigOpen(false) }} />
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
          {status.teamSlug && (
            <p className="text-xs text-slate-500 truncate">Team: {status.teamSlug}</p>
          )}
        </div>
        <button
          onClick={fetchStatus}
          className="text-slate-600 hover:text-slate-400 transition-colors flex-shrink-0"
        >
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
          dashboardProjects={projects.map(p => ({ slug: p.slug, name: p.name }))}
          onLinked={(projectSlug, vercelName) => {
            toast(`Linked "${projectSlug}" → Vercel "${vercelName}". CLAUDE.md updated.`)
          }}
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
  onConnected: (config: VercelConfig) => void
}) {
  const [token, setToken] = useState('')
  const [teamSlug, setTeamSlug] = useState('')
  const [connecting, setConnecting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const connect = async () => {
    if (!token.trim()) return
    setConnecting(true)
    setError(null)
    try {
      const res = await fetch('/api/vercel/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: token.trim(), teamSlug: teamSlug.trim() || undefined }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error || 'Connection failed'); return }
      onConnected({ connected: true, ...data })
    } finally {
      setConnecting(false)
    }
  }

  return (
    <Modal open onClose={onClose} title="Connect Vercel">
      <div className="space-y-3">
        <p className="text-xs text-slate-400">
          Create a token at{' '}
          <span className="text-slate-300">vercel.com/account/tokens</span>
          {' '}with full account scope. It will be stored encrypted and also written to{' '}
          <code className="text-slate-300 bg-slate-800 px-1 rounded">~/.claude/vercel-token</code>
          {' '}so Claude Code can use it automatically.
        </p>

        <div>
          <label className="text-xs text-slate-400 mb-1 block">API Token *</label>
          <input
            type="password"
            value={token}
            onChange={e => setToken(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') connect() }}
            placeholder="vercel_..."
            autoFocus
            className="w-full bg-slate-800 border border-slate-600 rounded px-3 py-2 text-sm text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-slate-400 font-mono"
          />
        </div>

        <div>
          <label className="text-xs text-slate-400 mb-1 block">Team slug <span className="text-slate-600">(optional — leave blank for personal account)</span></label>
          <input
            type="text"
            value={teamSlug}
            onChange={e => setTeamSlug(e.target.value)}
            placeholder="my-team"
            className="w-full bg-slate-800 border border-slate-600 rounded px-3 py-2 text-sm text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-slate-400 font-mono"
          />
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
            disabled={connecting || !token.trim()}
            className="flex items-center gap-1.5 text-xs bg-slate-100 hover:bg-white text-slate-900 px-3 py-1.5 rounded transition-colors disabled:opacity-50"
          >
            {connecting ? <Loader2 className="w-3 h-3 animate-spin" /> : <Triangle className="w-3 h-3" />}
            {connecting ? 'Connecting…' : 'Connect'}
          </button>
        </div>
      </div>
    </Modal>
  )
}

function LinkPanel({ dashboardProjects, onLinked }: {
  dashboardProjects: { slug: string; name: string }[]
  onLinked: (slug: string, vercelName: string) => void
}) {
  const [vercelProjects, setVercelProjects] = useState<VercelProject[]>([])
  const [loadingProjects, setLoadingProjects] = useState(true)
  const [selectedDashboard, setSelectedDashboard] = useState('')
  const [selectedVercel, setSelectedVercel] = useState('')
  const [linking, setLinking] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/vercel/projects')
      .then(r => r.json())
      .then(d => { if (d.projects) setVercelProjects(d.projects) })
      .catch(() => setError('Failed to load Vercel projects'))
      .finally(() => setLoadingProjects(false))
  }, [])

  const link = async () => {
    if (!selectedDashboard || !selectedVercel) return
    const vp = vercelProjects.find(p => p.id === selectedVercel)
    if (!vp) return
    setLinking(true)
    setError(null)
    try {
      const res = await fetch('/api/projects/link-vercel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectSlug: selectedDashboard,
          vercelProjectId: vp.id,
          vercelProjectName: vp.name,
          url: vp.url,
        }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error || 'Link failed'); return }
      onLinked(selectedDashboard, vp.name)
      setSelectedDashboard('')
      setSelectedVercel('')
    } finally {
      setLinking(false)
    }
  }

  const selectedVP = vercelProjects.find(p => p.id === selectedVercel)

  return (
    <div className="bg-slate-800/50 rounded-lg p-2.5 space-y-2 border border-slate-700/50">
      {loadingProjects ? (
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <Loader2 className="w-3 h-3 animate-spin" /> Loading Vercel projects…
        </div>
      ) : (
        <>
          <div>
            <label className="text-xs text-slate-500 mb-1 block">Dashboard project</label>
            <select
              value={selectedDashboard}
              onChange={e => setSelectedDashboard(e.target.value)}
              className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-slate-500"
            >
              <option value="">Select…</option>
              {dashboardProjects.map(p => (
                <option key={p.slug} value={p.slug}>{p.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs text-slate-500 mb-1 block">Vercel project</label>
            <select
              value={selectedVercel}
              onChange={e => setSelectedVercel(e.target.value)}
              className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-slate-500"
            >
              <option value="">Select…</option>
              {vercelProjects.map(p => (
                <option key={p.id} value={p.id}>
                  {p.name}{p.framework ? ` (${p.framework})` : ''}
                </option>
              ))}
            </select>
            {selectedVP?.url && (
              <a
                href={selectedVP.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-300 mt-1 transition-colors"
              >
                <ExternalLink className="w-3 h-3" /> {selectedVP.url}
              </a>
            )}
          </div>

          {error && <p className="text-xs text-red-400">{error}</p>}

          <button
            onClick={link}
            disabled={!selectedDashboard || !selectedVercel || linking}
            className="flex items-center gap-1.5 text-xs bg-slate-700 hover:bg-slate-600 text-slate-200 px-2.5 py-1.5 rounded w-full justify-center transition-colors disabled:opacity-50"
          >
            {linking ? <Loader2 className="w-3 h-3 animate-spin" /> : <Link2 className="w-3 h-3" />}
            {linking ? 'Linking…' : 'Link — write to CLAUDE.md'}
          </button>

          <p className="text-xs text-slate-600 leading-relaxed">
            Writes Vercel project details to <code className="text-slate-500">{selectedDashboard || '{project}'}/CLAUDE.md</code> so Claude Code knows which Vercel project it's working with.
          </p>
        </>
      )}
    </div>
  )
}
