import { cn } from '@/lib/utils'
import { STATUS_COLORS, STATUS_LABELS } from '@/lib/constants'

const CATEGORY_COLORS: Record<string, string> = {
  'api-key': 'bg-purple-500/20 text-purple-400 border-purple-500/30',
  token: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
  password: 'bg-red-500/20 text-red-400 border-red-500/30',
  ssh: 'bg-green-500/20 text-green-400 border-green-500/30',
  other: 'bg-slate-500/20 text-slate-400 border-slate-500/30',
}

export function StatusBadge({ status }: { status: string }) {
  const colorClass = STATUS_COLORS[status] || STATUS_COLORS['planning']
  const label = STATUS_LABELS[status] || status
  return (
    <span className={cn('inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border', colorClass)}>
      {label}
    </span>
  )
}

export function CategoryBadge({ category }: { category: string }) {
  const colorClass = CATEGORY_COLORS[category] || CATEGORY_COLORS['other']
  const labels: Record<string, string> = {
    'api-key': 'API Key',
    token: 'Token',
    password: 'Password',
    ssh: 'SSH',
    other: 'Other',
  }
  return (
    <span className={cn('inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border', colorClass)}>
      {labels[category] || category}
    </span>
  )
}

export function TechPill({ tech }: { tech: string }) {
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs bg-slate-700 text-slate-300 border border-slate-600">
      {tech}
    </span>
  )
}
