'use client'
import { useState } from 'react'
import { Settings, ChevronLeft, ChevronRight, Zap, Boxes } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useApp } from '../AppContext'
import { ProjectListItem } from './ProjectListItem'
import { SettingsModal } from './SettingsModal'

export function Sidebar() {
  const { sidebarCollapsed, setSidebarCollapsed, updateSettings, projects, viewMode, setViewMode, activeProjectId, setActiveProjectId } = useApp()
  const [settingsOpen, setSettingsOpen] = useState(false)

  function selectProject(slug: string) {
    setActiveProjectId(slug)
    setViewMode('command-centre')
  }

  return (
    <>
      <aside
        className={cn(
          'flex flex-col h-full bg-slate-900 border-r border-slate-700/50 transition-all duration-200 flex-shrink-0',
          sidebarCollapsed ? 'w-14' : 'w-[220px]'
        )}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-3 py-3 border-b border-slate-700/50 shrink-0">
          {!sidebarCollapsed && (
            <span className="text-sm font-semibold text-slate-300 tracking-wide">Dashboard</span>
          )}
          <div className={cn('flex items-center gap-1', sidebarCollapsed && 'w-full justify-center')}>
            <button
              onClick={() => setSettingsOpen(true)}
              title="Settings"
              className="p-1.5 rounded hover:bg-slate-800 text-slate-500 hover:text-slate-300 transition-colors"
            >
              <Settings className="w-4 h-4" />
            </button>
            {!sidebarCollapsed && (
              <button
                onClick={() => {
                  const next = !sidebarCollapsed
                  setSidebarCollapsed(next)
                  updateSettings({ sidebarCollapsed: next })
                }}
                className="p-1.5 rounded hover:bg-slate-800 text-slate-500 hover:text-slate-300 transition-colors"
                title="Collapse sidebar"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            )}
            {sidebarCollapsed && (
              <button
                onClick={() => {
                  setSidebarCollapsed(false)
                  updateSettings({ sidebarCollapsed: false })
                }}
                className="p-1.5 rounded hover:bg-slate-800 text-slate-500 hover:text-slate-300 transition-colors"
                title="Expand sidebar"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* View Mode Switcher */}
        {!sidebarCollapsed && (
          <div className="px-2 py-2.5 border-b border-slate-700/50 space-y-1.5">
            <button
              onClick={() => setViewMode('command-centre')}
              className={cn(
                'w-full px-3 py-2 rounded text-xs font-medium transition-colors flex items-center gap-2',
                viewMode === 'command-centre'
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-800/50 text-slate-300 hover:bg-slate-800 hover:text-slate-200'
              )}
            >
              <Zap className="w-3.5 h-3.5" /> Command Centre
            </button>
            <button
              onClick={() => setViewMode('gallery')}
              className={cn(
                'w-full px-3 py-2 rounded text-xs font-medium transition-colors flex items-center gap-2',
                viewMode === 'gallery' || viewMode === 'project'
                  ? 'bg-slate-700 text-white'
                  : 'bg-slate-800/50 text-slate-300 hover:bg-slate-800 hover:text-slate-200'
              )}
            >
              <Boxes className="w-3.5 h-3.5" /> Projects
            </button>
          </div>
        )}

        {/* Project list */}
        <div className="flex-1 overflow-y-auto py-2 px-1.5">
          {!sidebarCollapsed && (
            <>
              {projects.length === 0 ? (
                <p className="text-xs text-slate-600 px-2 py-3 text-center">No projects yet</p>
              ) : (
                <div className="space-y-0.5">
                  {projects.map(project => (
                    <ProjectListItem
                      key={project.slug}
                      project={project}
                      isActive={activeProjectId === project.slug}
                      onSelect={() => selectProject(project.slug)}
                    />
                  ))}
                </div>
              )}
            </>
          )}

          {sidebarCollapsed && (
            <div className="flex flex-col items-center gap-2 py-1">
              {projects.slice(0, 12).map(project => (
                <button
                  key={project.slug}
                  onClick={() => selectProject(project.slug)}
                  title={project.name}
                  className={cn(
                    'w-8 h-8 rounded flex items-center justify-center text-xs font-bold transition-colors',
                    activeProjectId === project.slug
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-800 text-slate-400 hover:bg-slate-700 hover:text-slate-200'
                  )}
                >
                  {project.name.charAt(0).toUpperCase()}
                </button>
              ))}
            </div>
          )}
        </div>
      </aside>

      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </>
  )
}
