'use client'
import { useState, useCallback, useEffect, useRef } from 'react'
import type { Message } from '@/lib/db/types'

export function useAgentChat(projectId?: string | null) {
  const [messages, setMessages] = useState<Message[]>([])
  const [unread, setUnread] = useState(0)
  const [open, setOpen] = useState(false)

  const fetchMessages = useCallback(async () => {
    try {
      const url = projectId
        ? `/api/command-centre/messages?limit=60&projectId=${encodeURIComponent(projectId)}`
        : '/api/command-centre/messages?limit=60'
      const res = await fetch(url)
      if (res.ok) {
        const data = await res.json()
        setMessages(data.messages)
        setUnread(data.unread)
      }
    } catch { /* ignore */ }
  }, [projectId])

  // Reset messages when project changes
  useEffect(() => {
    setMessages([])
    setUnread(0)
  }, [projectId])

  // Poll every 4 seconds
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  useEffect(() => {
    fetchMessages()
    timerRef.current = setInterval(fetchMessages, 4000)
    return () => { if (timerRef.current) clearInterval(timerRef.current) }
  }, [fetchMessages])

  const markAllRead = useCallback(async () => {
    const url = projectId
      ? `/api/command-centre/messages?projectId=${encodeURIComponent(projectId)}`
      : '/api/command-centre/messages'
    await fetch(url, { method: 'PATCH' })
    setUnread(0)
    setMessages(prev => prev.map(m => ({ ...m, read: 1 })))
  }, [projectId])

  const markRead = useCallback(async (id: string) => {
    await fetch(`/api/command-centre/messages/${id}`, { method: 'PATCH' })
    setMessages(prev => prev.map(m => m.id === id ? { ...m, read: 1 } : m))
    setUnread(prev => Math.max(0, prev - 1))
  }, [])

  const openChat = useCallback(() => {
    setOpen(true)
    const url = projectId
      ? `/api/command-centre/messages?projectId=${encodeURIComponent(projectId)}`
      : '/api/command-centre/messages'
    fetch(url, { method: 'PATCH' })
      .then(() => { setUnread(0); setMessages(prev => prev.map(m => ({ ...m, read: 1 }))) })
      .catch(() => {})
  }, [projectId])

  return { messages, unread, open, setOpen, openChat, markRead, markAllRead, refetch: fetchMessages }
}
