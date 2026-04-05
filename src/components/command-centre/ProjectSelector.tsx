'use client'
import { useState } from 'react'
import { useApp } from '@/components/AppContext'
import { ChevronDown, FolderOpen, Plus } from 'lucide-react'
import { NewProjectModal } from './NewProjectModal'

export function ProjectSelector() {
  const { projects, activeProjectId, setActiveProjectId, refreshProjects } = useApp()
  const [showNew, setShowNew] = useState(false)

  const active = projects.find(p => p.slug === activeProjectId)

  async function handleCreate(slug: string) {
    await refreshProjects()
    setActiveProjectId(slug)
  }

  return (
    <div className="relative flex items-center gap-2">
      <FolderOpen className="w-3.5 h-3.5 text-slate-500 shrink-0" />
      <div className="relative">
        <select
          value={activeProjectId ?? ''}
          onChange={e => setActiveProjectId(e.target.value || null)}
          className="appearance-none bg-slate-800 border border-slate-700 rounded-lg pl-3 pr-7 py-1.5 text-sm text-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer min-w-[180px]"
        >
          <option value="">— Select project —</option>
          {projects.map(p => (
            <option key={p.slug} value={p.slug}>{p.name || p.slug}</option>
          ))}
        </select>
        <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500 pointer-events-none" />
      </div>
      {active && (
        <span className={`hidden sm:inline-block px-2 py-0.5 text-xs rounded border ${
          active.status === 'in-progress' ? 'bg-amber-500/10 text-amber-400 border-amber-500/20' :
          active.status === 'launched'    ? 'bg-green-500/10 text-green-400 border-green-500/20' :
                                            'bg-slate-700 text-slate-400 border-slate-600'
        }`}>
          {active.status}
        </span>
      )}
      <button
        onClick={() => setShowNew(true)}
        title="New project"
        className="flex items-center justify-center w-7 h-7 rounded-lg bg-slate-800 border border-slate-700 text-slate-400 hover:text-slate-200 hover:bg-slate-700 transition-colors"
      >
        <Plus className="w-3.5 h-3.5" />
      </button>
      {showNew && (
        <NewProjectModal onClose={() => setShowNew(false)} onCreate={handleCreate} />
      )}
    </div>
  )
}
