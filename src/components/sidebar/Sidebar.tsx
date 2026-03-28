'use client'
import { useState, useEffect } from 'react'
import {
  Github, Shield, Key, Cloud, Link, Terminal, Settings,
  ChevronLeft, ChevronRight, ChevronDown, ChevronUp,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useApp } from '../AppContext'
import { GitHubSection } from './GitHubSection'
import { SecretsSection } from './SecretsSection'
import { SSHSection } from './SSHSection'
import { QuickLinksSection } from './QuickLinksSection'
import { AzureSection } from './AzureSection'
import { SettingsSection } from './SettingsSection'

interface SidebarSection {
  id: string
  label: string
  icon: React.ReactNode
  component: React.ReactNode
}

export function Sidebar() {
  const { sidebarCollapsed, setSidebarCollapsed, settings, updateSettings } = useApp()
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    github: true,
    secrets: false,
    ssh: false,
    links: false,
    azure: false,
  })

  const toggleSection = (id: string) => {
    setOpenSections(prev => ({ ...prev, [id]: !prev[id] }))
  }

  const sections: SidebarSection[] = [
    {
      id: 'github',
      label: 'GitHub',
      icon: <Github className="w-4 h-4" />,
      component: <GitHubSection />,
    },
    {
      id: 'secrets',
      label: 'Secrets Vault',
      icon: <Shield className="w-4 h-4" />,
      component: <SecretsSection />,
    },
    {
      id: 'ssh',
      label: 'SSH Keys',
      icon: <Key className="w-4 h-4" />,
      component: <SSHSection />,
    },
    {
      id: 'azure',
      label: 'Azure Key Vault',
      icon: <Cloud className="w-4 h-4" />,
      component: <AzureSection />,
    },
    {
      id: 'links',
      label: 'Quick Links',
      icon: <Link className="w-4 h-4" />,
      component: <QuickLinksSection />,
    },
  ]

  return (
    <aside
      className={cn(
        'flex flex-col h-full bg-slate-900 border-r border-slate-700/50 transition-all duration-200 flex-shrink-0',
        sidebarCollapsed ? 'w-14' : 'w-[260px]'
      )}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-3 border-b border-slate-700/50">
        {!sidebarCollapsed && (
          <span className="text-sm font-semibold text-slate-300 tracking-wide">Dashboard</span>
        )}
        <button
          onClick={() => {
            const next = !sidebarCollapsed
            setSidebarCollapsed(next)
            updateSettings({ sidebarCollapsed: next })
          }}
          className="p-1.5 rounded hover:bg-slate-800 text-slate-500 hover:text-slate-300 transition-colors ml-auto"
          title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {sidebarCollapsed ? (
            <ChevronRight className="w-4 h-4" />
          ) : (
            <ChevronLeft className="w-4 h-4" />
          )}
        </button>
      </div>

      {/* Sections */}
      <div className="flex-1 overflow-y-auto py-2">
        {sections.map(section => (
          <div key={section.id} className="border-b border-slate-800/50 last:border-0">
            <button
              onClick={() => !sidebarCollapsed && toggleSection(section.id)}
              className={cn(
                'w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-medium text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 transition-colors',
                sidebarCollapsed && 'justify-center'
              )}
              title={sidebarCollapsed ? section.label : undefined}
            >
              <span className="flex-shrink-0">{section.icon}</span>
              {!sidebarCollapsed && (
                <>
                  <span className="flex-1 text-left">{section.label}</span>
                  {openSections[section.id] ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </>
              )}
            </button>
            {!sidebarCollapsed && openSections[section.id] && (
              <div className="px-3 pb-3">{section.component}</div>
            )}
          </div>
        ))}
      </div>

      {/* Settings at bottom */}
      <div className="border-t border-slate-700/50">
        <button
          onClick={() => !sidebarCollapsed && toggleSection('settings')}
          className={cn(
            'w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-medium text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 transition-colors',
            sidebarCollapsed && 'justify-center'
          )}
          title={sidebarCollapsed ? 'Settings' : undefined}
        >
          <Settings className="w-4 h-4 flex-shrink-0" />
          {!sidebarCollapsed && <span className="flex-1 text-left">Settings</span>}
        </button>
        {!sidebarCollapsed && openSections['settings'] && (
          <div className="px-3 pb-3">
            <SettingsSection />
          </div>
        )}
      </div>
    </aside>
  )
}
