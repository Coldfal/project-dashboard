'use client'
import { useState, useMemo, useCallback, useRef } from 'react'
import { Search, Plus, Grid, List, Loader2, FolderX, EyeOff, Eye, ChevronDown, ChevronUp, Sparkles, Terminal } from 'lucide-react'
import { useApp } from '../AppContext'
import { ProjectCard, ProjectListRow } from './ProjectCard'
import { Modal } from '../ui/Modal'
import { cn } from '@/lib/utils'
import type { Project } from '@/lib/projects'

const STATUSES = ['all', 'planning', 'in-progress', 'launched', 'paused'] as const
const SORTS = ['updated', 'name', 'status'] as const

export function ProjectGallery() {
  const { projects, selectProject, refreshProjects, toast, settings, updateSettings } = useApp()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<string>('all')
  const [sort, setSort] = useState<string>('updated')
  const [view, setView] = useState<'grid' | 'list'>('grid')
  const [newOpen, setNewOpen] = useState(false)
  const [newMode, setNewMode] = useState<'manual' | 'idea'>('manual')
  const [loading, setLoading] = useState(false)
  const [showHidden, setShowHidden] = useState(false)
  const [hiddenProjects, setHiddenProjects] = useState<{ slug: string; name: string }[]>([])

  // New project form
  const [form, setForm] = useState({ name: '', description: '', status: 'planning', techStack: '' })
  const [creating, setCreating] = useState(false)

  const filtered = useMemo(() => {
    let list = [...projects]
    if (search) {
      const q = search.toLowerCase()
      list = list.filter(p =>
        p.name.toLowerCase().includes(q) ||
        p.description?.toLowerCase().includes(q) ||
        p.techStack?.some(t => t.toLowerCase().includes(q))
      )
    }
    if (status !== 'all') list = list.filter(p => p.status === status)
    if (sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name))
    else if (sort === 'status') list.sort((a, b) => a.status.localeCompare(b.status))
    // default: updated (already sorted from API)
    return list
  }, [projects, search, status, sort])

  const openInEditor = useCallback(async (project: Project) => {
    if (!settings) return
    try {
      await fetch('/api/open-editor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: project.path, editor: settings.editor }),
      })
      toast(`Opening ${project.name} in ${settings.editor}`)
    } catch {
      toast('Failed to open editor', 'error')
    }
  }, [settings, toast])

  const openTerminal = useCallback(async (project: Project) => {
    try {
      await fetch('/api/open-terminal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: project.path }),
      })
      toast(`Opening terminal at ${project.name}`)
    } catch {
      toast('Failed to open terminal', 'error')
    }
  }, [toast])

  const excludeProject = useCallback(async (slug: string) => {
    const current = settings?.excludedProjects || []
    if (current.includes(slug)) return
    await updateSettings({ excludedProjects: [...current, slug] })
    await refreshProjects()
    toast('Project hidden from gallery')
  }, [settings, updateSettings, refreshProjects, toast])

  const unhideProject = useCallback(async (slug: string) => {
    const current = settings?.excludedProjects || []
    await updateSettings({ excludedProjects: current.filter(s => s !== slug) })
    await refreshProjects()
    setHiddenProjects(prev => prev.filter(p => p.slug !== slug))
    toast('Project restored to gallery')
  }, [settings, updateSettings, refreshProjects, toast])

  const loadHiddenProjects = useCallback(async () => {
    const res = await fetch('/api/projects?showExcluded=true')
    if (!res.ok) return
    const all = await res.json()
    const excluded = settings?.excludedProjects || []
    setHiddenProjects(all.filter((p: { slug: string; name: string; excluded?: boolean }) => excluded.includes(p.slug)))
  }, [settings])

  const createProject = async () => {
    if (!form.name) { toast('Project name is required', 'error'); return }
    setCreating(true)
    try {
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          techStack: form.techStack ? form.techStack.split(',').map(t => t.trim()).filter(Boolean) : [],
        }),
      })
      const data = await res.json()
      if (!res.ok) { toast(data.error || 'Failed to create', 'error'); return }
      toast(`Project "${form.name}" created!`)
      setNewOpen(false)
      setForm({ name: '', description: '', status: 'planning', techStack: '' })
      await refreshProjects()
      // Select the newly created project
      setTimeout(() => {
        const project = projects.find(p => p.name === form.name) || null
        if (project) selectProject(project)
      }, 500)
    } finally {
      setCreating(false)
    }
  }

  const statusLabels: Record<string, string> = {
    all: 'All',
    planning: 'Planning',
    'in-progress': 'In Progress',
    launched: 'Launched',
    paused: 'Paused',
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header bar */}
      <div className="flex items-center gap-3 px-6 py-4 border-b border-slate-700/50 flex-wrap gap-y-2">
        <h1 className="text-lg font-semibold text-slate-100">Projects</h1>

        {/* Search */}
        <div className="relative flex-1 min-w-[160px] max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search projects…"
            className="w-full bg-slate-800 border border-slate-700 rounded-lg pl-8 pr-3 py-1.5 text-sm text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-slate-500 transition-colors"
          />
        </div>

        {/* Status filters */}
        <div className="flex gap-1 flex-wrap">
          {STATUSES.map(s => (
            <button
              key={s}
              onClick={() => setStatus(s)}
              className={cn(
                'text-xs px-2.5 py-1 rounded-full transition-colors',
                status === s
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
              )}
            >
              {statusLabels[s]}
            </button>
          ))}
        </div>

        {/* Sort */}
        <select
          value={sort}
          onChange={e => setSort(e.target.value)}
          className="bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-slate-500"
        >
          <option value="updated">Last Updated</option>
          <option value="name">Name</option>
          <option value="status">Status</option>
        </select>

        {/* View toggle */}
        <div className="flex bg-slate-800 border border-slate-700 rounded-lg overflow-hidden">
          <button
            onClick={() => setView('grid')}
            className={cn('p-1.5 transition-colors', view === 'grid' ? 'bg-slate-600 text-slate-200' : 'text-slate-500 hover:text-slate-300')}
          >
            <Grid className="w-4 h-4" />
          </button>
          <button
            onClick={() => setView('list')}
            className={cn('p-1.5 transition-colors', view === 'list' ? 'bg-slate-600 text-slate-200' : 'text-slate-500 hover:text-slate-300')}
          >
            <List className="w-4 h-4" />
          </button>
        </div>

        <button
          onClick={() => { setNewMode('manual'); setNewOpen(true) }}
          className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white text-sm px-3 py-1.5 rounded-lg transition-colors ml-auto flex-shrink-0"
        >
          <Plus className="w-4 h-4" /> New Project
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-6">
        {filtered.length === 0 ? (
          <EmptyState hasProjects={projects.length > 0} onCreate={() => setNewOpen(true)} />
        ) : view === 'grid' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map(p => (
              <ProjectCard
                key={p.slug}
                project={p}
                onClick={() => selectProject(p)}
                onOpenEditor={() => openInEditor(p)}
                onOpenTerminal={() => openTerminal(p)}
                onExclude={() => excludeProject(p.slug)}
              />
            ))}
          </div>
        ) : (
          <div className="space-y-2">
            {filtered.map(p => (
              <ProjectListRow
                key={p.slug}
                project={p}
                onClick={() => selectProject(p)}
                onOpenEditor={() => openInEditor(p)}
                onOpenTerminal={() => openTerminal(p)}
                onExclude={() => excludeProject(p.slug)}
              />
            ))}
          </div>
        )}

        {/* Hidden projects section */}
        {(settings?.excludedProjects?.length ?? 0) > 0 && (
          <div className="mt-6 border-t border-slate-700/50 pt-4">
            <button
              onClick={() => {
                const next = !showHidden
                setShowHidden(next)
                if (next) loadHiddenProjects()
              }}
              className="flex items-center gap-2 text-xs text-slate-500 hover:text-slate-300 transition-colors"
            >
              <EyeOff className="w-3.5 h-3.5" />
              {settings!.excludedProjects!.length} hidden project{settings!.excludedProjects!.length !== 1 ? 's' : ''}
              {showHidden ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
            {showHidden && hiddenProjects.length > 0 && (
              <div className="mt-3 space-y-1.5">
                {hiddenProjects.map(p => (
                  <div key={p.slug} className="flex items-center gap-3 bg-slate-800/40 rounded-lg px-3 py-2 border border-slate-700/30">
                    <EyeOff className="w-3.5 h-3.5 text-slate-600 flex-shrink-0" />
                    <span className="text-sm text-slate-400 flex-1">{p.name}</span>
                    <button
                      onClick={() => unhideProject(p.slug)}
                      className="flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300 transition-colors"
                    >
                      <Eye className="w-3 h-3" /> Show
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* New Project Modal */}
      <Modal open={newOpen} onClose={() => setNewOpen(false)} title="New Project">
        {/* Mode tabs */}
        <div className="flex gap-1 bg-slate-800/60 rounded-lg p-1 mb-4">
          <button
            onClick={() => setNewMode('manual')}
            className={cn('flex-1 flex items-center justify-center gap-1.5 text-xs py-1.5 rounded transition-colors', newMode === 'manual' ? 'bg-slate-700 text-slate-200' : 'text-slate-500 hover:text-slate-300')}
          >
            <Plus className="w-3.5 h-3.5" /> From scratch
          </button>
          <button
            onClick={() => setNewMode('idea')}
            className={cn('flex-1 flex items-center justify-center gap-1.5 text-xs py-1.5 rounded transition-colors', newMode === 'idea' ? 'bg-slate-700 text-slate-200' : 'text-slate-500 hover:text-slate-300')}
          >
            <Sparkles className="w-3.5 h-3.5" /> From idea
          </button>
        </div>

        {newMode === 'manual' ? (
          <div className="space-y-3">
            <div>
              <label className="text-xs text-slate-400 mb-1 block">Project Name *</label>
              <input
                value={form.name}
                onChange={e => setForm(p => ({ ...p, name: e.target.value.replace(/\s+/g, '-') }))}
                placeholder="my-awesome-project"
                className="w-full bg-slate-800 border border-slate-600 rounded px-3 py-2 text-sm text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-blue-500 font-mono"
                autoFocus
              />
              <p className="text-xs text-slate-600 mt-1">Use letters, numbers, hyphens only</p>
            </div>
            <div>
              <label className="text-xs text-slate-400 mb-1 block">Description</label>
              <input
                value={form.description}
                onChange={e => setForm(p => ({ ...p, description: e.target.value }))}
                placeholder="What is this project?"
                className="w-full bg-slate-800 border border-slate-600 rounded px-3 py-2 text-sm text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 mb-1 block">Status</label>
              <select
                value={form.status}
                onChange={e => setForm(p => ({ ...p, status: e.target.value }))}
                className="w-full bg-slate-800 border border-slate-600 rounded px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-blue-500"
              >
                <option value="planning">Planning</option>
                <option value="in-progress">In Progress</option>
                <option value="launched">Launched</option>
                <option value="paused">Paused</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-400 mb-1 block">Tech Stack</label>
              <input
                value={form.techStack}
                onChange={e => setForm(p => ({ ...p, techStack: e.target.value }))}
                placeholder="React, TypeScript, Tailwind (comma-separated)"
                className="w-full bg-slate-800 border border-slate-600 rounded px-3 py-2 text-sm text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div className="flex gap-2 justify-end pt-1">
              <button onClick={() => setNewOpen(false)} className="text-xs text-slate-400 hover:text-slate-200 px-3 py-1.5 rounded hover:bg-slate-800">Cancel</button>
              <button onClick={createProject} disabled={creating} className="flex items-center gap-1.5 text-xs bg-blue-600 hover:bg-blue-500 text-white px-3 py-1.5 rounded disabled:opacity-50">
                {creating && <Loader2 className="w-3 h-3 animate-spin" />} Create Project
              </button>
            </div>
          </div>
        ) : (
          <IdeaMode onClose={() => setNewOpen(false)} />
        )}
      </Modal>
    </div>
  )
}

function IdeaMode({ onClose }: { onClose: () => void }) {
  const [idea, setIdea] = useState('')
  const [launching, setLaunching] = useState(false)
  const [launched, setLaunched] = useState(false)

  const launch = async () => {
    if (!idea.trim() || launching) return
    setLaunching(true)
    try {
      const res = await fetch('/api/projects/launch-idea', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idea: idea.trim() }),
      })
      if (res.ok) setLaunched(true)
    } finally {
      setLaunching(false)
    }
  }

  if (launched) {
    return (
      <div className="space-y-4">
        <div className="bg-purple-500/10 border border-purple-500/30 rounded-lg p-4 space-y-2">
          <p className="text-sm font-medium text-purple-300">Claude is on it!</p>
          <p className="text-xs text-slate-400">A terminal opened with Claude running your idea. Once it creates the project, hit <span className="text-slate-200 font-medium">Refresh</span> in the dashboard to see it appear.</p>
        </div>
        <div className="flex justify-end">
          <button onClick={onClose} className="text-xs bg-slate-700 hover:bg-slate-600 text-slate-200 px-4 py-1.5 rounded-lg transition-colors">
            Done
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div>
        <label className="text-xs text-slate-400 mb-1.5 block">Describe your idea</label>
        <textarea
          value={idea}
          onChange={e => setIdea(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) launch() }}
          placeholder={'e.g. "price tracker Chrome extension that alerts me when Amazon prices drop"'}
          rows={4}
          autoFocus
          className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2.5 text-sm text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-purple-500 resize-none"
          spellCheck={false}
        />
        <p className="text-xs text-slate-600 mt-1">Ctrl+Enter to launch</p>
      </div>

      <p className="text-xs text-slate-500">
        Opens a terminal and starts Claude with a structured prompt. Claude will create the folder, PLAN.md, and CONTEXT.md automatically.
      </p>

      <div className="flex gap-2 justify-end pt-1">
        <button onClick={onClose} className="text-xs text-slate-400 hover:text-slate-200 px-3 py-1.5 rounded hover:bg-slate-800 transition-colors">
          Cancel
        </button>
        <button
          onClick={launch}
          disabled={!idea.trim() || launching}
          className="flex items-center gap-1.5 text-xs bg-purple-700 hover:bg-purple-600 text-white px-4 py-1.5 rounded-lg transition-colors disabled:opacity-50"
        >
          {launching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Terminal className="w-3.5 h-3.5" />}
          {launching ? 'Launching…' : 'Launch Claude'}
        </button>
      </div>
    </div>
  )
}

function EmptyState({ hasProjects, onCreate }: { hasProjects: boolean; onCreate: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center h-64 text-center">
      <div className="w-16 h-16 rounded-2xl bg-slate-800 flex items-center justify-center mb-4">
        <FolderX className="w-8 h-8 text-slate-600" />
      </div>
      <h3 className="text-base font-medium text-slate-300 mb-1">
        {hasProjects ? 'No projects match your filters' : 'No projects yet'}
      </h3>
      <p className="text-sm text-slate-500 mb-4 max-w-xs">
        {hasProjects
          ? 'Try a different search or filter.'
          : 'Create your first project to get started.'}
      </p>
      {!hasProjects && (
        <button
          onClick={onCreate}
          className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white text-sm px-4 py-2 rounded-lg transition-colors"
        >
          <Plus className="w-4 h-4" /> Create your first project
        </button>
      )}
    </div>
  )
}
