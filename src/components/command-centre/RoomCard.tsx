'use client'
import { Loader2, Trash2, Users } from 'lucide-react'
import type { RoomWithAgents } from '@/hooks/useCommandCentre'

interface Props {
  room: RoomWithAgents
  isSelected: boolean
  onClick: () => void
  onDelete?: () => void
}

const THEME_ICONS: Record<string, string> = {
  default: '🏠', dev: '💻', research: '🔬', marketing: '📣',
  design: '🎨', ops: '⚙️', data: '📊', writing: '✍️', command: '👑',
}

const THEME_COLORS: Record<string, string> = {
  default: 'from-slate-800/60',
  dev: 'from-blue-900/30',
  research: 'from-violet-900/30',
  marketing: 'from-orange-900/30',
  design: 'from-pink-900/30',
  ops: 'from-slate-700/30',
  data: 'from-cyan-900/30',
  writing: 'from-amber-900/30',
  command: 'from-yellow-900/30',
}

export function RoomCard({ room, isSelected, onClick, onDelete }: Props) {
  const runningAgents = room.agents.filter(a => a.status === 'running')
  const totalAgents = room.agents.length
  const isCommandCentre = room.name === 'Command Centre'

  return (
    <div
      onClick={onClick}
      className={`group relative p-4 rounded-xl border cursor-pointer transition-all bg-gradient-to-br ${THEME_COLORS[room.theme] ?? THEME_COLORS.default} to-slate-900/50 ${
        isSelected
          ? 'border-blue-500 shadow-lg shadow-blue-500/10'
          : 'border-slate-800 hover:border-slate-700'
      }`}
    >
      {!isCommandCentre && onDelete && (
        <button
          onClick={e => { e.stopPropagation(); onDelete() }}
          className="absolute top-2 right-2 p-1 rounded opacity-0 group-hover:opacity-100 hover:bg-red-500/10 text-slate-600 hover:text-red-400 transition-all"
        >
          <Trash2 className="w-3 h-3" />
        </button>
      )}
      {isCommandCentre && (
        <span className="absolute top-2 right-2 text-xs px-1.5 py-0.5 rounded bg-yellow-500/10 text-yellow-400 border border-yellow-500/20 font-medium">
          Master
        </span>
      )}

      <div className="flex flex-col gap-3">
        <span className="text-3xl">{THEME_ICONS[room.theme] ?? '🏠'}</span>
        <div>
          <p className="font-semibold text-slate-200 text-sm">{room.name}</p>
          {room.description && (
            <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">{room.description}</p>
          )}
        </div>
        <div className="flex items-center gap-3 text-xs text-slate-500">
          <span className="flex items-center gap-1">
            <Users className="w-3 h-3" />
            {totalAgents} agent{totalAgents !== 1 ? 's' : ''}
          </span>
          {runningAgents.length > 0 && (
            <span className="flex items-center gap-1 text-amber-400">
              <Loader2 className="w-3 h-3 animate-spin" />
              {runningAgents.length} running
            </span>
          )}
        </div>
        {/* Agent status dots */}
        {totalAgents > 0 && (
          <div className="flex gap-1">
            {room.agents.map(a => (
              <span
                key={a.id}
                title={`${a.name}: ${a.status}`}
                className={`w-2 h-2 rounded-full ${
                  a.status === 'running' ? 'bg-amber-400 animate-pulse' :
                  a.status === 'error'   ? 'bg-red-400' :
                                          'bg-slate-600'
                }`}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
