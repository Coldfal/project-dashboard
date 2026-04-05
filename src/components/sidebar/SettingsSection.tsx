'use client'
import { useState, useEffect } from 'react'
import { Sun, Moon, Loader2, Bot, Power, Square, Trash2, RefreshCw, FolderOpen, Check, Sparkles, Zap } from 'lucide-react'
import { useApp } from '../AppContext'
import { Modal } from '../ui/Modal'

export function SettingsSection() {
  const { settings, updateSettings, toast } = useApp()
  const [claudeOpen, setClaudeOpen] = useState(false)

  const setTheme = async (theme: 'dark' | 'light') => {
    await updateSettings({ theme })
    document.documentElement.classList.toggle('light', theme === 'light')
    toast(`Switched to ${theme} mode`)
  }

  const setEditor = async (editor: string) => {
    await updateSettings({ editor })
    toast(`Default editor set to ${editor}`)
  }

  if (!settings) return null

  return (
    <div className="space-y-3">
      {/* Theme */}
      <div>
        <div className="text-xs text-slate-500 mb-1.5">Theme</div>
        <div className="flex gap-1.5">
          {(['dark', 'light'] as const).map(t => (
            <button
              key={t}
              onClick={() => setTheme(t)}
              className={`flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded transition-colors ${
                settings.theme === t
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-800 text-slate-400 hover:text-slate-200 hover:bg-slate-700'
              }`}
            >
              {t === 'dark' ? <Moon className="w-3 h-3" /> : <Sun className="w-3 h-3" />}
              {t.charAt(0).toUpperCase() + t.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {/* Editor */}
      <div>
        <div className="text-xs text-slate-500 mb-1.5">Default Editor</div>
        <div className="flex gap-1.5 flex-wrap">
          {['code', 'cursor'].map(e => (
            <button
              key={e}
              onClick={() => setEditor(e)}
              className={`text-xs px-2.5 py-1.5 rounded transition-colors ${
                settings.editor === e
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-800 text-slate-400 hover:text-slate-200 hover:bg-slate-700'
              }`}
            >
              {e === 'code' ? 'VS Code' : 'Cursor'}
            </button>
          ))}
        </div>
      </div>

      {/* Projects root */}
      <ProjectsRootEditor />

      {/* Autostart */}
      <AutostartWidget />

      {/* AI Cost Settings */}
      <AICostSettings />

      {/* Agent Provisioning */}
      <AgentProvisioningToggle />

      {/* Claude Context */}
      <div className="pt-1 border-t border-slate-700/50">
        <button
          onClick={() => setClaudeOpen(true)}
          className="flex items-center gap-1.5 text-xs text-purple-400 hover:text-purple-300 transition-colors"
        >
          <Bot className="w-3.5 h-3.5" />
          Edit Claude Context
        </button>
        <p className="text-xs text-slate-600 mt-1">
          Global instructions Claude reads at session start
        </p>
      </div>

      <ClaudeContextModal open={claudeOpen} onClose={() => setClaudeOpen(false)} />
    </div>
  )
}

function ProjectsRootEditor() {
  const { settings, toast } = useApp()
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  function startEdit() {
    setValue(settings?.projectsRoot ?? '')
    setEditing(true)
  }

  async function save() {
    if (!value.trim() || value === settings?.projectsRoot) { setEditing(false); return }
    setSaving(true)
    try {
      await fetch('/api/settings/projects-root', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: value.trim() }),
      })
      setSaved(true)
      setEditing(false)
      setTimeout(() => setSaved(false), 4000)
      toast('Projects root saved — restart the dev server to apply')
    } catch {
      toast('Failed to save', 'error' as never)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <div className="text-xs text-slate-500 mb-1">Projects Root</div>
      {editing ? (
        <div className="flex gap-1">
          <input
            autoFocus
            value={value}
            onChange={e => setValue(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setEditing(false) }}
            className="flex-1 min-w-0 text-xs font-mono bg-slate-800 border border-slate-600 rounded px-2 py-1 text-slate-200 focus:outline-none focus:border-blue-500"
          />
          <button
            onClick={save}
            disabled={saving}
            className="px-2 py-1 text-xs rounded bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-50 shrink-0"
          >
            {saving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
          </button>
          <button
            onClick={() => setEditing(false)}
            className="px-2 py-1 text-xs rounded bg-slate-700 text-slate-400 hover:bg-slate-600 shrink-0"
          >✕</button>
        </div>
      ) : (
        <div className="flex items-center gap-1.5 group">
          <div className="text-xs text-slate-400 font-mono bg-slate-800/60 px-2 py-1.5 rounded truncate flex-1 min-w-0">
            {settings?.projectsRoot}
          </div>
          <button
            onClick={startEdit}
            title="Change projects root"
            className="p-1 rounded text-slate-600 hover:text-slate-300 hover:bg-slate-700 transition-colors shrink-0"
          >
            <FolderOpen className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {saved && (
        <p className="text-[10px] text-amber-400 mt-1">⚠️ Restart dev server for change to take effect</p>
      )}
    </div>
  )
}

function AutostartWidget() {
  const { toast } = useApp()
  const [status, setStatus] = useState<{ supported: boolean; registered: boolean; running: boolean } | null>(null)
  const [busy, setBusy] = useState(false)

  const refresh = async () => {
    try {
      const res = await fetch('/api/autostart')
      setStatus(await res.json())
    } catch { /* ignore */ }
  }

  useEffect(() => { refresh() }, [])

  const action = async (act: string) => {
    setBusy(true)
    try {
      await fetch('/api/autostart', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: act }),
      })
      if (act === 'setup') {
        toast('Setup launched — follow the PowerShell window')
        setTimeout(refresh, 8000) // give build time
      } else {
        setTimeout(refresh, 1500)
      }
    } finally {
      setBusy(false)
    }
  }

  if (!status || !status.supported) return null

  return (
    <div className="pt-1 border-t border-slate-700/50">
      <div className="flex items-center justify-between mb-1.5">
        <div className="text-xs text-slate-500">Autostart on login</div>
        <button onClick={refresh} className="text-slate-600 hover:text-slate-400 transition-colors">
          <RefreshCw className="w-3 h-3" />
        </button>
      </div>

      {!status.registered ? (
        <button
          onClick={() => action('setup')}
          disabled={busy}
          className="flex items-center gap-1.5 text-xs text-green-400 hover:text-green-300 disabled:opacity-50 transition-colors"
        >
          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Power className="w-3.5 h-3.5" />}
          Enable autostart
        </button>
      ) : (
        <div className="flex items-center gap-2">
          <span className={`flex items-center gap-1 text-xs ${status.running ? 'text-green-400' : 'text-slate-500'}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${status.running ? 'bg-green-400' : 'bg-slate-600'}`} />
            {status.running ? 'Running' : 'Stopped'}
          </span>
          {status.running ? (
            <button
              onClick={() => action('stop')}
              disabled={busy}
              className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-300 disabled:opacity-50 transition-colors"
            >
              {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Square className="w-3 h-3" />}
              Stop
            </button>
          ) : (
            <button
              onClick={() => action('start')}
              disabled={busy}
              className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-300 disabled:opacity-50 transition-colors"
            >
              {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Power className="w-3 h-3" />}
              Start
            </button>
          )}
          <button
            onClick={() => action('remove')}
            disabled={busy}
            className="flex items-center gap-1 text-xs text-slate-600 hover:text-red-400 disabled:opacity-50 transition-colors ml-auto"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      )}
    </div>
  )
}

function AICostSettings() {
  const { settings, updateSettings, toast } = useApp()
  const [costIn, setCostIn] = useState<string>('')
  const [costOut, setCostOut] = useState<string>('')
  const [webhookUrl, setWebhookUrl] = useState<string>('')
  const [saving, setSaving] = useState(false)

  // Initialise from settings once loaded
  if (settings && costIn === '' && costOut === '') {
    setCostIn(String(settings.costPerMTokenIn ?? 3))
    setCostOut(String(settings.costPerMTokenOut ?? 15))
    setWebhookUrl(settings.notificationWebhookUrl ?? '')
  }

  async function save() {
    setSaving(true)
    try {
      await updateSettings({
        costPerMTokenIn: parseFloat(costIn) || 3,
        costPerMTokenOut: parseFloat(costOut) || 15,
        notificationWebhookUrl: webhookUrl.trim() || undefined,
      })
      toast('AI settings saved')
    } catch {
      toast('Failed to save', 'error' as never)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="pt-1 border-t border-slate-700/50 space-y-2">
      <div className="text-xs text-slate-500">AI Cost & Notifications</div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <div className="text-[10px] text-slate-600 mb-1">$/1M input tokens</div>
          <input
            type="number"
            min="0"
            step="0.1"
            value={costIn}
            onChange={e => setCostIn(e.target.value)}
            className="w-full px-2 py-1 text-xs bg-slate-800 border border-slate-700 rounded text-slate-200 font-mono focus:outline-none focus:border-blue-500"
          />
        </div>
        <div>
          <div className="text-[10px] text-slate-600 mb-1">$/1M output tokens</div>
          <input
            type="number"
            min="0"
            step="0.1"
            value={costOut}
            onChange={e => setCostOut(e.target.value)}
            className="w-full px-2 py-1 text-xs bg-slate-800 border border-slate-700 rounded text-slate-200 font-mono focus:outline-none focus:border-blue-500"
          />
        </div>
      </div>
      <div>
        <div className="text-[10px] text-slate-600 mb-1">Notification webhook URL <span className="text-slate-700">(optional)</span></div>
        <input
          type="url"
          value={webhookUrl}
          onChange={e => setWebhookUrl(e.target.value)}
          placeholder="https://hooks.slack.com/…"
          className="w-full px-2 py-1 text-xs bg-slate-800 border border-slate-700 rounded text-slate-200 placeholder-slate-700 focus:outline-none focus:border-blue-500"
        />
      </div>
      <button
        onClick={save}
        disabled={saving}
        className="flex items-center gap-1.5 text-xs bg-slate-700 hover:bg-slate-600 text-slate-300 px-3 py-1.5 rounded disabled:opacity-50 transition-colors"
      >
        {saving && <Loader2 className="w-3 h-3 animate-spin" />} Save
      </button>
    </div>
  )
}

function AgentProvisioningToggle() {
  const { settings, updateSettings, toast } = useApp()
  const [saving, setSaving] = useState(false)
  const enabled = settings?.autoProvisionAgents ?? false

  async function toggle() {
    setSaving(true)
    try {
      await updateSettings({ autoProvisionAgents: !enabled })
      toast(!enabled ? 'Auto-provisioning enabled' : 'Auto-provisioning disabled')
    } catch {
      toast('Failed to save', 'error' as never)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="pt-1 border-t border-slate-700/50">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-violet-400 shrink-0" />
          <span className="text-xs text-slate-400">Agent Auto-Provisioning</span>
        </div>
        <button
          onClick={toggle}
          disabled={saving}
          title={enabled ? 'Master creates agents without asking' : 'Master asks for approval before creating agents'}
          className={`relative flex items-center h-5 w-9 rounded-full border transition-colors disabled:opacity-50 ${
            enabled
              ? 'bg-violet-600 border-violet-500'
              : 'bg-slate-700 border-slate-600'
          }`}
        >
          <span className={`absolute w-3.5 h-3.5 rounded-full bg-white shadow transition-transform ${enabled ? 'translate-x-[18px]' : 'translate-x-[2px]'}`} />
        </button>
      </div>
      <p className="text-[10px] text-slate-600 mt-1 ml-5">
        {enabled
          ? <span className="flex items-center gap-1 text-amber-500/80"><Zap className="w-2.5 h-2.5" /> Master creates agents & rooms autonomously</span>
          : 'Master asks your approval before creating new agents'
        }
      </p>
    </div>
  )
}

function ClaudeContextModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { toast } = useApp()
  const [content, setContent] = useState('')
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [loaded, setLoaded] = useState(false)

  // Load when opened
  const loadContent = async () => {
    if (loaded) return
    setLoading(true)
    try {
      const res = await fetch('/api/context/global')
      const data = await res.json()
      setContent(data.content || '')
      setLoaded(true)
    } finally {
      setLoading(false)
    }
  }

  const save = async () => {
    setSaving(true)
    try {
      await fetch('/api/context/global', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content }),
      })
      toast('Claude context saved')
      onClose()
    } finally {
      setSaving(false)
    }
  }

  // Load on open
  if (open && !loaded && !loading) loadContent()

  return (
    <Modal open={open} onClose={onClose} title="Claude Context (CLAUDE.md)" size="lg">
      <div className="space-y-3">
        <p className="text-xs text-slate-400">
          This file lives at <code className="bg-slate-800 px-1 rounded">.app-data/CLAUDE.md</code> and is read by Claude at the start of every session. Use it to define your global preferences, conventions, and current focus.
        </p>
        {loading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="w-5 h-5 animate-spin text-slate-500" />
          </div>
        ) : (
          <textarea
            value={content}
            onChange={e => setContent(e.target.value)}
            rows={18}
            className="w-full bg-slate-800 border border-slate-600 rounded px-3 py-2 text-xs text-slate-200 font-mono focus:outline-none focus:border-blue-500 resize-none"
            spellCheck={false}
          />
        )}
        <div className="flex gap-2 justify-end">
          <button onClick={onClose} className="text-xs text-slate-400 hover:text-slate-200 px-3 py-1.5 rounded hover:bg-slate-800">Cancel</button>
          <button
            onClick={save}
            disabled={saving || loading}
            className="flex items-center gap-1.5 text-xs bg-purple-600 hover:bg-purple-500 text-white px-3 py-1.5 rounded disabled:opacity-50"
          >
            {saving && <Loader2 className="w-3 h-3 animate-spin" />} Save
          </button>
        </div>
      </div>
    </Modal>
  )
}
