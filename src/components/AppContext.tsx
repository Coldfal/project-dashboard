'use client'
import { createContext, useContext, useState, useCallback, useEffect, ReactNode } from 'react'
import { v4 as uuidv4 } from 'uuid'
import { ToastMessage, ToastType } from './ui/Toast'
import type { Project } from '@/lib/projects'
import type { Settings } from '@/lib/settings'

export type ViewMode = 'gallery' | 'project' | 'command-centre'

interface AppState {
  projects: Project[]
  selectedProject: Project | null
  settings: Settings | null
  sidebarCollapsed: boolean
  commandPaletteOpen: boolean
  toasts: ToastMessage[]
  viewMode: ViewMode
  activeProjectId: string | null
  // Actions
  selectProject: (p: Project | null) => void
  setViewMode: (mode: ViewMode) => void
  setActiveProjectId: (id: string | null) => void
  refreshProjects: () => Promise<void>
  refreshSettings: () => Promise<void>
  updateSettings: (partial: Partial<Settings>) => Promise<void>
  toast: (message: string, type?: ToastType) => void
  dismissToast: (id: string) => void
  setSidebarCollapsed: (v: boolean) => void
  setCommandPaletteOpen: (v: boolean) => void
}

const AppContext = createContext<AppState | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const [projects, setProjects] = useState<Project[]>([])
  const [selectedProject, setSelectedProject] = useState<Project | null>(null)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false)
  const [toasts, setToasts] = useState<ToastMessage[]>([])
  const [viewMode, setViewMode] = useState<ViewMode>('command-centre')
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null)

  const toast = useCallback((message: string, type: ToastType = 'success') => {
    const id = uuidv4()
    setToasts(prev => [...prev, { id, message, type }])
  }, [])

  const dismissToast = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id))
  }, [])

  const refreshProjects = useCallback(async () => {
    try {
      const res = await fetch('/api/projects')
      if (res.ok) setProjects(await res.json())
    } catch {}
  }, [])

  const refreshSettings = useCallback(async () => {
    try {
      const res = await fetch('/api/settings')
      if (res.ok) {
        const s = await res.json()
        setSettings(s)
        setSidebarCollapsed(s.sidebarCollapsed || false)
      }
    } catch {}
  }, [])

  const updateSettings = useCallback(async (partial: Partial<Settings>) => {
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(partial),
      })
      if (res.ok) {
        const s = await res.json()
        setSettings(s)
      }
    } catch {}
  }, [])

  // Keyboard shortcut for command palette
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        setCommandPaletteOpen(v => !v)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  useEffect(() => {
    refreshSettings()
    refreshProjects()
  }, [])

  return (
    <AppContext.Provider
      value={{
        projects,
        selectedProject,
        settings,
        sidebarCollapsed,
        commandPaletteOpen,
        toasts,
        viewMode,
        activeProjectId,
        selectProject: setSelectedProject,
        setViewMode,
        setActiveProjectId,
        refreshProjects,
        refreshSettings,
        updateSettings,
        toast,
        dismissToast,
        setSidebarCollapsed,
        setCommandPaletteOpen,
      }}
    >
      {children}
    </AppContext.Provider>
  )
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used within AppProvider')
  return ctx
}
