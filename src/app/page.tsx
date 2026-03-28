'use client'
import { useEffect } from 'react'
import { AppProvider, useApp } from '@/components/AppContext'
import { Sidebar } from '@/components/sidebar/Sidebar'
import { ProjectGallery } from '@/components/gallery/ProjectGallery'
import { ProjectDashboard } from '@/components/dashboard/ProjectDashboard'
import { CommandPalette } from '@/components/CommandPalette'
import { FirstLaunchWizard } from '@/components/FirstLaunchWizard'
import { ToastContainer } from '@/components/ui/Toast'

function AppShell() {
  const {
    selectedProject,
    settings,
    toasts,
    dismissToast,
    updateSettings,
    refreshSettings,
  } = useApp()

  // Apply theme class to html element
  useEffect(() => {
    if (!settings) return
    document.documentElement.classList.toggle('light', settings.theme === 'light')
  }, [settings?.theme])

  // Show wizard on first launch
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
      {/* Left sidebar */}
      <Sidebar />

      {/* Main content */}
      <main className="flex-1 min-w-0 overflow-hidden flex flex-col">
        {selectedProject ? <ProjectDashboard /> : <ProjectGallery />}
      </main>

      {/* Command palette */}
      <CommandPalette />

      {/* Toasts */}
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
