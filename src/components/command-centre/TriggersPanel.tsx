'use client'
import { useEffect, useState, useCallback } from 'react'
import { Zap, Play, Trash2, Plus, Loader2, CheckCircle2, XCircle, Clock } from 'lucide-react'
import type { Agent, Trigger } from '@/lib/db/types'
import { CreateTriggerModal } from './CreateTriggerModal'

interface Props {
  roomId: string
  agents: Agent[]
  onRunTrigger?: (taskId: string, agentName: string) => void
}

function LastRunBadge({ status }: { status: string | null }) {
  if (!status) return <span className="text-slate-600 text-[10px]">Never run</span>
  if (status === 'running') return (
    <span className="flex items-center gap-1 text-amber-400 text-[10px]">
      <Loader2 className="w-2.5 h-2.5 animate-spin" /> Running
    </span>
  )
  if (status === 'done') return (
    <span className="flex items-center gap-1 text-green-400 text-[10px]">
      <CheckCircle2 className="w-2.5 h-2.5" /> Done
    </span>
  )
  return (
    <span className="flex items-center gap-1 text-red-400 text-[10px]">
      <XCircle className="w-2.5 h-2.5" /> Error
    </span>
  )
}

function timeAgo(ms: number | null): string {
  if (!ms) return ''
  const diff = Date.now() - ms
  if (diff < 60_000) return 'just now'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`
  return `${Math.floor(diff / 86_400_000)}d ago`
}

interface TriggerCardProps {
  trigger: Trigger
  agents: Agent[]
  onToggle: (id: string, enabled: boolean) => void
  onRun: (id: string) => void
  onDelete: (id: string) => void
}

function TriggerCard({ trigger, agents, onToggle, onRun, onDelete }: TriggerCardProps) {
  const [running, setRunning] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const agentName = agents.find(a => a.id === trigger.agent_id)?.name ?? 'Unknown Agent'

  async function handleRun() {
    setRunning(true)
    try { await onRun(trigger.id) } finally { setRunning(false) }
  }

  return (
    <div className={`rounded border text-xs transition-colors ${trigger.enabled ? 'border-slate-700 bg-slate-800/40' : 'border-slate-800 bg-slate-900/40 opacity-60'}`}>
      <div className="px-3 py-2 flex items-start gap-2">
        <Zap className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${trigger.enabled ? 'text-amber-400' : 'text-slate-600'}`} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium text-slate-300 truncate">{trigger.name}</span>
            <div className="flex items-center gap-1 shrink-0">
              {/* Enable toggle */}
              <button
                onClick={() => onToggle(trigger.id, !trigger.enabled)}
                className={`relative w-7 h-4 rounded-full transition-colors ${trigger.enabled ? 'bg-blue-600' : 'bg-slate-700'}`}
                title={trigger.enabled ? 'Disable' : 'Enable'}
              >
                <span className={`absolute top-0.5 w-3 h-3 bg-white rounded-full shadow transition-transform ${trigger.enabled ? 'translate-x-3.5' : 'translate-x-0.5'}`} />
              </button>
              {/* Run now */}
              <button
                onClick={handleRun}
                disabled={running}
                className="p-1 rounded text-slate-500 hover:text-green-400 hover:bg-green-400/10 transition-colors"
                title="Run now"
              >
                {running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
              </button>
              {/* Delete */}
              {confirmDelete ? (
                <span className="flex items-center gap-1">
                  <button onClick={() => onDelete(trigger.id)} className="text-red-400 hover:text-red-300 text-[10px]">Confirm</button>
                  <button onClick={() => setConfirmDelete(false)} className="text-slate-600 hover:text-slate-400 text-[10px]">Cancel</button>
                </span>
              ) : (
                <button
                  onClick={() => setConfirmDelete(true)}
                  className="p-1 rounded text-slate-600 hover:text-red-400 hover:bg-red-400/10 transition-colors"
                  title="Delete"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="mt-1 text-slate-600">
            <span className="text-slate-500">{agentName}</span>
            {trigger.cron_expression ? (
              <span className="ml-2 font-mono bg-slate-700/50 px-1.5 py-0.5 rounded text-[10px] text-slate-400">{trigger.cron_expression}</span>
            ) : (
              <span className="ml-2 text-[10px] text-slate-600">webhook only</span>
            )}
            {trigger.webhook_secret && (
              <span className="ml-2 text-[10px] text-slate-600">· webhook enabled</span>
            )}
          </div>

          <div className="mt-1.5 flex items-center gap-2">
            <LastRunBadge status={trigger.last_run_status} />
            {trigger.last_run_at && (
              <span className="flex items-center gap-1 text-slate-600 text-[10px]">
                <Clock className="w-2.5 h-2.5" /> {timeAgo(trigger.last_run_at)}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export function TriggersPanel({ roomId, agents, onRunTrigger }: Props) {
  const [triggers, setTriggers] = useState<Trigger[]>([])
  const [showCreate, setShowCreate] = useState(false)

  const fetchTriggers = useCallback(() => {
    fetch(`/api/command-centre/rooms/${roomId}/triggers`)
      .then(r => r.ok ? r.json() : [])
      .then(setTriggers)
      .catch(() => {})
  }, [roomId])

  useEffect(() => { fetchTriggers() }, [fetchTriggers])

  async function handleToggle(id: string, enabled: boolean) {
    await fetch(`/api/command-centre/rooms/${roomId}/triggers/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled }),
    })
    fetchTriggers()
  }

  async function handleRun(id: string) {
    const res = await fetch(`/api/command-centre/rooms/${roomId}/triggers/${id}/run`, { method: 'POST' })
    if (!res.ok) return
    const { taskId } = await res.json()
    const agent = agents.find(a => triggers.find(t => t.id === id)?.agent_id === a.id)
    onRunTrigger?.(taskId, agent?.name ?? 'Agent')
    fetchTriggers()
  }

  async function handleDelete(id: string) {
    await fetch(`/api/command-centre/rooms/${roomId}/triggers/${id}`, { method: 'DELETE' })
    fetchTriggers()
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-xs text-slate-400">
          <Zap className="w-3.5 h-3.5 text-amber-400" />
          Triggers
          {triggers.length > 0 && <span className="text-slate-600">({triggers.length})</span>}
        </span>
        <button
          onClick={() => setShowCreate(true)}
          className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-300 transition-colors"
        >
          <Plus className="w-3 h-3" /> Add
        </button>
      </div>

      {triggers.length === 0 ? (
        <div className="text-xs text-slate-600 bg-slate-800/30 rounded px-2.5 py-2 border border-slate-800/50">
          No triggers yet. Add a cron schedule or webhook trigger to automate this room.
        </div>
      ) : (
        <div className="space-y-2">
          {triggers.map(t => (
            <TriggerCard
              key={t.id}
              trigger={t}
              agents={agents}
              onToggle={handleToggle}
              onRun={handleRun}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}

      {showCreate && agents.length > 0 && (
        <CreateTriggerModal
          roomId={roomId}
          agents={agents}
          onCreated={t => { setTriggers(p => [...p, t]); setShowCreate(false) }}
          onClose={() => setShowCreate(false)}
        />
      )}
    </div>
  )
}
