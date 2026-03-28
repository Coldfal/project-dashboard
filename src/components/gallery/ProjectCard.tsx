'use client'
import { useState } from 'react'
import { FolderOpen, Terminal, Edit3, EyeOff } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatDate, projectInitials } from '@/lib/utils'
import { projectColor } from '@/lib/utils'
import { StatusBadge, TechPill } from '../ui/Badge'
import { ProgressBar } from '../ui/ProgressBar'
import type { Project } from '@/lib/projects'

interface ProjectCardProps {
  project: Project
  onClick: () => void
  onOpenEditor: () => void
  onOpenTerminal: () => void
  onExclude?: () => void
}

export function ProjectCard({ project, onClick, onOpenEditor, onOpenTerminal, onExclude }: ProjectCardProps) {
  const [hovered, setHovered] = useState(false)
  const progress = project.progressTotal > 0
    ? Math.round((project.progressDone / project.progressTotal) * 100)
    : 0

  const color = projectColor(project.name)
  const initials = projectInitials(project.name)

  return (
    <div
      className={cn(
        'relative bg-slate-800 border border-slate-700/50 rounded-xl overflow-hidden cursor-pointer transition-all duration-200',
        hovered && 'border-slate-500/50 shadow-lg shadow-black/20 -translate-y-0.5'
      )}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={onClick}
    >
      {/* Thumbnail */}
      <div className="relative h-28 overflow-hidden">
        {project.thumbnail ? (
          <img
            src={project.thumbnail}
            alt={project.name}
            className="w-full h-full object-cover"
          />
        ) : (
          <div
            className="w-full h-full flex items-center justify-center"
            style={{ background: `linear-gradient(135deg, ${color}33, ${color}66)` }}
          >
            <span
              className="text-3xl font-bold text-white/80 select-none"
              style={{ textShadow: '0 1px 3px rgba(0,0,0,0.3)' }}
            >
              {initials}
            </span>
          </div>
        )}

        {/* Hover actions overlay */}
        <div
          className={cn(
            'absolute inset-0 bg-black/60 flex items-center justify-center gap-2 transition-opacity duration-150',
            hovered ? 'opacity-100' : 'opacity-0'
          )}
        >
          <button
            onClick={e => { e.stopPropagation(); onClick() }}
            className="flex items-center gap-1.5 text-xs bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 rounded-lg backdrop-blur-sm transition-colors"
            title="Open project"
          >
            <FolderOpen className="w-3.5 h-3.5" /> Open
          </button>
          <button
            onClick={e => { e.stopPropagation(); onOpenEditor() }}
            className="p-1.5 bg-white/10 hover:bg-white/20 text-white rounded-lg backdrop-blur-sm transition-colors"
            title="Open in editor"
          >
            <Edit3 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={e => { e.stopPropagation(); onOpenTerminal() }}
            className="p-1.5 bg-white/10 hover:bg-white/20 text-white rounded-lg backdrop-blur-sm transition-colors"
            title="Open terminal"
          >
            <Terminal className="w-3.5 h-3.5" />
          </button>
          {onExclude && (
            <button
              onClick={e => { e.stopPropagation(); onExclude() }}
              className="p-1.5 bg-white/10 hover:bg-red-500/40 text-white/70 hover:text-white rounded-lg backdrop-blur-sm transition-colors"
              title="Hide from gallery"
            >
              <EyeOff className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Card body */}
      <div className="p-4 space-y-2.5">
        {/* Name + status */}
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-semibold text-slate-100 text-sm leading-tight truncate">{project.name}</h3>
          <StatusBadge status={project.status} />
        </div>

        {/* Description */}
        {project.description && (
          <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">{project.description}</p>
        )}

        {/* Phase */}
        {project.phase && (
          <p className="text-xs text-slate-500 truncate">{project.phase}</p>
        )}

        {/* Progress */}
        {project.progressTotal > 0 && (
          <div className="space-y-1">
            <div className="flex justify-between text-xs text-slate-500">
              <span>Progress</span>
              <span>{project.progressDone}/{project.progressTotal}</span>
            </div>
            <ProgressBar value={progress} />
          </div>
        )}

        {/* Tech stack */}
        {project.techStack.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {project.techStack.slice(0, 4).map(t => (
              <TechPill key={t} tech={t} />
            ))}
            {project.techStack.length > 4 && (
              <span className="text-xs text-slate-500">+{project.techStack.length - 4}</span>
            )}
          </div>
        )}

        {/* Last updated */}
        <div className="text-xs text-slate-600">{formatDate(project.lastUpdated)}</div>
      </div>
    </div>
  )
}

// List view variant
export function ProjectListRow({ project, onClick, onOpenEditor, onOpenTerminal, onExclude }: ProjectCardProps) {
  const progress = project.progressTotal > 0
    ? Math.round((project.progressDone / project.progressTotal) * 100)
    : 0
  const color = projectColor(project.name)
  const initials = projectInitials(project.name)

  return (
    <div
      className="flex items-center gap-4 bg-slate-800 border border-slate-700/50 rounded-lg px-4 py-3 hover:border-slate-500/50 transition-all duration-150 cursor-pointer group"
      onClick={onClick}
    >
      {/* Avatar */}
      <div
        className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 text-xs font-bold text-white/80"
        style={{ background: `linear-gradient(135deg, ${color}33, ${color}66)` }}
      >
        {initials}
      </div>

      {/* Name + desc */}
      <div className="flex-1 min-w-0">
        <div className="font-medium text-sm text-slate-200 truncate">{project.name}</div>
        {project.description && (
          <div className="text-xs text-slate-500 truncate">{project.description}</div>
        )}
      </div>

      {/* Status */}
      <StatusBadge status={project.status} />

      {/* Progress */}
      {project.progressTotal > 0 && (
        <div className="w-24 hidden sm:block">
          <ProgressBar value={progress} />
        </div>
      )}

      {/* Tech */}
      <div className="hidden md:flex gap-1">
        {project.techStack.slice(0, 3).map(t => (
          <TechPill key={t} tech={t} />
        ))}
      </div>

      {/* Date */}
      <div className="text-xs text-slate-600 hidden lg:block">{formatDate(project.lastUpdated)}</div>

      {/* Actions */}
      <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
        <button
          onClick={e => { e.stopPropagation(); onOpenEditor() }}
          className="p-1.5 text-slate-500 hover:text-slate-200 rounded hover:bg-slate-700 transition-colors"
          title="Open in editor"
        >
          <Edit3 className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={e => { e.stopPropagation(); onOpenTerminal() }}
          className="p-1.5 text-slate-500 hover:text-slate-200 rounded hover:bg-slate-700 transition-colors"
          title="Open terminal"
        >
          <Terminal className="w-3.5 h-3.5" />
        </button>
        {onExclude && (
          <button
            onClick={e => { e.stopPropagation(); onExclude() }}
            className="p-1.5 text-slate-500 hover:text-red-400 rounded hover:bg-slate-700 transition-colors"
            title="Hide from gallery"
          >
            <EyeOff className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  )
}
