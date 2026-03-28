'use client'
import { useState } from 'react'
import { Sun, Moon, Loader2, Bot } from 'lucide-react'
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
      <div>
        <div className="text-xs text-slate-500 mb-1">Projects Root</div>
        <div className="text-xs text-slate-400 font-mono bg-slate-800/60 px-2 py-1.5 rounded truncate">
          {settings.projectsRoot}
        </div>
      </div>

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
