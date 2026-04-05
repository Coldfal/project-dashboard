'use client'
import { useState, useCallback, useEffect, useRef } from 'react'
import type { Room, Agent, Source } from '@/lib/db/types'

export interface RoomWithAgents extends Room {
  agents: Agent[]
  sources: Source[]
}

export function useCommandCentre(projectId?: string | null) {
  const [rooms, setRooms] = useState<RoomWithAgents[]>([])
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null)
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    try {
      const url = projectId
        ? `/api/command-centre/rooms?projectId=${encodeURIComponent(projectId)}`
        : '/api/command-centre/rooms'
      const res = await fetch(url)
      if (res.ok) setRooms(await res.json())
    } catch { /* ignore */ } finally {
      setLoading(false)
    }
  }, [projectId])

  const refreshRoom = useCallback(async (roomId: string) => {
    try {
      const res = await fetch(`/api/command-centre/rooms/${roomId}`)
      if (res.ok) {
        const updated = await res.json()
        setRooms(prev => prev.map(r => r.id === roomId ? updated : r))
      }
    } catch { /* ignore */ }
  }, [])

  useEffect(() => { refresh() }, [refresh])

  // Reset selection when project changes
  useEffect(() => {
    setSelectedRoomId(null)
    setSelectedAgentId(null)
  }, [projectId])

  // Poll running rooms every 3 s so agent status stays in sync after tasks finish
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)
  useEffect(() => {
    const runningRoomIds = rooms
      .filter(r => r.agents.some(a => a.status === 'running'))
      .map(r => r.id)

    if (runningRoomIds.length === 0) {
      if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null }
      return
    }
    if (pollRef.current) return // already polling

    pollRef.current = setInterval(() => {
      runningRoomIds.forEach(id => refreshRoom(id))
    }, 3000)

    return () => {
      if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null }
    }
  }, [rooms, refreshRoom])

  const selectedRoom = rooms.find(r => r.id === selectedRoomId) ?? null
  const selectedAgent = selectedRoom?.agents.find(a => a.id === selectedAgentId) ?? null

  const selectRoom = useCallback((id: string | null) => {
    setSelectedRoomId(id)
    setSelectedAgentId(null)
  }, [])

  const selectAgent = useCallback((id: string | null) => {
    setSelectedAgentId(id)
  }, [])

  const createRoom = useCallback(async (data: { name: string; description?: string; theme?: string }) => {
    const res = await fetch('/api/command-centre/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...data, projectId: projectId ?? undefined }),
    })
    if (!res.ok) throw new Error(await res.text())
    await refresh()
    return res.json()
  }, [refresh])

  const deleteRoom = useCallback(async (roomId: string) => {
    await fetch(`/api/command-centre/rooms/${roomId}`, { method: 'DELETE' })
    if (selectedRoomId === roomId) selectRoom(null)
    await refresh()
  }, [refresh, selectedRoomId, selectRoom])

  const updateRoomContext = useCallback(async (roomId: string, context_md: string) => {
    await fetch(`/api/command-centre/rooms/${roomId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ context_md }),
    })
    await refreshRoom(roomId)
  }, [refreshRoom])

  const createAgent = useCallback(async (roomId: string, data: { name: string; role: string; system_prompt?: string }) => {
    const res = await fetch(`/api/command-centre/rooms/${roomId}/agents`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
    if (!res.ok) throw new Error(await res.text())
    await refreshRoom(roomId)
    return res.json()
  }, [refreshRoom])

  const toggleRoomAllowTools = useCallback(async (roomId: string, current: number) => {
    await fetch(`/api/command-centre/rooms/${roomId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ allow_tools: current === 1 ? 0 : 1 }),
    })
    await refreshRoom(roomId)
  }, [refreshRoom])

  const toggleAllowTools = useCallback(async (roomId: string, agentId: string, current: number) => {
    await fetch(`/api/command-centre/rooms/${roomId}/agents/${agentId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ allow_tools: current === 1 ? 0 : 1 }),
    })
    await refreshRoom(roomId)
  }, [refreshRoom])

  const deleteAgent = useCallback(async (roomId: string, agentId: string) => {
    await fetch(`/api/command-centre/rooms/${roomId}/agents/${agentId}`, { method: 'DELETE' })
    if (selectedAgentId === agentId) setSelectedAgentId(null)
    await refreshRoom(roomId)
  }, [refreshRoom, selectedAgentId])

  const dispatch = useCallback(async (roomId: string, agentId: string, prompt: string, projectId: string): Promise<string> => {
    const res = await fetch(`/api/command-centre/rooms/${roomId}/agents/${agentId}/dispatch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, projectId }),
    })
    if (!res.ok) {
      const err = await res.json()
      throw new Error(err.error ?? 'Dispatch failed')
    }
    const { taskId } = await res.json()
    await refreshRoom(roomId)
    return taskId
  }, [refreshRoom])

  const uploadSource = useCallback(async (roomId: string, agentId: string | null, file: File) => {
    const form = new FormData()
    form.append('file', file)
    const url = agentId
      ? `/api/command-centre/rooms/${roomId}/agents/${agentId}/sources`
      : `/api/command-centre/rooms/${roomId}/sources`
    const res = await fetch(url, { method: 'POST', body: form })
    if (!res.ok) throw new Error(await res.text())
    await refreshRoom(roomId)
  }, [refreshRoom])

  const deleteSource = useCallback(async (roomId: string, sourceId: string) => {
    await fetch(`/api/command-centre/rooms/${roomId}/sources/${sourceId}`, { method: 'DELETE' })
    await refreshRoom(roomId)
  }, [refreshRoom])

  const runningCount = rooms.reduce((n, r) => n + r.agents.filter(a => a.status === 'running').length, 0)

  return {
    rooms, loading,
    selectedRoom, selectedAgent,
    selectedRoomId, selectedAgentId,
    selectRoom, selectAgent,
    createRoom, deleteRoom, updateRoomContext, toggleRoomAllowTools,
    createAgent, deleteAgent, toggleAllowTools,
    dispatch,
    uploadSource, deleteSource,
    refresh, refreshRoom,
    runningCount,
  }
}
