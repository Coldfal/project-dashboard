'use client'
import { useEffect, useRef, useState } from 'react'
import { Loader2, CheckCircle2, XCircle, Clock, Minus, ChevronDown, ChevronRight, Crown, HelpCircle, Sparkles } from 'lucide-react'
import type { OrchestrationPlan, OrchestrationStep, StepStatus } from '@/lib/db/types'

interface Props {
  taskId: string
  onStepClick?: (taskId: string, agentName: string) => void
}

interface PlanData {
  plan: OrchestrationPlan
  steps: OrchestrationStep[]
}

function StatusIcon({ status }: { status: StepStatus }) {
  switch (status) {
    case 'pending':  return <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
    case 'running':  return <Loader2 className="w-3.5 h-3.5 text-amber-400 animate-spin shrink-0" />
    case 'done':     return <CheckCircle2 className="w-3.5 h-3.5 text-green-400 shrink-0" />
    case 'error':    return <XCircle className="w-3.5 h-3.5 text-red-400 shrink-0" />
    case 'skipped':  return <Minus className="w-3.5 h-3.5 text-slate-600 shrink-0" />
    case 'waiting':  return <HelpCircle className="w-3.5 h-3.5 text-orange-400 shrink-0" />
  }
}

const STATUS_TEXT: Record<StepStatus, string> = {
  pending: 'Pending', running: 'Running', done: 'Done', error: 'Error', skipped: 'Skipped', waiting: 'Needs you',
}

const STATUS_ROW: Record<StepStatus, string> = {
  running: 'border-amber-500/25 bg-amber-500/5',
  done:    'border-green-500/20 bg-green-500/5',
  error:   'border-red-500/20 bg-red-500/5',
  skipped: 'border-slate-700/20 bg-slate-800/20',
  pending: 'border-slate-700/20 bg-slate-800/10',
  waiting: 'border-orange-500/30 bg-orange-500/5',
}

const STATUS_NAME: Record<StepStatus, string> = {
  running: 'text-amber-300', done: 'text-green-300', error: 'text-red-300',
  skipped: 'text-slate-600 line-through', pending: 'text-slate-400', waiting: 'text-orange-300',
}

function cleanOutput(s: string) { return s.replace(/\x1b\[[0-9;]*[mGKHF]/g, '').trim() }

function extractSnippet(output: string): string {
  const clean = cleanOutput(output)
  if (!clean) return ''
  const m = clean.match(/AGENT_SUMMARY:\s*(.+?)(?:\n|$)/i)
  if (m?.[1]?.trim()) return m[1].trim()
  const lines = clean.split('\n').filter(l => l.trim())
  const last = lines.at(-1) ?? ''
  return last.length > 200 ? last.slice(0, 200) + '…' : last
}

function PlanBadge({ status }: { status: string }) {
  if (status === 'running') return (
    <span className="flex items-center gap-1 text-amber-400 text-xs">
      <Loader2 className="w-3 h-3 animate-spin" /> Running
    </span>
  )
  if (status === 'done') return (
    <span className="flex items-center gap-1 text-green-400 text-xs">
      <CheckCircle2 className="w-3 h-3" /> Complete
    </span>
  )
  if (status === 'error') return (
    <span className="flex items-center gap-1 text-red-400 text-xs">
      <XCircle className="w-3 h-3" /> Error
    </span>
  )
  return null
}

export function OrchestrationPanel({ taskId, onStepClick }: Props) {
  const [data, setData] = useState<PlanData | null>(null)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [stepOutputs, setStepOutputs] = useState<Record<string, string>>({})
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  async function fetchPlan() {
    try {
      const res = await fetch(`/api/command-centre/orchestrations?taskId=${encodeURIComponent(taskId)}`)
      if (!res.ok) return
      const json = await res.json()
      if (!json) return
      setData(json as PlanData)

      // Fetch outputs for completed steps
      const needOutputs = (json.steps as OrchestrationStep[]).filter(
        s => s.task_id && (s.status === 'done' || s.status === 'error')
      )
      const outputs: Record<string, string> = {}
      await Promise.all(needOutputs.map(async step => {
        try {
          const r = await fetch(`/api/command-centre/tasks/${step.task_id}`)
          if (r.ok) { const t = await r.json(); outputs[step.id] = t.output ?? '' }
        } catch { /* ignore */ }
      }))
      if (Object.keys(outputs).length > 0) setStepOutputs(prev => ({ ...prev, ...outputs }))
    } catch { /* ignore */ }
  }

  useEffect(() => {
    fetchPlan()
    intervalRef.current = setInterval(fetchPlan, 2000)
    return () => { if (intervalRef.current) clearInterval(intervalRef.current) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskId])

  // Stop polling when plan reaches terminal state
  useEffect(() => {
    if (data?.plan.status !== 'running' && intervalRef.current) {
      clearInterval(intervalRef.current)
      intervalRef.current = null
    }
  }, [data?.plan.status])

  if (!data) return null

  const { plan, steps } = data

  // Group steps by round
  const rounds = new Map<number, OrchestrationStep[]>()
  for (const step of steps) {
    const r = step.round ?? 0
    if (!rounds.has(r)) rounds.set(r, [])
    rounds.get(r)!.push(step)
  }
  const roundNumbers = Array.from(rounds.keys()).sort((a, b) => a - b)

  // Count active rounds (rounds that have been dispatched to Master)
  const maxRound = roundNumbers.at(-1) ?? 0
  const isMultiRound = maxRound > 0

  function toggle(id: string) {
    setExpanded(prev => {
      const n = new Set(prev)
      n.has(id) ? n.delete(id) : n.add(id)
      return n
    })
  }

  return (
    <div className="border border-slate-800 rounded-lg bg-slate-900/70 overflow-hidden text-xs">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-slate-800 bg-slate-900/80">
        <div className="flex items-center gap-2">
          <Crown className="w-3.5 h-3.5 text-yellow-500/70 shrink-0" />
          <span className="font-semibold text-slate-300">Orchestration Plan</span>
          <span className="text-slate-500">
            {steps.length} step{steps.length !== 1 ? 's' : ''}
            {isMultiRound && ` · ${maxRound + 1} phase${maxRound > 0 ? 's' : ''}`}
          </span>
          {plan.total_cost_usd > 0 && (
            <span className="text-slate-600 font-mono" title="Estimated total cost">~${plan.total_cost_usd.toFixed(4)}</span>
          )}
        </div>
        <PlanBadge status={plan.status} />
      </div>

      {/* Rounds */}
      <div>
        {roundNumbers.map((roundNum, ri) => {
          const roundSteps = rounds.get(roundNum)!
          const isLastRound = ri === roundNumbers.length - 1
          const roundDone = roundSteps.every(s => s.status === 'done' || s.status === 'error' || s.status === 'skipped')

          return (
            <div key={roundNum}>
              {/* Phase label — only shown in multi-round plans */}
              {isMultiRound && (
                <div className="flex items-center gap-2 px-3 py-1.5 bg-slate-800/40 border-y border-slate-800/60">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Phase {roundNum + 1}
                  </span>
                  {roundDone && !isLastRound && (
                    <span className="text-[10px] text-slate-600">
                      · Master reviewed →
                    </span>
                  )}
                  {roundDone && isLastRound && plan.status === 'running' && (
                    <span className="flex items-center gap-1 text-[10px] text-amber-500/80">
                      <Loader2 className="w-2.5 h-2.5 animate-spin" /> Master reviewing…
                    </span>
                  )}
                </div>
              )}

              {/* Steps in this round */}
              <div className="divide-y divide-slate-800/40">
                {roundSteps.map((step, idx) => {
                  const isProvision = step.step_type === 'provision'
                  const isExpanded = expanded.has(step.id)
                  const output = stepOutputs[step.id] ?? ''
                  const snippet = isProvision ? '' : extractSnippet(output)
                  const canExpand = !isProvision && snippet.length > 0
                  const canClick = !isProvision && !!step.task_id && !!onStepClick

                  // Parse provision spec for display
                  let provisionRoom = ''
                  if (isProvision) {
                    try { provisionRoom = (JSON.parse(step.prompt) as { room?: string }).room ?? '' } catch { /* ignore */ }
                  }

                  const rowStyle = isProvision
                    ? (step.status === 'done' ? 'border-violet-500/20 bg-violet-500/5' :
                       step.status === 'waiting' ? 'border-orange-500/30 bg-orange-500/5' :
                       step.status === 'skipped' ? 'border-slate-700/20 bg-slate-800/20' :
                       'border-violet-700/20 bg-violet-900/5')
                    : STATUS_ROW[step.status]

                  return (
                    <div key={step.id} className={`px-3 py-2 border-l-2 ${rowStyle}`}>
                      <div className="flex items-center gap-2">
                        {/* Icon */}
                        {isProvision
                          ? (step.status === 'done'
                            ? <CheckCircle2 className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                            : step.status === 'waiting'
                              ? <HelpCircle className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                              : step.status === 'skipped'
                                ? <Minus className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                                : <Sparkles className="w-3.5 h-3.5 text-violet-400 shrink-0 animate-pulse" />
                            )
                          : <StatusIcon status={step.status} />
                        }

                        <span className="text-slate-500 w-4 shrink-0 text-right">{idx + 1}.</span>

                        {/* Agent name */}
                        <span className={`flex-1 min-w-0 font-medium truncate ${
                          isProvision
                            ? (step.status === 'done' ? 'text-violet-300' : step.status === 'skipped' ? 'text-slate-600 line-through' : 'text-violet-400')
                            : STATUS_NAME[step.status]
                        }`}>
                          {isProvision ? `+ ${step.agent_name}` : step.agent_name}
                        </span>

                        {/* Status / label */}
                        {isProvision ? (
                          <span className={`shrink-0 text-[10px] font-medium px-1.5 py-0.5 rounded border ${
                            step.status === 'done'    ? 'text-violet-400 bg-violet-500/10 border-violet-500/20' :
                            step.status === 'waiting' ? 'text-orange-400 bg-orange-500/10 border-orange-500/20' :
                            step.status === 'skipped' ? 'text-slate-600 bg-slate-800/40 border-slate-700/20' :
                            'text-violet-500 bg-violet-900/20 border-violet-700/20'
                          }`}>
                            {step.status === 'done' ? '✓ Created' :
                             step.status === 'waiting' ? 'Needs approval' :
                             step.status === 'skipped' ? 'Skipped' :
                             provisionRoom ? `→ ${provisionRoom}` : 'New agent'}
                          </span>
                        ) : (
                          <span className={`shrink-0 ${
                            step.status === 'pending'  ? 'text-slate-600' :
                            step.status === 'running'  ? 'text-amber-500' :
                            step.status === 'done'     ? 'text-green-600' :
                            step.status === 'error'    ? 'text-red-600' :
                            'text-slate-700'
                          }`}>
                            {STATUS_TEXT[step.status]}
                          </span>
                        )}

                        {canClick && (
                          <button
                            onClick={() => onStepClick!(step.task_id!, step.agent_name)}
                            className="text-slate-500 hover:text-blue-400 transition-colors shrink-0 px-1"
                            title="Open terminal for this step"
                          >
                            Terminal
                          </button>
                        )}
                        {canExpand && (
                          <button
                            onClick={() => toggle(step.id)}
                            className="text-slate-600 hover:text-slate-400 transition-colors shrink-0"
                          >
                            {isExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                          </button>
                        )}
                      </div>

                      {isExpanded && snippet && (
                        <div className="mt-1.5 ml-9 text-slate-500 bg-slate-800/50 rounded px-2 py-1.5 font-mono leading-relaxed whitespace-pre-wrap break-words max-h-28 overflow-y-auto">
                          {snippet}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}

        {/* Empty state while Master hasn't returned a plan yet */}
        {steps.length === 0 && (
          <div className="px-3 py-4 text-slate-600 text-center">
            <Loader2 className="w-4 h-4 animate-spin mx-auto mb-1 text-slate-700" />
            Master is analyzing the task…
          </div>
        )}
      </div>
    </div>
  )
}
