'use client'
import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'

interface ProgressBarProps {
  value: number   // 0–100
  className?: string
  color?: string
  animate?: boolean
}

export function ProgressBar({ value, className, color = 'bg-blue-500', animate = true }: ProgressBarProps) {
  const [width, setWidth] = useState(0)

  useEffect(() => {
    if (animate) {
      const t = setTimeout(() => setWidth(value), 100)
      return () => clearTimeout(t)
    } else {
      setWidth(value)
    }
  }, [value, animate])

  return (
    <div className={cn('w-full bg-slate-700 rounded-full h-1.5 overflow-hidden', className)}>
      <div
        className={cn('h-full rounded-full transition-all duration-300 ease-out', color)}
        style={{ width: `${width}%` }}
      />
    </div>
  )
}
