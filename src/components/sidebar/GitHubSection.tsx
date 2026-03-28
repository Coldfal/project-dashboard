'use client'
import { useState, useEffect } from 'react'
import { Github, Loader2, ExternalLink, Settings, AlertCircle } from 'lucide-react'
import { useApp } from '../AppContext'

interface GitHubStatus {
  connected: boolean
  login?: string
  name?: string
  avatar_url?: string
  public_repos?: number
  total_private_repos?: number
}

interface DeviceFlowData {
  device_code: string
  user_code: string
  verification_uri: string
  interval: number
}

export function GitHubSection() {
  const { toast, settings, updateSettings } = useApp()
  const [status, setStatus] = useState<GitHubStatus>({ connected: false })
  const [loading, setLoading] = useState(true)
  const [deviceFlow, setDeviceFlow] = useState<DeviceFlowData | null>(null)
  const [polling, setPolling] = useState(false)
  const [setupMode, setSetupMode] = useState(false)
  const [clientIdInput, setClientIdInput] = useState('')
  const [error, setError] = useState('')

  const fetchStatus = async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/github/status')
      setStatus(await res.json())
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchStatus() }, [])

  const saveClientId = async () => {
    const trimmed = clientIdInput.trim()
    if (!trimmed) { setError('Client ID is required'); return }
    if (!trimmed.startsWith('Ov')) {
      setError('GitHub OAuth App Client IDs start with "Ov"')
      return
    }
    await updateSettings({ githubClientId: trimmed })
    setSetupMode(false)
    setError('')
    toast('GitHub Client ID saved')
  }

  const startAuth = async () => {
    setError('')
    try {
      const res = await fetch('/api/github/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'initiate' }),
      })
      const data = await res.json()
      if (data.error) {
        // If bad_verification_code or similar, show it
        setError(data.error_description || data.error)
        return
      }
      if (data.device_code) {
        setDeviceFlow(data)
        setPolling(true)
        window.open(data.verification_uri, '_blank')
        pollForToken(data.device_code, data.interval || 5)
      }
    } catch {
      toast('Failed to reach GitHub', 'error')
    }
  }

  const pollForToken = async (deviceCode: string, interval: number) => {
    while (true) {
      await new Promise(r => setTimeout(r, interval * 1000))
      try {
        const res = await fetch('/api/github/auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'poll', device_code: deviceCode }),
        })
        const data = await res.json()
        if (data.success) {
          setDeviceFlow(null)
          setPolling(false)
          setStatus({ connected: true, ...data })
          toast('Connected to GitHub!', 'success')
          return
        }
        if (data.error === 'slow_down') {
          interval += 5
          continue
        }
        if (data.error === 'authorization_pending') continue
        // expired / access_denied / other terminal error
        setDeviceFlow(null)
        setPolling(false)
        setError(data.error_description || data.error || 'Authorization failed')
        return
      } catch {
        setDeviceFlow(null)
        setPolling(false)
        toast('Connection error while polling', 'error')
        return
      }
    }
  }

  const disconnect = async () => {
    await fetch('/api/github/auth', { method: 'DELETE' })
    setStatus({ connected: false })
    toast('Disconnected from GitHub')
  }

  const cancelFlow = () => {
    setDeviceFlow(null)
    setPolling(false)
    setError('')
  }

  if (loading) {
    return <div className="flex justify-center py-2"><Loader2 className="w-4 h-4 animate-spin text-slate-500" /></div>
  }

  // Connected state
  if (status.connected) {
    return (
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          {status.avatar_url ? (
            <img src={status.avatar_url} alt={status.login} className="w-7 h-7 rounded-full" />
          ) : (
            <div className="w-7 h-7 rounded-full bg-slate-700 flex items-center justify-center">
              <Github className="w-4 h-4 text-slate-400" />
            </div>
          )}
          <div className="flex-1 min-w-0">
            <div className="text-xs font-medium text-slate-200 truncate">{status.name || status.login}</div>
            <div className="text-xs text-slate-500">@{status.login}</div>
          </div>
        </div>
        <div className="flex gap-3 text-xs text-slate-400">
          <span>{status.public_repos ?? 0} public</span>
          <span>{status.total_private_repos ?? 0} private</span>
        </div>
        <button onClick={disconnect} className="text-xs text-red-400 hover:text-red-300 transition-colors">
          Disconnect
        </button>
      </div>
    )
  }

  // Device flow in progress
  if (deviceFlow) {
    return (
      <div className="space-y-2">
        <p className="text-xs text-slate-400">1. Open the link below and enter this code:</p>
        <div className="font-mono text-base font-bold text-blue-400 tracking-widest bg-slate-800 px-3 py-2 rounded text-center select-all">
          {deviceFlow.user_code}
        </div>
        <a
          href={deviceFlow.verification_uri}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300"
        >
          <ExternalLink className="w-3 h-3" /> github.com/login/device
        </a>
        {polling && (
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-3 h-3 animate-spin" /> Waiting for you to approve…
          </div>
        )}
        {error && <p className="text-xs text-red-400">{error}</p>}
        <button onClick={cancelFlow} className="text-xs text-slate-600 hover:text-slate-400 transition-colors">
          Cancel
        </button>
      </div>
    )
  }

  // Setup mode — enter Client ID
  if (setupMode || !settings?.githubClientId) {
    return (
      <div className="space-y-2.5">
        <div className="text-xs text-slate-400 leading-relaxed">
          Requires a GitHub OAuth App with Device Flow enabled.
        </div>
        <a
          href="https://github.com/settings/developers"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300"
        >
          <ExternalLink className="w-3 h-3" /> Create OAuth App on GitHub
        </a>
        <div className="text-xs text-slate-600 leading-relaxed">
          Set callback URL to <code className="bg-slate-800 px-1 rounded">http://localhost:3000</code> and enable <strong className="text-slate-500">Device Flow</strong>.
        </div>
        <div className="space-y-1.5">
          <input
            value={clientIdInput}
            onChange={e => { setClientIdInput(e.target.value); setError('') }}
            onKeyDown={e => e.key === 'Enter' && saveClientId()}
            placeholder="OAuth App Client ID (Ov23li…)"
            className="w-full bg-slate-800 border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-blue-500 font-mono"
            autoFocus={setupMode}
          />
          {error && (
            <div className="flex items-center gap-1.5 text-xs text-red-400">
              <AlertCircle className="w-3 h-3" /> {error}
            </div>
          )}
          <div className="flex gap-2">
            <button
              onClick={saveClientId}
              className="flex-1 text-xs bg-blue-600 hover:bg-blue-500 text-white px-2.5 py-1.5 rounded transition-colors"
            >
              Save & Connect
            </button>
            {setupMode && settings?.githubClientId && (
              <button
                onClick={() => { setSetupMode(false); setError('') }}
                className="text-xs text-slate-500 hover:text-slate-300 px-2 py-1.5 rounded transition-colors"
              >
                Cancel
              </button>
            )}
          </div>
        </div>
      </div>
    )
  }

  // Has Client ID — show connect button
  return (
    <div className="space-y-2">
      {error && (
        <div className="flex items-start gap-1.5 text-xs text-red-400 bg-red-900/20 rounded p-2">
          <AlertCircle className="w-3 h-3 mt-0.5 flex-shrink-0" /> {error}
        </div>
      )}
      <button
        onClick={startAuth}
        className="flex items-center gap-2 text-xs text-slate-300 hover:text-slate-100 bg-slate-800 hover:bg-slate-700 px-3 py-2 rounded transition-colors w-full"
      >
        <Github className="w-3.5 h-3.5" />
        Connect GitHub
      </button>
      <button
        onClick={() => { setSetupMode(true); setClientIdInput(settings?.githubClientId || '') }}
        className="flex items-center gap-1 text-xs text-slate-600 hover:text-slate-400 transition-colors"
      >
        <Settings className="w-3 h-3" /> Change Client ID
      </button>
    </div>
  )
}
