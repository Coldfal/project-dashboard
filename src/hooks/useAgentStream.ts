'use client'
import { useState, useEffect, useRef, useCallback } from 'react'
import type { TaskStatus } from '@/lib/db/types'

export interface StreamState {
  lines: string[]
  status: TaskStatus | 'connecting' | 'idle'
  kill: () => Promise<void>
}

export function useAgentStream(taskId: string | null): StreamState {
  const [lines, setLines] = useState<string[]>([])
  const [status, setStatus] = useState<TaskStatus | 'connecting' | 'idle'>('idle')
  const esRef = useRef<EventSource | null>(null)

  const kill = useCallback(async () => {
    if (!taskId) return
    esRef.current?.close()
    esRef.current = null
    await fetch(`/api/command-centre/tasks/${taskId}`, { method: 'DELETE' })
    setStatus('killed')
  }, [taskId])

  useEffect(() => {
    if (!taskId) {
      setLines([])
      setStatus('idle')
      return
    }

    setLines([])
    setStatus('connecting')

    const es = new EventSource(`/api/command-centre/tasks/${taskId}/stream`)
    esRef.current = es

    es.onmessage = (ev) => {
      try {
        const { type, data } = JSON.parse(ev.data) as { type: string; data: string }
        if (type === 'stdout' || type === 'stderr') {
          setLines(prev => [...prev, data])
        } else if (type === 'exit') {
          // exit code arrived, wait for 'done' to set final status
        } else if (type === 'done') {
          setStatus(data as TaskStatus)
          es.close()
          esRef.current = null
        } else if (type === 'start') {
          setStatus('running')
        }
      } catch { /* malformed event */ }
    }

    es.onerror = () => {
      setStatus('error')
      es.close()
      esRef.current = null
    }

    return () => {
      es.close()
      esRef.current = null
    }
  }, [taskId])

  return { lines, status, kill }
}
