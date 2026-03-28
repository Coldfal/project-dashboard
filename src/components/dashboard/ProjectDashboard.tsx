'use client'
import { useState, useEffect, useCallback, useRef } from 'react'
import {
  ArrowLeft, Edit3, Check, X, FolderOpen, Terminal,
  Upload, ExternalLink, Loader2, RefreshCw,
  LayoutDashboard, FileText, Folder, ScrollText,
  AlertTriangle, HelpCircle, Bot, Key, Plus, Trash2,
  GitBranch, Circle, ArrowUp, ArrowDown, FileCode,
  Download, Save, Globe, MessageSquare
} from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { cn } from '@/lib/utils'
import { formatDate } from '@/lib/utils'
import { projectColor, projectInitials } from '@/lib/utils'
import { useApp } from '../AppContext'
import { StatusBadge, TechPill } from '../ui/Badge'
import { ProgressBar } from '../ui/ProgressBar'
import { QuickRun } from './QuickRun'
import { PlanEditor } from './PlanEditor'
import { FileTree } from './FileTree'
import { Modal } from '../ui/Modal'
import { PROVIDER_LIST } from '@/lib/constants'
import type { Project, ProjectPhaseItem } from '@/lib/projects'

type Tab = 'overview' | 'context' | 'plan' | 'env' | 'files' | 'logs'

export function ProjectDashboard() {
  const { selectedProject, selectProject, settings, toast, refreshProjects } = useApp()
  const [project, setProject] = useState<Project | null>(selectedProject)
  const [activeTab, setActiveTab] = useState<Tab>('overview')
  const [editingName, setEditingName] = useState(false)
  const [editingDesc, setEditingDesc] = useState(false)
  const [nameValue, setNameValue] = useState('')
  const [descValue, setDescValue] = useState('')
  const [uploading, setUploading] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (selectedProject) {
      setProject(selectedProject)
      setActiveTab('overview')
    }
  }, [selectedProject])

  const refreshProject = useCallback(async () => {
    if (!selectedProject) return
    const res = await fetch(`/api/projects/${selectedProject.slug}`)
    if (res.ok) setProject(await res.json())
  }, [selectedProject])

  const togglePhaseItem = useCallback(async (phaseIdx: number, itemIdx: number) => {
    if (!project) return
    const planRes = await fetch(`/api/projects/${project.slug}/plan`)
    const { content } = await planRes.json()
    if (!content) return
    const lines = content.split('\n')
    let phaseCount = -1
    let itemCount = -1
    const updated = lines.map((line: string) => {
      const isPhaseHeader = line.match(/^###\s+/)
      if (isPhaseHeader) { phaseCount++; itemCount = -1; return line }
      const checkMatch = line.match(/^([-*]\s+)\[([ xX])\](\s+.+)$/)
      if (checkMatch && phaseCount === phaseIdx) {
        itemCount++
        if (itemCount === itemIdx) {
          const checked = checkMatch[2].toLowerCase() === 'x'
          return `${checkMatch[1]}[${checked ? ' ' : 'x'}]${checkMatch[3]}`
        }
      }
      return line
    })
    await fetch(`/api/projects/${project.slug}/plan`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: updated.join('\n') }),
    })
    await refreshProject()
  }, [project, refreshProject])

  const uploadThumbnail = async (file: File) => {
    if (!project) return
    setUploading(true)
    try {
      const fd = new FormData()
      fd.append('file', file)
      const res = await fetch(`/api/thumbnail/${project.slug}`, { method: 'POST', body: fd })
      if (res.ok) { toast('Thumbnail updated'); await refreshProject(); await refreshProjects() }
      else toast('Failed to upload thumbnail', 'error')
    } finally { setUploading(false) }
  }

  const openInEditor = async () => {
    if (!project || !settings) return
    await fetch('/api/open-editor', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: project.path, editor: settings.editor }) })
    toast(`Opening in ${settings.editor}`)
  }

  const openTerminal = async () => {
    if (!project) return
    await fetch('/api/open-terminal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: project.path }) })
    toast('Opening terminal')
  }

  const openInFinder = async () => {
    if (!project) return
    await fetch('/api/open-folder', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: project.path }) })
  }

  const changeStatus = async (newStatus: string) => {
    if (!project) return
    const planRes = await fetch(`/api/projects/${project.slug}/plan`)
    const { content } = await planRes.json()
    if (!content) return
    const updated = content.replace(/^status:\s*"[^"]*"/m, `status: "${newStatus}"`)
    await fetch(`/api/projects/${project.slug}/plan`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: updated }),
    })
    await refreshProject()
    await refreshProjects()
    toast(`Status changed to ${newStatus}`)
  }

  if (!project) return null

  const color = projectColor(project.name)
  const initials = projectInitials(project.name)
  const overallProgress = project.progressTotal > 0
    ? Math.round((project.progressDone / project.progressTotal) * 100) : 0

  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-3.5 h-3.5" /> },
    { id: 'context', label: 'Context', icon: <Bot className="w-3.5 h-3.5" /> },
    { id: 'plan', label: 'Plan', icon: <FileText className="w-3.5 h-3.5" /> },
    { id: 'env', label: 'Env', icon: <Key className="w-3.5 h-3.5" /> },
    { id: 'files', label: 'Files', icon: <Folder className="w-3.5 h-3.5" /> },
    { id: 'logs', label: 'Logs', icon: <ScrollText className="w-3.5 h-3.5" /> },
  ]

  return (
    <div className="flex flex-col h-full">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 px-6 py-3 border-b border-slate-700/50">
        <button onClick={() => selectProject(null)} className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-300 transition-colors">
          <ArrowLeft className="w-3.5 h-3.5" /> Projects
        </button>
        <span className="text-slate-600">/</span>
        <span className="text-xs text-slate-300">{project.name}</span>
        <button onClick={refreshProject} className="ml-auto text-slate-600 hover:text-slate-400 transition-colors p-1 rounded hover:bg-slate-800" title="Refresh">
          <RefreshCw className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Project header */}
      <div className="px-6 py-4 border-b border-slate-700/50">
        <div className="flex items-start gap-4">
          <div className="relative group flex-shrink-0 cursor-pointer" onClick={() => fileInputRef.current?.click()}>
            <div className="w-14 h-14 rounded-xl overflow-hidden">
              {project.thumbnail ? (
                <img src={project.thumbnail} alt={project.name} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-lg font-bold text-white/80" style={{ background: `linear-gradient(135deg, ${color}33, ${color}66)` }}>
                  {initials}
                </div>
              )}
            </div>
            <div className="absolute inset-0 bg-black/50 rounded-xl flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
              {uploading ? <Loader2 className="w-4 h-4 text-white animate-spin" /> : <Upload className="w-4 h-4 text-white" />}
            </div>
            <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={e => e.target.files?.[0] && uploadThumbnail(e.target.files[0])} />
          </div>

          <div className="flex-1 min-w-0 space-y-1">
            <div className="flex items-center gap-2">
              {editingName ? (
                <div className="flex items-center gap-1">
                  <input value={nameValue} onChange={e => setNameValue(e.target.value)} className="bg-slate-800 border border-slate-600 rounded px-2 py-0.5 text-lg font-semibold text-slate-100 focus:outline-none focus:border-blue-500 w-48" autoFocus />
                  <button onClick={() => setEditingName(false)} className="text-slate-500 hover:text-green-400 p-1"><Check className="w-4 h-4" /></button>
                  <button onClick={() => setEditingName(false)} className="text-slate-500 hover:text-red-400 p-1"><X className="w-4 h-4" /></button>
                </div>
              ) : (
                <h1 className="text-lg font-semibold text-slate-100 cursor-text hover:underline decoration-dashed" onClick={() => { setNameValue(project.name); setEditingName(true) }}>
                  {project.name}
                </h1>
              )}
              <div className="relative group">
                <button><StatusBadge status={project.status} /></button>
                <div className="absolute left-0 top-full mt-1 bg-slate-800 border border-slate-700 rounded-lg shadow-xl z-10 hidden group-hover:block">
                  {['planning', 'in-progress', 'launched', 'paused'].map(s => (
                    <button key={s} onClick={() => changeStatus(s)} className="block w-full text-left text-xs px-3 py-1.5 text-slate-300 hover:bg-slate-700 first:rounded-t-lg last:rounded-b-lg">
                      {s.replace('-', ' ').replace(/\b\w/g, l => l.toUpperCase())}
                    </button>
                  ))}
                </div>
              </div>
              {project.hasContext && (
                <span title="Has CONTEXT.md" className="flex items-center gap-0.5 text-xs text-purple-400/70">
                  <Bot className="w-3 h-3" />
                </span>
              )}
            </div>

            {editingDesc ? (
              <div className="flex items-center gap-1">
                <input value={descValue} onChange={e => setDescValue(e.target.value)} className="bg-slate-800 border border-slate-600 rounded px-2 py-0.5 text-sm text-slate-300 focus:outline-none focus:border-blue-500 flex-1" autoFocus />
                <button onClick={() => setEditingDesc(false)} className="text-slate-500 hover:text-green-400 p-1"><Check className="w-4 h-4" /></button>
                <button onClick={() => setEditingDesc(false)} className="text-slate-500 hover:text-red-400 p-1"><X className="w-4 h-4" /></button>
              </div>
            ) : (
              <p className="text-sm text-slate-400 cursor-text hover:text-slate-300" onClick={() => { setDescValue(project.description); setEditingDesc(true) }}>
                {project.description || <span className="italic text-slate-600">Add description…</span>}
              </p>
            )}
            <div className="text-xs text-slate-600">Updated {formatDate(project.lastUpdated)}</div>
          </div>

          <div className="flex gap-2 flex-shrink-0 flex-wrap justify-end">
            <button onClick={openInEditor} className="flex items-center gap-1.5 text-xs bg-slate-800 hover:bg-slate-700 text-slate-300 px-3 py-1.5 rounded-lg transition-colors border border-slate-700">
              <Edit3 className="w-3.5 h-3.5" /> {settings?.editor === 'cursor' ? 'Cursor' : 'VS Code'}
            </button>
            <button onClick={openTerminal} className="flex items-center gap-1.5 text-xs bg-slate-800 hover:bg-slate-700 text-slate-300 px-3 py-1.5 rounded-lg transition-colors border border-slate-700">
              <Terminal className="w-3.5 h-3.5" /> Terminal
            </button>
            <button onClick={openInFinder} className="flex items-center gap-1.5 text-xs bg-slate-800 hover:bg-slate-700 text-slate-300 px-3 py-1.5 rounded-lg transition-colors border border-slate-700">
              <FolderOpen className="w-3.5 h-3.5" /> Explorer
            </button>
          </div>
        </div>

        {project.progressTotal > 0 && (
          <div className="mt-3 space-y-1">
            <div className="flex justify-between text-xs text-slate-500">
              <span>Overall progress</span>
              <span>{project.progressDone}/{project.progressTotal} tasks</span>
            </div>
            <ProgressBar value={overallProgress} />
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-700/50 px-6 overflow-x-auto">
        {tabs.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              'flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium border-b-2 transition-colors -mb-px whitespace-nowrap',
              activeTab === tab.id ? 'border-blue-500 text-blue-400' : 'border-transparent text-slate-500 hover:text-slate-300'
            )}
          >
            {tab.icon} {tab.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div className="flex-1 overflow-y-auto p-6">
        {activeTab === 'overview' && <OverviewTab project={project} onToggleItem={togglePhaseItem} />}
        {activeTab === 'context' && <ContextEditor projectSlug={project.slug} />}
        {activeTab === 'plan' && <PlanEditor projectSlug={project.slug} />}
        {activeTab === 'env' && <EnvTab projectSlug={project.slug} />}
        {activeTab === 'files' && <FileTree projectSlug={project.slug} />}
        {activeTab === 'logs' && <ActivityTab projectSlug={project.slug} />}
      </div>
    </div>
  )
}

// ─── Overview Tab ─────────────────────────────────────────────────────────────

function OverviewTab({ project, onToggleItem }: { project: Project; onToggleItem: (pi: number, ii: number) => void }) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
      <div className="lg:col-span-3 space-y-6">
        {project.phases.length > 0 && (
          <div className="space-y-4">
            <h2 className="text-sm font-semibold text-slate-300">Phases</h2>
            {project.phases.map((phase, pi) => {
              const done = phase.items.filter(i => i.completed).length
              const total = phase.items.length
              const pct = total > 0 ? Math.round((done / total) * 100) : 0
              return (
                <div key={pi} className="bg-slate-800/50 rounded-lg p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-slate-300">{phase.name}</h3>
                    <span className="text-xs text-slate-500">{done}/{total}</span>
                  </div>
                  {total > 0 && <ProgressBar value={pct} />}
                  <div className="space-y-1.5 mt-2">
                    {phase.items.map((item, ii) => (
                      <label key={ii} className="flex items-start gap-2.5 cursor-pointer group">
                        <button
                          onClick={() => onToggleItem(pi, ii)}
                          className={cn('mt-0.5 flex-shrink-0 w-4 h-4 rounded border transition-colors', item.completed ? 'bg-green-500/20 border-green-500/50 text-green-400' : 'border-slate-600 text-transparent hover:border-slate-400')}
                        >
                          {item.completed ? <Check className="w-3 h-3" /> : null}
                        </button>
                        <span className={cn('text-xs leading-relaxed flex-1', item.completed ? 'text-slate-500 line-through' : 'text-slate-300')}>
                          {item.text}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {project.nextActions.length > 0 && (
          <div className="space-y-2">
            <h2 className="text-sm font-semibold text-slate-300">Next Actions</h2>
            <div className="bg-slate-800/50 rounded-lg p-3 space-y-1.5">
              {project.nextActions.map((item, i) => (
                <div key={i} className="flex items-start gap-2.5">
                  <div className={cn('mt-0.5 flex-shrink-0 w-4 h-4 rounded border', item.completed ? 'bg-green-500/20 border-green-500/50' : 'border-slate-600')} />
                  <span className={cn('text-xs leading-relaxed', item.completed ? 'text-slate-500 line-through' : 'text-slate-300')}>{item.text}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {project.openQuestions.length > 0 && (
          <div className="space-y-2">
            <h2 className="text-sm font-semibold text-slate-300">Open Questions</h2>
            <div className="bg-slate-800/50 rounded-lg p-3 space-y-1.5">
              {project.openQuestions.map((q, i) => (
                <div key={i} className="flex items-start gap-2 text-xs text-slate-400">
                  <HelpCircle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0 text-amber-400/60" />
                  {q}
                </div>
              ))}
            </div>
          </div>
        )}

        {!project.hasPlan && (
          <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-4 flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm text-amber-300 font-medium">No PLAN.md found</p>
              <p className="text-xs text-amber-400/70 mt-0.5">Switch to the Plan tab to generate one.</p>
            </div>
          </div>
        )}
      </div>

      <div className="lg:col-span-2 space-y-5">
        <div>
          <h2 className="text-sm font-semibold text-slate-300 mb-3">Quick Run</h2>
          <QuickRun project={project} />
        </div>

        <GitStatusCard projectSlug={project.slug} />

        <DeploymentsCard projectSlug={project.slug} />

        {project.techStack.length > 0 && (
          <div>
            <h2 className="text-sm font-semibold text-slate-300 mb-2">Tech Stack</h2>
            <div className="flex flex-wrap gap-1.5">
              {project.techStack.map(t => <TechPill key={t} tech={t} />)}
            </div>
          </div>
        )}

        {project.keyLinks.length > 0 && (
          <div>
            <h2 className="text-sm font-semibold text-slate-300 mb-2">Key Links</h2>
            <div className="space-y-1">
              {project.keyLinks.map((link, i) => (
                <a key={i} href={link} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 text-xs text-blue-400 hover:text-blue-300 transition-colors">
                  <ExternalLink className="w-3 h-3 flex-shrink-0" />
                  <span className="truncate">{link}</span>
                </a>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ─── Git Status Card ──────────────────────────────────────────────────────────

interface GitStatus {
  isGitRepo: boolean
  branch?: string
  dirty?: boolean
  uncommittedCount?: number
  lastCommitMessage?: string
  lastCommitDate?: string
  ahead?: number
  behind?: number
}

function GitStatusCard({ projectSlug }: { projectSlug: string }) {
  const [git, setGit] = useState<GitStatus | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch(`/api/projects/${projectSlug}/git`)
      .then(r => r.json())
      .then(setGit)
      .finally(() => setLoading(false))
  }, [projectSlug])

  if (loading) return null
  if (!git || !git.isGitRepo) return null

  return (
    <div>
      <h2 className="text-sm font-semibold text-slate-300 mb-2">Git</h2>
      <div className="bg-slate-800/50 rounded-lg p-3 space-y-2">
        <div className="flex items-center gap-2">
          <GitBranch className="w-3.5 h-3.5 text-slate-500 flex-shrink-0" />
          <span className="text-xs text-slate-300 font-mono">{git.branch}</span>
          <Circle className={cn('w-2 h-2 ml-auto flex-shrink-0', git.dirty ? 'text-amber-400 fill-amber-400' : 'text-green-400 fill-green-400')} />
          <span className="text-xs text-slate-500">{git.dirty ? `${git.uncommittedCount} changed` : 'clean'}</span>
        </div>
        {(git.ahead! > 0 || git.behind! > 0) && (
          <div className="flex items-center gap-3 text-xs text-slate-500">
            {git.ahead! > 0 && <span className="flex items-center gap-1"><ArrowUp className="w-3 h-3 text-blue-400" />{git.ahead} ahead</span>}
            {git.behind! > 0 && <span className="flex items-center gap-1"><ArrowDown className="w-3 h-3 text-amber-400" />{git.behind} behind</span>}
          </div>
        )}
        {git.lastCommitMessage && (
          <p className="text-xs text-slate-500 truncate" title={git.lastCommitMessage}>
            <FileCode className="w-3 h-3 inline mr-1 text-slate-600" />{git.lastCommitMessage}
          </p>
        )}
      </div>
    </div>
  )
}

// ─── Deployments Card ─────────────────────────────────────────────────────────

interface Deployment { id: string; name: string; url: string; provider: string; envLabel?: string; notes?: string }

function DeploymentsCard({ projectSlug }: { projectSlug: string }) {
  const { toast } = useApp()
  const [deployments, setDeployments] = useState<Deployment[]>([])
  const [addOpen, setAddOpen] = useState(false)
  const [form, setForm] = useState({ name: '', url: '', provider: 'vercel', envLabel: 'production' })
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    const res = await fetch(`/api/deployments/${projectSlug}`)
    if (res.ok) setDeployments(await res.json())
  }, [projectSlug])

  useEffect(() => { load() }, [load])

  const add = async () => {
    if (!form.name || !form.url) { toast('Name and URL required', 'error'); return }
    setSaving(true)
    try {
      await fetch(`/api/deployments/${projectSlug}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) })
      setAddOpen(false)
      setForm({ name: '', url: '', provider: 'vercel', envLabel: 'production' })
      await load()
    } finally { setSaving(false) }
  }

  const remove = async (id: string) => {
    await fetch(`/api/deployments/${projectSlug}?id=${id}`, { method: 'DELETE' })
    await load()
  }

  const providerIcon = (id: string) => PROVIDER_LIST.find(p => p.id === id)?.icon || '🌐'

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-sm font-semibold text-slate-300">Deployments</h2>
        <button onClick={() => setAddOpen(true)} className="text-xs text-blue-400 hover:text-blue-300 transition-colors">
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>

      {deployments.length === 0 ? (
        <button onClick={() => setAddOpen(true)} className="text-xs text-slate-600 hover:text-slate-400 transition-colors">
          Add deployment target…
        </button>
      ) : (
        <div className="space-y-1.5">
          {deployments.map(d => (
            <div key={d.id} className="flex items-center gap-2 bg-slate-800/50 rounded px-2.5 py-1.5 group">
              <span className="text-sm flex-shrink-0">{providerIcon(d.provider)}</span>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-slate-300">{d.name}</span>
                  {d.envLabel && <span className="text-xs text-slate-600 bg-slate-700/50 px-1 rounded">{d.envLabel}</span>}
                </div>
                <a href={d.url} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-400/70 hover:text-blue-400 truncate block transition-colors">
                  {d.url.replace(/^https?:\/\//, '')}
                </a>
              </div>
              <button onClick={() => remove(d.id)} className="opacity-0 group-hover:opacity-100 text-slate-600 hover:text-red-400 transition-all flex-shrink-0">
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add Deployment Target" size="sm">
        <div className="space-y-3">
          <div>
            <label className="text-xs text-slate-400 mb-1 block">Name *</label>
            <input value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} placeholder="Production" autoFocus className="w-full bg-slate-800 border border-slate-600 rounded px-3 py-2 text-sm text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-blue-500" />
          </div>
          <div>
            <label className="text-xs text-slate-400 mb-1 block">URL *</label>
            <input value={form.url} onChange={e => setForm(p => ({ ...p, url: e.target.value }))} placeholder="https://myapp.vercel.app" className="w-full bg-slate-800 border border-slate-600 rounded px-3 py-2 text-sm text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-blue-500" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs text-slate-400 mb-1 block">Provider</label>
              <select value={form.provider} onChange={e => setForm(p => ({ ...p, provider: e.target.value }))} className="w-full bg-slate-800 border border-slate-600 rounded px-2.5 py-2 text-sm text-slate-200 focus:outline-none focus:border-blue-500">
                {PROVIDER_LIST.map(p => <option key={p.id} value={p.id}>{p.icon} {p.name}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-400 mb-1 block">Environment</label>
              <select value={form.envLabel} onChange={e => setForm(p => ({ ...p, envLabel: e.target.value }))} className="w-full bg-slate-800 border border-slate-600 rounded px-2.5 py-2 text-sm text-slate-200 focus:outline-none focus:border-blue-500">
                <option value="production">Production</option>
                <option value="staging">Staging</option>
                <option value="preview">Preview</option>
                <option value="dev">Dev</option>
              </select>
            </div>
          </div>
          <div className="flex gap-2 justify-end pt-1">
            <button onClick={() => setAddOpen(false)} className="text-xs text-slate-400 hover:text-slate-200 px-3 py-1.5 rounded hover:bg-slate-800">Cancel</button>
            <button onClick={add} disabled={saving} className="flex items-center gap-1.5 text-xs bg-blue-600 hover:bg-blue-500 text-white px-3 py-1.5 rounded disabled:opacity-50">
              {saving && <Loader2 className="w-3 h-3 animate-spin" />} Add
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

// ─── Context Editor ───────────────────────────────────────────────────────────

function ContextEditor({ projectSlug }: { projectSlug: string }) {
  const { toast } = useApp()
  const [content, setContent] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [editContent, setEditContent] = useState('')
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    fetch(`/api/projects/${projectSlug}/context`)
      .then(r => r.json())
      .then(data => { setContent(data.content); setEditContent(data.content || '') })
      .finally(() => setLoading(false))
  }, [projectSlug])

  const save = useCallback(async (text: string) => {
    setSaving(true)
    try {
      const res = await fetch(`/api/projects/${projectSlug}/context`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: text }),
      })
      if (res.ok) { setContent(text); toast('Context saved') }
      else toast('Failed to save', 'error')
    } finally { setSaving(false) }
  }, [projectSlug, toast])

  if (loading) return <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-slate-500" /></div>

  const DEFAULT_CONTEXT = `# ${projectSlug} — Context\n\n## Architecture\n\n<!-- Entry points, key modules, data flow -->\n\n## Active Work\n\n<!-- What is currently in progress -->\n\n## Known Issues\n\n<!-- Bugs, workarounds, things not to accidentally "fix" -->\n\n## Decisions Log\n\n### ${new Date().toISOString().split('T')[0]}\n- Context file created\n\n## Environment\n\n<!-- Required env vars by name, ports, external services -->\n\n## Conventions\n\n<!-- Project-specific patterns to follow or avoid -->\n`

  if (!content) {
    return (
      <div className="text-center py-8 space-y-3">
        <Bot className="w-8 h-8 text-slate-600 mx-auto" />
        <p className="text-slate-500 text-sm">No CONTEXT.md yet. Create one to give Claude persistent project briefing.</p>
        <button onClick={() => { save(DEFAULT_CONTEXT); setContent(DEFAULT_CONTEXT); setEditContent(DEFAULT_CONTEXT) }} className="text-sm bg-purple-600 hover:bg-purple-500 text-white px-4 py-2 rounded-lg transition-colors">
          Generate CONTEXT.md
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
            className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg transition-colors ${editing ? 'bg-slate-700 text-slate-300' : 'bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-slate-200'}`}
          >
            <Edit3 className="w-3.5 h-3.5" /> {editing ? 'Preview' : 'Edit'}
          </button>
          <p className="text-xs text-slate-600">Claude reads this at session start — keep it current</p>
        </div>
        {editing && (
          <button onClick={() => save(editContent)} disabled={saving} className="flex items-center gap-1.5 text-xs bg-purple-600 hover:bg-purple-500 text-white px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50">
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />} Save
          </button>
        )}
      </div>
      {editing ? (
        <textarea value={editContent} onChange={e => setEditContent(e.target.value)} className="w-full bg-slate-900 border border-slate-700 rounded-lg p-4 text-sm text-slate-200 font-mono leading-relaxed focus:outline-none focus:border-slate-500 resize-none" style={{ minHeight: '500px' }} spellCheck={false} />
      ) : (
        <div className="markdown-body bg-slate-800/30 rounded-lg p-4">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
        </div>
      )}
    </div>
  )
}

// ─── Env Tab ──────────────────────────────────────────────────────────────────

interface EnvVarMeta { id: string; key: string; description: string; required: boolean; secretRef?: string; hasValue: boolean; lastUpdated: string }

function EnvTab({ projectSlug }: { projectSlug: string }) {
  const { toast } = useApp()
  const [vars, setVars] = useState<EnvVarMeta[]>([])
  const [lastWritten, setLastWritten] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [addOpen, setAddOpen] = useState(false)
  const [form, setForm] = useState({ key: '', value: '', description: '', required: false })
  const [saving, setSaving] = useState(false)
  const [writing, setWriting] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/env/${projectSlug}`)
      if (res.ok) { const d = await res.json(); setVars(d.vars || []); setLastWritten(d.lastWritten || null) }
    } finally { setLoading(false) }
  }, [projectSlug])

  useEffect(() => { load() }, [load])

  const add = async () => {
    if (!form.key) { toast('Key is required', 'error'); return }
    setSaving(true)
    try {
      const res = await fetch(`/api/env/${projectSlug}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) })
      const d = await res.json()
      if (!res.ok) { toast(d.error || 'Failed', 'error'); return }
      setAddOpen(false)
      setForm({ key: '', value: '', description: '', required: false })
      await load()
    } finally { setSaving(false) }
  }

  const remove = async (id: string) => {
    await fetch(`/api/env/${projectSlug}?id=${id}`, { method: 'DELETE' })
    await load()
  }

  const writeDotEnv = async () => {
    setWriting(true)
    try {
      const res = await fetch(`/api/env/${projectSlug}/write`, { method: 'POST' })
      const d = await res.json()
      if (res.ok) { toast(`Wrote ${d.count} vars to .env`); await load() }
      else toast(d.error || 'Failed to write .env', 'error')
    } finally { setWriting(false) }
  }

  if (loading) return <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-slate-500" /></div>

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-300">Environment Variables</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Encrypted locally. {lastWritten ? `Last written to .env: ${formatDate(lastWritten)}` : 'Not yet written to .env'}
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={writeDotEnv} disabled={writing || vars.length === 0} className="flex items-center gap-1.5 text-xs bg-slate-800 hover:bg-slate-700 text-slate-300 px-3 py-1.5 rounded-lg transition-colors border border-slate-700 disabled:opacity-50">
            {writing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />} Write .env
          </button>
          <button onClick={() => setAddOpen(true)} className="flex items-center gap-1.5 text-xs bg-blue-600 hover:bg-blue-500 text-white px-3 py-1.5 rounded-lg transition-colors">
            <Plus className="w-3.5 h-3.5" /> Add Variable
          </button>
        </div>
      </div>

      {vars.length === 0 ? (
        <div className="text-center py-10 text-slate-600">
          <Key className="w-8 h-8 mx-auto mb-2 opacity-40" />
          <p className="text-sm">No env vars yet.</p>
          <button onClick={() => setAddOpen(true)} className="mt-2 text-xs text-blue-400 hover:text-blue-300 transition-colors">Add your first variable</button>
        </div>
      ) : (
        <div className="bg-slate-800/30 rounded-lg border border-slate-700/50 overflow-hidden">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-700/50">
                <th className="text-left text-slate-500 font-medium px-4 py-2">Key</th>
                <th className="text-left text-slate-500 font-medium px-4 py-2">Description</th>
                <th className="text-center text-slate-500 font-medium px-3 py-2">Required</th>
                <th className="text-center text-slate-500 font-medium px-3 py-2">Value</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {vars.map(v => (
                <tr key={v.id} className="border-b border-slate-700/30 last:border-0 hover:bg-slate-800/40">
                  <td className="px-4 py-2.5 font-mono text-slate-200">{v.key}</td>
                  <td className="px-4 py-2.5 text-slate-500">{v.description || <span className="italic text-slate-700">—</span>}</td>
                  <td className="px-3 py-2.5 text-center">
                    {v.required ? <span className="text-red-400/70">●</span> : <span className="text-slate-700">○</span>}
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    {v.hasValue ? <Check className="w-3.5 h-3.5 text-green-400 mx-auto" /> : <X className="w-3.5 h-3.5 text-slate-600 mx-auto" />}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <button onClick={() => remove(v.id)} className="text-slate-600 hover:text-red-400 transition-colors">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add Environment Variable">
        <div className="space-y-3">
          <div>
            <label className="text-xs text-slate-400 mb-1 block">Key *</label>
            <input value={form.key} onChange={e => setForm(p => ({ ...p, key: e.target.value.toUpperCase().replace(/\s/g, '_') }))} placeholder="DATABASE_URL" autoFocus className="w-full bg-slate-800 border border-slate-600 rounded px-3 py-2 text-sm text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-blue-500 font-mono" />
          </div>
          <div>
            <label className="text-xs text-slate-400 mb-1 block">Value</label>
            <input type="password" value={form.value} onChange={e => setForm(p => ({ ...p, value: e.target.value }))} placeholder="Secret value (encrypted at rest)" className="w-full bg-slate-800 border border-slate-600 rounded px-3 py-2 text-sm text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-blue-500 font-mono" />
          </div>
          <div>
            <label className="text-xs text-slate-400 mb-1 block">Description</label>
            <input value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} placeholder="What is this used for?" className="w-full bg-slate-800 border border-slate-600 rounded px-3 py-2 text-sm text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-blue-500" />
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={form.required} onChange={e => setForm(p => ({ ...p, required: e.target.checked }))} className="accent-red-500" />
            <span className="text-xs text-slate-300">Required — warn if value is missing</span>
          </label>
          <div className="flex gap-2 justify-end pt-1">
            <button onClick={() => setAddOpen(false)} className="text-xs text-slate-400 hover:text-slate-200 px-3 py-1.5 rounded hover:bg-slate-800">Cancel</button>
            <button onClick={add} disabled={saving} className="flex items-center gap-1.5 text-xs bg-blue-600 hover:bg-blue-500 text-white px-3 py-1.5 rounded disabled:opacity-50">
              {saving && <Loader2 className="w-3 h-3 animate-spin" />} Add
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

// ─── Activity Log Tab ─────────────────────────────────────────────────────────

interface ActivityEvent { ts: string; type: string; summary: string; detail?: string }

const EVENT_COLORS: Record<string, string> = {
  run: 'text-blue-400 bg-blue-500/10',
  'plan-edit': 'text-purple-400 bg-purple-500/10',
  'context-edit': 'text-purple-400 bg-purple-500/10',
  'status-change': 'text-amber-400 bg-amber-500/10',
  'env-write': 'text-green-400 bg-green-500/10',
  note: 'text-slate-300 bg-slate-700/50',
}

function ActivityTab({ projectSlug }: { projectSlug: string }) {
  const { toast } = useApp()
  const [events, setEvents] = useState<ActivityEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    const res = await fetch(`/api/activity/${projectSlug}?limit=100`)
    if (res.ok) setEvents(await res.json())
    setLoading(false)
  }, [projectSlug])

  useEffect(() => { load() }, [load])

  const addNote = async () => {
    if (!note.trim()) return
    setSaving(true)
    try {
      await fetch(`/api/activity/${projectSlug}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'note', summary: note.trim() }),
      })
      setNote('')
      await load()
    } finally { setSaving(false) }
  }

  const formatTs = (ts: string) => {
    const d = new Date(ts)
    const now = new Date()
    const diffMs = now.getTime() - d.getTime()
    const diffDays = Math.floor(diffMs / 86400000)
    if (diffDays === 0) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    if (diffDays === 1) return `Yesterday ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
    return d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }

  return (
    <div className="space-y-4">
      {/* Add note */}
      <div className="flex gap-2">
        <input
          value={note}
          onChange={e => setNote(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && !e.shiftKey && addNote()}
          placeholder="Leave a note… (e.g. 'switched to Drizzle from Prisma')"
          className="flex-1 bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-slate-500"
        />
        <button onClick={addNote} disabled={saving || !note.trim()} className="flex items-center gap-1.5 text-xs bg-slate-700 hover:bg-slate-600 text-slate-200 px-3 py-2 rounded-lg transition-colors disabled:opacity-50">
          {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <MessageSquare className="w-3.5 h-3.5" />}
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-slate-500" /></div>
      ) : events.length === 0 ? (
        <div className="text-center py-10 text-slate-600">
          <ScrollText className="w-8 h-8 mx-auto mb-2 opacity-40" />
          <p className="text-sm">No activity yet.</p>
          <p className="text-xs mt-1">Run a command or add a note to start the log.</p>
        </div>
      ) : (
        <div className="space-y-1.5">
          {events.map((event, i) => (
            <div key={i} className="flex items-start gap-3 py-2 border-b border-slate-800/60 last:border-0">
              <span className="text-xs text-slate-600 flex-shrink-0 w-28 pt-0.5">{formatTs(event.ts)}</span>
              <span className={cn('text-xs px-1.5 py-0.5 rounded flex-shrink-0 font-medium', EVENT_COLORS[event.type] || 'text-slate-400 bg-slate-700/50')}>
                {event.type}
              </span>
              <div className="flex-1 min-w-0">
                <span className="text-xs text-slate-300">{event.summary}</span>
                {event.detail && <p className="text-xs text-slate-600 mt-0.5 font-mono truncate">{event.detail}</p>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
