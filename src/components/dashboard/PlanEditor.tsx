'use client'
import { useState, useEffect, useCallback, useRef } from 'react'
import { Edit3, Save, Plus, ChevronDown, ChevronUp, Loader2 } from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { useApp } from '../AppContext'

interface PlanEditorProps {
  projectSlug: string
}

export function PlanEditor({ projectSlug }: PlanEditorProps) {
  const { toast } = useApp()
  const [content, setContent] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [editContent, setEditContent] = useState('')
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    setLoading(true)
    fetch(`/api/projects/${projectSlug}/plan`)
      .then(r => r.json())
      .then(data => {
        setContent(data.content)
        setEditContent(data.content || '')
      })
      .finally(() => setLoading(false))
  }, [projectSlug])

  const save = useCallback(async (text: string) => {
    setSaving(true)
    try {
      const res = await fetch(`/api/projects/${projectSlug}/plan`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: text }),
      })
      if (res.ok) {
        setContent(text)
        toast('Plan saved')
      } else {
        toast('Failed to save', 'error')
      }
    } finally {
      setSaving(false)
    }
  }, [projectSlug, toast])

  const addLogEntry = async () => {
    const today = new Date().toISOString().split('T')[0]
    const entry = `\n### ${today}\n\n`
    const logHeader = '## Progress Log'
    let updated: string
    if (content && content.includes(logHeader)) {
      updated = content.replace(logHeader, logHeader + entry)
    } else {
      updated = (content || '') + '\n' + logHeader + entry
    }
    setContent(updated)
    setEditContent(updated)
    await save(updated)
  }

  if (loading) {
    return <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-slate-500" /></div>
  }

  if (!content) {
    return (
      <div className="text-center py-8 space-y-3">
        <p className="text-slate-500 text-sm">No PLAN.md found for this project.</p>
        <button
          onClick={async () => {
            const template = `---\ndescription: ""\nstatus: "planning"\ntech: []\n---\n\n# ${projectSlug}\n\nProject description here.\n\n## Phase 1 — Setup\n\n- [ ] Initial setup\n\n## Next Actions\n\n- [ ] First task\n\n## Open Questions\n\n## Key Links\n\n## Progress Log\n\n### ${new Date().toISOString().split('T')[0]}\n\nPlan created.\n`
            await save(template)
            setContent(template)
            setEditContent(template)
          }}
          className="text-sm bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-lg transition-colors"
        >
          Generate PLAN.md
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 justify-between">
        <div className="flex items-center gap-2">
          <button
            onClick={() => { setEditing(v => !v); setEditContent(content) }}
            className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg transition-colors ${
              editing ? 'bg-slate-700 text-slate-300' : 'bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Edit3 className="w-3.5 h-3.5" />
            {editing ? 'Preview' : 'Edit'}
          </button>
          <button
            onClick={addLogEntry}
            className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-slate-200 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" /> Add log entry
          </button>
        </div>
        {editing && (
          <button
            onClick={() => save(editContent)}
            disabled={saving}
            className="flex items-center gap-1.5 text-xs bg-blue-600 hover:bg-blue-500 text-white px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Save
          </button>
        )}
      </div>

      {editing ? (
        <textarea
          value={editContent}
          onChange={e => setEditContent(e.target.value)}
          className="w-full bg-slate-900 border border-slate-700 rounded-lg p-4 text-sm text-slate-200 font-mono leading-relaxed focus:outline-none focus:border-slate-500 resize-none"
          style={{ minHeight: '500px' }}
          spellCheck={false}
        />
      ) : (
        <div className="markdown-body bg-slate-800/30 rounded-lg p-4">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
        </div>
      )}
    </div>
  )
}
