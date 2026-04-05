'use client'
import { useState, useEffect, useCallback } from 'react'
import {
  Cloud, Loader2, CheckCircle, AlertCircle, RefreshCw,
  Download, Eye, EyeOff, ExternalLink, Trash2, ChevronDown, ChevronUp, Settings, Terminal, Unplug,
} from 'lucide-react'
import { useApp } from '../AppContext'
import { Modal } from '../ui/Modal'

interface AzureStatus {
  connected: boolean
  tenantId?: string
  clientId?: string
  vaultUrl?: string
  connectedAt?: string
}

interface KVSecret {
  name: string
  enabled: boolean
  contentType?: string
  updatedOn?: string
}

export function AzureSection() {
  const { toast } = useApp()
  const [status, setStatus] = useState<AzureStatus>({ connected: false })
  const [loading, setLoading] = useState(true)
  const [configOpen, setConfigOpen] = useState(false)
  const [secretsOpen, setSecretsOpen] = useState(false)
  const [cliOpen, setCliOpen] = useState(false)

  const fetchStatus = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/azure/config')
      setStatus(await res.json())
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { fetchStatus() }, [fetchStatus])

  const disconnect = async () => {
    await fetch('/api/azure/config', { method: 'DELETE' })
    setStatus({ connected: false })
    setSecretsOpen(false)
    toast('Azure disconnected')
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
          <Cloud className="w-3.5 h-3.5" />
          Connect Azure Key Vault
        </button>
        <AzureConfigModal
          open={configOpen}
          onClose={() => setConfigOpen(false)}
          onConnected={() => { setConfigOpen(false); fetchStatus(); toast('Azure Key Vault connected!', 'success') }}
        />
      </>
    )
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <CheckCircle className="w-3.5 h-3.5 text-green-400 flex-shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="text-xs font-medium text-slate-200 truncate">
            {status.vaultUrl?.replace('https://', '').replace('.vault.azure.net', '')}
          </div>
          <div className="text-xs text-slate-500 truncate">{status.vaultUrl}</div>
        </div>
      </div>

      <button
        onClick={() => setSecretsOpen(v => !v)}
        className="flex items-center gap-1.5 text-xs text-blue-400 hover:text-blue-300 transition-colors w-full"
      >
        <Download className="w-3 h-3" />
        Browse & Import Secrets
        {secretsOpen ? <ChevronUp className="w-3 h-3 ml-auto" /> : <ChevronDown className="w-3 h-3 ml-auto" />}
      </button>

      {secretsOpen && <AzureSecretsPanel vaultUrl={status.vaultUrl!} />}

      <button
        onClick={() => setCliOpen(v => !v)}
        className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 transition-colors w-full"
      >
        <Terminal className="w-3 h-3" />
        Claude Code Access
        {cliOpen ? <ChevronUp className="w-3 h-3 ml-auto" /> : <ChevronDown className="w-3 h-3 ml-auto" />}
      </button>

      {cliOpen && <AzureCliPanel />}

      <div className="flex gap-3">
        <button
          onClick={() => setConfigOpen(true)}
          className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-300 transition-colors"
        >
          <Settings className="w-3 h-3" /> Reconfigure
        </button>
        <button
          onClick={disconnect}
          className="flex items-center gap-1 text-xs text-red-500/70 hover:text-red-400 transition-colors"
        >
          <Trash2 className="w-3 h-3" /> Disconnect
        </button>
      </div>

      <AzureConfigModal
        open={configOpen}
        existing={status}
        onClose={() => setConfigOpen(false)}
        onConnected={() => { setConfigOpen(false); fetchStatus(); toast('Azure reconfigured', 'success') }}
      />
    </div>
  )
}

// ─── Azure CLI Panel ──────────────────────────────────────────────────────────

function AzureCliPanel() {
  const { toast } = useApp()
  const [cliStatus, setCliStatus] = useState<{
    installed: boolean
    authenticated: boolean
    account?: { name: string; id: string }
  } | null>(null)
  const [loading, setLoading] = useState(true)
  const [enabling, setEnabling] = useState(false)
  const [disabling, setDisabling] = useState(false)

  const fetchCliStatus = async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/azure/cli-auth')
      setCliStatus(await res.json())
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchCliStatus() }, [])

  const enable = async () => {
    setEnabling(true)
    try {
      const res = await fetch('/api/azure/cli-auth', { method: 'POST' })
      const data = await res.json()
      if (!res.ok) { toast(data.error || 'Failed to authenticate', 'error'); return }
      toast('Azure CLI authenticated — ~/.claude/CLAUDE.md updated')
      await fetchCliStatus()
    } finally {
      setEnabling(false)
    }
  }

  const disable = async () => {
    setDisabling(true)
    try {
      await fetch('/api/azure/cli-auth', { method: 'DELETE' })
      toast('Azure CLI logged out — removed from CLAUDE.md')
      await fetchCliStatus()
    } finally {
      setDisabling(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-xs text-slate-500 bg-slate-800/50 rounded-lg p-2.5">
        <Loader2 className="w-3 h-3 animate-spin" /> Checking Azure CLI…
      </div>
    )
  }

  if (!cliStatus?.installed) {
    return (
      <div className="bg-slate-800/50 rounded-lg p-2.5 border border-slate-700/50 space-y-2">
        <div className="flex items-start gap-2">
          <AlertCircle className="w-3.5 h-3.5 text-amber-400 flex-shrink-0 mt-0.5" />
          <p className="text-xs text-amber-300">Azure CLI not found.</p>
        </div>
        <p className="text-xs text-slate-500">
          Install it with: <code className="text-slate-300 bg-slate-700 px-1 rounded">winget install Microsoft.AzureCLI</code>
          {' '}then reload the dashboard.
        </p>
      </div>
    )
  }

  return (
    <div className="bg-slate-800/50 rounded-lg p-2.5 border border-slate-700/50 space-y-2.5">
      {cliStatus.authenticated ? (
        <>
          <div className="flex items-center gap-2">
            <CheckCircle className="w-3.5 h-3.5 text-green-400 flex-shrink-0" />
            <div className="min-w-0">
              <p className="text-xs text-slate-200 truncate">{cliStatus.account?.name}</p>
              <p className="text-xs text-slate-500 font-mono truncate">{cliStatus.account?.id}</p>
            </div>
          </div>
          <p className="text-xs text-slate-500 leading-relaxed">
            Claude Code knows your Azure access via <code className="text-slate-400">~/.claude/CLAUDE.md</code>. Any Claude Code session can now run <code className="text-slate-400">az</code> commands.
          </p>
          <div className="flex gap-2">
            <button
              onClick={enable}
              disabled={enabling}
              className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-300 transition-colors"
            >
              {enabling ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
              Re-auth
            </button>
            <button
              onClick={disable}
              disabled={disabling}
              className="flex items-center gap-1 text-xs text-slate-600 hover:text-red-400 transition-colors ml-auto"
            >
              {disabling ? <Loader2 className="w-3 h-3 animate-spin" /> : <Unplug className="w-3 h-3" />}
              Revoke
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="text-xs text-slate-400 leading-relaxed">
            Authenticate Azure CLI using your service principal credentials. This lets Claude Code run <code className="text-slate-300">az</code> commands to create, manage, and delete any Azure resource.
          </p>
          <button
            onClick={enable}
            disabled={enabling}
            className="flex items-center gap-1.5 text-xs bg-slate-700 hover:bg-slate-600 text-slate-200 px-2.5 py-1.5 rounded w-full justify-center transition-colors disabled:opacity-50"
          >
            {enabling ? <Loader2 className="w-3 h-3 animate-spin" /> : <Terminal className="w-3 h-3" />}
            {enabling ? 'Authenticating…' : 'Enable Claude Code Access'}
          </button>
        </>
      )}
    </div>
  )
}

// ─── Config Modal ─────────────────────────────────────────────────────────────

function AzureConfigModal({ open, onClose, onConnected, existing }: {
  open: boolean
  onClose: () => void
  onConnected: () => void
  existing?: AzureStatus
}) {
  const { toast } = useApp()
  const [form, setForm] = useState({
    tenantId: existing?.tenantId || '',
    clientId: existing?.clientId || '',
    clientSecret: '',
    vaultUrl: existing?.vaultUrl || '',
  })
  const [showSecret, setShowSecret] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const save = async () => {
    setError('')
    if (!form.tenantId || !form.clientId || !form.clientSecret || !form.vaultUrl) {
      setError('All fields are required')
      return
    }
    let vaultUrl = form.vaultUrl.trim()
    if (!vaultUrl.startsWith('https://')) vaultUrl = `https://${vaultUrl}`
    if (!vaultUrl.includes('.vault.azure.net')) vaultUrl = `${vaultUrl}.vault.azure.net`

    setSaving(true)
    try {
      const res = await fetch('/api/azure/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, vaultUrl }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error || 'Failed to connect'); return }
      onConnected()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Connect Azure Key Vault" size="md">
      <div className="space-y-3">
        <div className="bg-slate-800/60 rounded-lg p-3 space-y-1">
          <p className="text-xs text-slate-400">
            Requires an <strong className="text-slate-300">App Registration</strong> with{' '}
            <code className="bg-slate-700 px-1 rounded">Key Vault Secrets User</code> role on your vault.
          </p>
          <a
            href="https://learn.microsoft.com/en-us/azure/key-vault/general/rbac-guide"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300"
          >
            <ExternalLink className="w-3 h-3" /> Setup guide
          </a>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs text-slate-400 mb-1 block">Tenant ID</label>
            <input
              value={form.tenantId}
              onChange={e => setForm(p => ({ ...p, tenantId: e.target.value }))}
              placeholder="xxxxxxxx-xxxx-xxxx-xxxx"
              className="w-full bg-slate-800 border border-slate-600 rounded px-2.5 py-1.5 text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-blue-500 font-mono"
            />
          </div>
          <div>
            <label className="text-xs text-slate-400 mb-1 block">Client ID</label>
            <input
              value={form.clientId}
              onChange={e => setForm(p => ({ ...p, clientId: e.target.value }))}
              placeholder="App Registration ID"
              className="w-full bg-slate-800 border border-slate-600 rounded px-2.5 py-1.5 text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-blue-500 font-mono"
            />
          </div>
        </div>

        <div>
          <label className="text-xs text-slate-400 mb-1 block">Client Secret</label>
          <div className="relative">
            <input
              type={showSecret ? 'text' : 'password'}
              value={form.clientSecret}
              onChange={e => setForm(p => ({ ...p, clientSecret: e.target.value }))}
              placeholder="Client secret value"
              className="w-full bg-slate-800 border border-slate-600 rounded px-2.5 py-1.5 pr-8 text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-blue-500 font-mono"
            />
            <button
              type="button"
              onClick={() => setShowSecret(v => !v)}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
            >
              {showSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        <div>
          <label className="text-xs text-slate-400 mb-1 block">Key Vault URL</label>
          <input
            value={form.vaultUrl}
            onChange={e => setForm(p => ({ ...p, vaultUrl: e.target.value }))}
            placeholder="https://my-vault.vault.azure.net"
            className="w-full bg-slate-800 border border-slate-600 rounded px-2.5 py-1.5 text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-blue-500 font-mono"
          />
        </div>

        {error && (
          <div className="flex items-start gap-2 bg-red-900/20 border border-red-500/30 rounded-lg p-2.5">
            <AlertCircle className="w-3.5 h-3.5 text-red-400 flex-shrink-0 mt-0.5" />
            <p className="text-xs text-red-300">{error}</p>
          </div>
        )}

        <div className="flex gap-2 justify-end pt-1">
          <button onClick={onClose} className="text-xs text-slate-400 hover:text-slate-200 px-3 py-1.5 rounded hover:bg-slate-800">Cancel</button>
          <button
            onClick={save}
            disabled={saving}
            className="flex items-center gap-1.5 text-xs bg-blue-600 hover:bg-blue-500 text-white px-3 py-1.5 rounded disabled:opacity-50 transition-colors"
          >
            {saving ? <><Loader2 className="w-3 h-3 animate-spin" /> Testing…</> : 'Connect & Save'}
          </button>
        </div>
      </div>
    </Modal>
  )
}

// ─── Secrets Panel ─────────────────────────────────────────────────────────────

function AzureSecretsPanel({ vaultUrl }: { vaultUrl: string }) {
  const { toast } = useApp()
  const [secrets, setSecrets] = useState<KVSecret[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [importing, setImporting] = useState(false)
  const [importResult, setImportResult] = useState<{ imported: string[]; skipped: string[] } | null>(null)

  // Fetch immediately on open — no password needed
  useEffect(() => {
    const load = async () => {
      setLoading(true)
      setError('')
      try {
        const res = await fetch('/api/azure/secrets')
        const data = await res.json()
        if (!res.ok) { setError(data.error); return }
        setSecrets(data.secrets)
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  const refresh = async () => {
    setLoading(true)
    setError('')
    setImportResult(null)
    try {
      const res = await fetch('/api/azure/secrets')
      const data = await res.json()
      if (!res.ok) { setError(data.error); return }
      setSecrets(data.secrets)
    } finally {
      setLoading(false)
    }
  }

  const doImport = async () => {
    setImporting(true)
    setImportResult(null)
    try {
      const names = selected.size > 0 ? Array.from(selected) : secrets.map(s => s.name)
      const res = await fetch('/api/azure/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ secretNames: names }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error); return }
      setImportResult(data)
      toast(`Imported ${data.imported.length} secret${data.imported.length !== 1 ? 's' : ''}`, 'success')
    } finally {
      setImporting(false)
    }
  }

  const toggleAll = () => {
    setSelected(prev => prev.size === secrets.length ? new Set() : new Set(secrets.map(s => s.name)))
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 pl-1 py-1 text-xs text-slate-500">
        <Loader2 className="w-3 h-3 animate-spin" /> Fetching secrets…
      </div>
    )
  }

  if (error) {
    return (
      <div className="pl-1 space-y-1.5">
        <div className="flex items-start gap-1.5 text-xs text-red-400">
          <AlertCircle className="w-3 h-3 mt-0.5 flex-shrink-0" /> {error}
        </div>
        <button onClick={refresh} className="text-xs text-slate-500 hover:text-slate-300 transition-colors">
          Retry
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-2 pl-1">
      <div className="flex items-center justify-between">
        <span className="text-xs text-slate-500">{secrets.length} secret{secrets.length !== 1 ? 's' : ''}</span>
        <div className="flex items-center gap-2">
          <button onClick={refresh} className="text-slate-600 hover:text-slate-400 transition-colors" title="Refresh">
            <RefreshCw className="w-3 h-3" />
          </button>
          <button onClick={toggleAll} className="text-xs text-slate-500 hover:text-slate-300 transition-colors">
            {selected.size === secrets.length ? 'Deselect all' : 'Select all'}
          </button>
        </div>
      </div>

      {importResult && (
        <div className="bg-green-900/20 border border-green-500/30 rounded p-2 text-xs text-green-300">
          ✓ Imported {importResult.imported.length} secret{importResult.imported.length !== 1 ? 's' : ''}
          {importResult.skipped.length > 0 && `, skipped ${importResult.skipped.length}`}
        </div>
      )}

      <div className="space-y-0.5 max-h-48 overflow-y-auto">
        {secrets.length === 0 ? (
          <p className="text-xs text-slate-600 py-1">No secrets found in this vault.</p>
        ) : (
          secrets.map(s => (
            <label key={s.name} className="flex items-center gap-2 py-1 px-1.5 rounded hover:bg-slate-800/60 cursor-pointer">
              <input
                type="checkbox"
                checked={selected.has(s.name)}
                onChange={() => setSelected(prev => {
                  const next = new Set(prev)
                  next.has(s.name) ? next.delete(s.name) : next.add(s.name)
                  return next
                })}
                className="accent-blue-500 flex-shrink-0"
              />
              <div className="flex-1 min-w-0">
                <span className="text-xs text-slate-300 font-mono truncate block">{s.name}</span>
                {s.updatedOn && (
                  <span className="text-xs text-slate-600">{new Date(s.updatedOn).toLocaleDateString()}</span>
                )}
              </div>
              {!s.enabled && <span className="text-xs text-slate-600 flex-shrink-0">disabled</span>}
            </label>
          ))
        )}
      </div>

      <button
        onClick={doImport}
        disabled={secrets.length === 0 || importing}
        className="flex items-center gap-1.5 text-xs bg-blue-600 hover:bg-blue-500 text-white px-3 py-1.5 rounded transition-colors disabled:opacity-50 w-full justify-center"
      >
        {importing ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />}
        {importing ? 'Importing…' : selected.size > 0 ? `Import ${selected.size} selected` : `Import all ${secrets.length}`}
      </button>
    </div>
  )
}
