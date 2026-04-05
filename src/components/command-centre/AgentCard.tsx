'use client'
import { Loader2, Send, Terminal, Trash2, Circle, ShieldCheck, ShieldOff } from 'lucide-react'
import type { Agent } from '@/lib/db/types'

interface Props {
  agent: Agent
  isSelected: boolean
  onSelect: () => void
  onDispatch: () => void
  onViewTerminal: () => void
  onDelete: () => void
  onToggleAllowTools: () => void
}

export function AgentCard({ agent, isSelected, onSelect, onDispatch, onViewTerminal, onDelete, onToggleAllowTools }: Props) {
  const isRunning = agent.status === 'running'
  const isError = agent.status === 'error'
  const allowTools = agent.allow_tools === 1

  return (
    <div
      onClick={onSelect}
      className={`group relative p-3 rounded-lg border cursor-pointer transition-all ${
        isSelected
          ? 'border-blue-500 bg-blue-500/5'
          : 'border-slate-800 bg-slate-900/50 hover:border-slate-700'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {isRunning ? (
            <Loader2 className="w-3 h-3 text-amber-400 animate-spin shrink-0" />
          ) : isError ? (
            <Circle className="w-3 h-3 text-red-400 fill-red-400 shrink-0" />
          ) : (
            <Circle className="w-3 h-3 text-slate-600 shrink-0" />
          )}
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-200 truncate">{agent.name}</p>
            <p className="text-xs text-slate-500 truncate">{agent.role}</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {allowTools && (
            <span title="Auto-approve tools enabled" className="text-green-400">
              <ShieldCheck className="w-3 h-3" />
            </span>
          )}
          <span className={`text-xs px-1.5 py-0.5 rounded border ${
            isRunning ? 'bg-amber-500/10 text-amber-400 border-amber-500/20' :
            isError   ? 'bg-red-500/10 text-red-400 border-red-500/20' :
                        'bg-slate-800 text-slate-500 border-slate-700'
          }`}>
            {agent.status}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-1 mt-2.5 opacity-0 group-hover:opacity-100 transition-opacity">
        <button
          onClick={e => { e.stopPropagation(); onDispatch() }}
          disabled={isRunning}
          title="Dispatch task"
          className="flex items-center gap-1 px-2 py-1 rounded text-xs bg-blue-600/80 text-white hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          <Send className="w-3 h-3" /> Dispatch
        </button>
        <button
          onClick={e => { e.stopPropagation(); onViewTerminal() }}
          title="View terminal"
          className="flex items-center gap-1 px-2 py-1 rounded text-xs bg-slate-700 text-slate-300 hover:bg-slate-600 transition-colors"
        >
          <Terminal className="w-3 h-3" /> Terminal
        </button>
        <button
          onClick={e => { e.stopPropagation(); onToggleAllowTools() }}
          title={allowTools ? 'Auto-approve ON — click to disable' : 'Auto-approve OFF — click to enable tool permissions'}
          className={`flex items-center gap-1 px-2 py-1 rounded text-xs transition-colors ${
            allowTools
              ? 'bg-green-500/10 text-green-400 border border-green-500/20 hover:bg-red-500/10 hover:text-red-400 hover:border-red-500/20'
              : 'bg-slate-700 text-slate-400 hover:bg-green-500/10 hover:text-green-400'
          }`}
        >
          {allowTools ? <ShieldCheck className="w-3 h-3" /> : <ShieldOff className="w-3 h-3" />}
          {allowTools ? 'Auto' : 'Allow?'}
        </button>
        <button
          onClick={e => { e.stopPropagation(); onDelete() }}
          title="Delete agent"
          className="ml-auto p-1 rounded text-slate-600 hover:text-red-400 hover:bg-red-500/10 transition-colors"
        >
          <Trash2 className="w-3 h-3" />
        </button>
      </div>
    </div>
  )
}
