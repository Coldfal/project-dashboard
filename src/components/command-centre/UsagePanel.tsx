'use client'
import { useEffect, useState } from 'react'
import { ChevronDown, ChevronRight, BarChart2 } from 'lucide-react'

interface UsageStats {
  totalTokensIn: number
  totalTokensOut: number
  totalCostUsd: number
  taskCount: number
}

function fmt(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`
  return String(n)
}

export function UsagePanel() {
  const [open, setOpen] = useState(false)
  const [stats, setStats] = useState<UsageStats | null>(null)

  useEffect(() => {
    if (!open) return
    fetch('/api/command-centre/usage')
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (d) setStats(d) })
      .catch(() => {})
  }, [open])

  return (
    <div className="border-t border-slate-800 bg-slate-900/50">
      <button
        onClick={() => setOpen(p => !p)}
        className="w-full flex items-center justify-between px-3 py-2 hover:bg-slate-800/50 transition-colors text-xs text-slate-500"
      >
        <span className="flex items-center gap-2">
          <BarChart2 className="w-3.5 h-3.5" />
          Usage
        </span>
        {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
      </button>

      {open && (
        <div className="px-3 pb-3 grid grid-cols-2 gap-1.5 text-xs">
          {stats ? (
            <>
              <Stat label="Tasks" value={String(stats.taskCount)} />
              <Stat label="Est. cost" value={`~$${stats.totalCostUsd.toFixed(4)}`} highlight />
              <Stat label="Tokens in" value={fmt(stats.totalTokensIn)} />
              <Stat label="Tokens out" value={fmt(stats.totalTokensOut)} />
            </>
          ) : (
            <span className="col-span-2 text-slate-600">Loading…</span>
          )}
        </div>
      )}
    </div>
  )
}

function Stat({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="bg-slate-800/50 rounded px-2 py-1.5">
      <div className="text-slate-600 text-[10px] uppercase tracking-wide">{label}</div>
      <div className={`font-mono font-medium ${highlight ? 'text-amber-400' : 'text-slate-300'}`}>{value}</div>
    </div>
  )
}
