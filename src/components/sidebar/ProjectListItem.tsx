'use client'
import { useState, useEffect, useCallback } from 'react'
import { Play, Square, Loader2 } from 'lucide-react'
import { useApp } from '../AppContext'
import type { Project } from '@/lib/projects'

interface Props {
  project: Project
  isActive: boolean
  onSelect: () => void
}

export function ProjectListItem({ project, isActive, onSelect }: Props) {
  const { toast } = useApp()
  const [running, setRunning] = useState(false)
  const [runningCount, setRunningCount] = useState(0)
  const [unreadCount, setUnreadCount] = useState(0)
  const [busy, setBusy] = useState(false)

  const pollStatus = useCallback(async () => {
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(project.slug)}/status`)
      if (res.ok) {
        const data = await res.json()
        setRunning(data.running)
        setRunningCount(data.runningCount)
        setUnreadCount(data.unreadCount ?? 0)
      }
    } catch { /* ignore */ }
  }, [project.slug])

  useEffect(() => {
    pollStatus()
    const id = setInterval(pollStatus, 5000)
    return () => clearInterval(id)
  }, [pollStatus])

  async function handleStart(e: React.MouseEvent) {
    e.stopPropagation()
    setBusy(true)
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(project.slug)}/start`, { method: 'POST' })
      if (res.ok) {
        toast(`Started ${project.name}`)
        onSelect() // switch to this project's Command Centre
        setTimeout(pollStatus, 1500)
      } else {
        toast('Failed to start', 'error' as never)
      }
    } catch {
      toast('Failed to start', 'error' as never)
    } finally {
      setBusy(false)
    }
  }

  async function handleStop(e: React.MouseEvent) {
    e.stopPropagation()
    setBusy(true)
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(project.slug)}/stop`, { method: 'POST' })
      if (res.ok) {
        toast(`Stopped ${project.name}`)
        setTimeout(pollStatus, 1000)
      } else {
        toast('Failed to stop', 'error' as never)
      }
    } catch {
      toast('Failed to stop', 'error' as never)
    } finally {
      setBusy(false)
    }
  }

  return (
    <button
      onClick={onSelect}
      title={project.name}
      className={`w-full flex items-center gap-2 px-3 py-2 rounded text-left transition-colors group ${
        isActive
          ? 'bg-blue-600/20 text-slate-200 border border-blue-500/30'
          : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
      }`}
    >
      {/* Online indicator */}
      <span
        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
          running ? 'bg-green-400 animate-pulse' : 'bg-slate-600'
        }`}
        title={running ? `${runningCount} agent${runningCount !== 1 ? 's' : ''} running` : 'Idle'}
      />

      {/* Project name */}
      <span className="flex-1 text-xs truncate">{project.name}</span>

      {/* Unread messages badge */}
      {unreadCount > 0 && !isActive && (
        <span className="shrink-0 min-w-[16px] h-4 px-1 rounded-full bg-blue-600 text-white text-[10px] font-bold flex items-center justify-center leading-none">
          {unreadCount > 99 ? '99+' : unreadCount}
        </span>
      )}

      {/* Start / Stop button */}
      <span
        className="shrink-0 opacity-0 group-hover:opacity-100 transition-opacity"
        onClick={running ? handleStop : handleStart}
      >
        {busy ? (
          <Loader2 className="w-3 h-3 animate-spin text-slate-500" />
        ) : running ? (
          <Square className="w-3 h-3 text-red-400 hover:text-red-300" />
        ) : (
          <Play className="w-3 h-3 text-green-500 hover:text-green-400" />
        )}
      </span>
    </button>
  )
}
