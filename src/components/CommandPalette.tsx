'use client'
import { useState, useEffect, useRef, useMemo } from 'react'
import { Search, FolderOpen, Settings, Shield, Github, Command } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useApp } from './AppContext'
import { projectColor, projectInitials } from '@/lib/utils'

interface PaletteItem {
  id: string
  label: string
  sublabel?: string
  icon: React.ReactNode
  action: () => void
}

export function CommandPalette() {
  const { commandPaletteOpen, setCommandPaletteOpen, projects, selectProject, toast } = useApp()
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (commandPaletteOpen) {
      setQuery('')
      setSelected(0)
      setTimeout(() => inputRef.current?.focus(), 50)
    }
  }, [commandPaletteOpen])

  const items = useMemo((): PaletteItem[] => {
    const projectItems: PaletteItem[] = projects.map(p => {
      const color = projectColor(p.name)
      const initials = projectInitials(p.name)
      return {
        id: `project-${p.slug}`,
        label: p.name,
        sublabel: p.description,
        icon: (
          <div
            className="w-5 h-5 rounded flex items-center justify-center text-xs font-bold text-white/80"
            style={{ background: `linear-gradient(135deg, ${color}33, ${color}66)` }}
          >
            {initials}
          </div>
        ),
        action: () => {
          selectProject(p)
          setCommandPaletteOpen(false)
        },
      }
    })

    const systemItems: PaletteItem[] = [
      {
        id: 'settings',
        label: 'Open Settings',
        sublabel: 'Configure editor, theme, paths',
        icon: <Settings className="w-4 h-4 text-slate-400" />,
        action: () => {
          toast('Settings are in the sidebar', 'info')
          setCommandPaletteOpen(false)
        },
      },
      {
        id: 'secrets',
        label: 'Open Secrets Vault',
        sublabel: 'Manage encrypted secrets',
        icon: <Shield className="w-4 h-4 text-slate-400" />,
        action: () => {
          toast('Secrets are in the sidebar', 'info')
          setCommandPaletteOpen(false)
        },
      },
    ]

    const all = [...projectItems, ...systemItems]
    if (!query) return all

    const q = query.toLowerCase()
    return all.filter(
      item =>
        item.label.toLowerCase().includes(q) ||
        item.sublabel?.toLowerCase().includes(q)
    )
  }, [projects, query, selectProject, setCommandPaletteOpen, toast])

  useEffect(() => {
    setSelected(0)
  }, [query])

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSelected(i => Math.min(i + 1, items.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSelected(i => Math.max(i - 1, 0))
    } else if (e.key === 'Enter') {
      items[selected]?.action()
    } else if (e.key === 'Escape') {
      setCommandPaletteOpen(false)
    }
  }

  if (!commandPaletteOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[20vh]">
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={() => setCommandPaletteOpen(false)}
      />
      <div className="relative z-10 w-full max-w-lg bg-slate-900 border border-slate-700 rounded-xl shadow-2xl overflow-hidden">
        {/* Search input */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-700">
          <Search className="w-4 h-4 text-slate-500 flex-shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search projects, open settings…"
            className="flex-1 bg-transparent text-slate-200 placeholder:text-slate-500 text-sm focus:outline-none"
          />
          <div className="flex items-center gap-1 text-xs text-slate-600">
            <kbd className="px-1.5 py-0.5 bg-slate-800 rounded border border-slate-700">Esc</kbd>
          </div>
        </div>

        {/* Results */}
        <div className="max-h-80 overflow-y-auto py-2">
          {items.length === 0 ? (
            <div className="px-4 py-6 text-center text-sm text-slate-500">No results</div>
          ) : (
            items.map((item, i) => (
              <button
                key={item.id}
                onClick={item.action}
                className={cn(
                  'w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors',
                  i === selected ? 'bg-slate-800' : 'hover:bg-slate-800/50'
                )}
              >
                <div className="flex-shrink-0">{item.icon}</div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm text-slate-200">{item.label}</div>
                  {item.sublabel && (
                    <div className="text-xs text-slate-500 truncate">{item.sublabel}</div>
                  )}
                </div>
              </button>
            ))
          )}
        </div>

        {/* Footer hint */}
        <div className="px-4 py-2 border-t border-slate-800 flex items-center gap-4 text-xs text-slate-600">
          <span className="flex items-center gap-1"><kbd className="px-1 bg-slate-800 rounded border border-slate-700">↑↓</kbd> navigate</span>
          <span className="flex items-center gap-1"><kbd className="px-1 bg-slate-800 rounded border border-slate-700">↵</kbd> select</span>
        </div>
      </div>
    </div>
  )
}
