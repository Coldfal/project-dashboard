'use client'
import { useEffect } from 'react'
import { AppProvider, useApp } from '@/components/AppContext'
import { Sidebar } from '@/components/sidebar/Sidebar'
import { ProjectGallery } from '@/components/gallery/ProjectGallery'
import { ProjectDashboard } from '@/components/dashboard/ProjectDashboard'
import { CommandCentre } from '@/components/command-centre/CommandCentre'
import { CommandPalette } from '@/components/CommandPalette'
import { FirstLaunchWizard } from '@/components/FirstLaunchWizard'
import { ToastContainer } from '@/components/ui/Toast'

function AppShell() {
  const {
    selectedProject,
    settings,
    toasts,
    dismissToast,
    refreshSettings,
    viewMode,
  } = useApp()

  useEffect(() => {
    if (!settings) return
    document.documentElement.classList.toggle('light', settings.theme === 'light')
  }, [settings?.theme])

  if (settings && !settings.firstLaunchComplete) {
    return (
      <FirstLaunchWizard
        onComplete={async () => {
          await refreshSettings()
        }}
      />
    )
  }

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      <Sidebar />

      <main className="flex-1 min-w-0 overflow-hidden flex flex-col">
        {viewMode === 'command-centre' ? (
          <CommandCentre />
        ) : selectedProject ? (
          <ProjectDashboard />
        ) : (
          <ProjectGallery />
        )}
      </main>

      <CommandPalette />
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  )
}

export default function Home() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  )
}
