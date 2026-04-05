'use client'
import { useState, useRef } from 'react'
import { Plus, Loader2, LayoutGrid, Zap, FolderOpen } from 'lucide-react'
import { useApp } from '@/components/AppContext'
import { useCommandCentre } from '@/hooks/useCommandCentre'
import { useAgentChat } from '@/hooks/useAgentChat'
import { RoomCard } from './RoomCard'
import { RoomDetail } from './RoomDetail'
import { CreateRoomModal } from './CreateRoomModal'
import { AgentChat } from './AgentChat'
import { UsagePanel } from './UsagePanel'
import type { Source } from '@/lib/db/types'

export function CommandCentre() {
  const { activeProjectId } = useApp()
  const {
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
  } = useCommandCentre(activeProjectId)

  const chat = useAgentChat(activeProjectId)
  const [showCreateRoom, setShowCreateRoom] = useState(false)

  // Ref for "open terminal" from chat — we route into the selected room's terminal
  const openTerminalFromChat = (agentId: string, agentName: string, taskId: string | null) => {
    // Find the room that contains this agent and select it
    const room = rooms.find(r => r.agents.some(a => a.id === agentId))
    if (room) {
      selectRoom(room.id)
      // Signal is handled via roomDetail's own openTerminal; we pass task via a side-channel
      pendingTerminalRef.current = { agentId, agentName, taskId }
    }
  }
  const pendingTerminalRef = useRef<{ agentId: string; agentName: string; taskId: string | null } | null>(null)

  // Collect agent-scoped sources from rooms
  const agentSources: Record<string, Source[]> = {}
  if (selectedRoom) {
    for (const agent of selectedRoom.agents) {
      agentSources[agent.id] = [] // populated lazily — handled by SourcesPanel upload callbacks
    }
  }

  return (
    <div className="flex h-full overflow-hidden relative">
      {/* Left — rooms list + grid */}
      <div className={`flex flex-col ${selectedRoom ? 'w-[420px] shrink-0' : 'flex-1'} overflow-hidden transition-all`} style={{ minHeight: 0 }}>
        {/* Top bar */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-slate-900/50 shrink-0 gap-4">
          <div className="flex items-center gap-2 text-slate-400">
            <LayoutGrid className="w-4 h-4" />
            <span className="text-sm font-semibold text-slate-200">Command Centre</span>
            {runningCount > 0 && (
              <span className="flex items-center gap-1 px-2 py-0.5 text-xs rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20">
                <Zap className="w-3 h-3" /> {runningCount} running
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            {activeProjectId && (
              <span className="flex items-center gap-1.5 text-xs text-slate-400 bg-slate-800/60 px-2 py-1 rounded border border-slate-700/50">
                <FolderOpen className="w-3 h-3" /> {activeProjectId}
              </span>
            )}
            <button
              onClick={() => setShowCreateRoom(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg bg-blue-600 text-white hover:bg-blue-500 transition-colors shrink-0"
            >
              <Plus className="w-3.5 h-3.5" /> New Room
            </button>
          </div>
        </div>

        {/* Rooms grid */}
        <div className="flex-1 overflow-y-auto p-4">
          {loading ? (
            <div className="flex items-center justify-center h-32 text-slate-600">
              <Loader2 className="w-5 h-5 animate-spin" />
            </div>
          ) : rooms.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-48 gap-3 text-center">
              <span className="text-4xl">🏗️</span>
              <div>
                <p className="text-slate-300 font-medium">No rooms yet</p>
                <p className="text-slate-600 text-sm mt-1">Rooms are themed workspaces where agents operate.<br />Create one to get started.</p>
              </div>
              <button
                onClick={() => setShowCreateRoom(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg bg-blue-600 text-white hover:bg-blue-500 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" /> Create your first room
              </button>
            </div>
          ) : (
            <div className={`grid gap-3 ${selectedRoom ? 'grid-cols-1' : 'grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'}`}>
              {[...rooms].sort((a, b) => a.name === 'Command Centre' ? -1 : b.name === 'Command Centre' ? 1 : 0).map(room => (
                <RoomCard
                  key={room.id}
                  room={room}
                  isSelected={selectedRoomId === room.id}
                  onClick={() => selectRoom(selectedRoomId === room.id ? null : room.id)}
                  onDelete={room.name !== 'Command Centre' ? () => deleteRoom(room.id) : undefined}
                />
              ))}
            </div>
          )}
        </div>

        {/* Usage stats — collapsible panel at bottom of left column */}
        <UsagePanel />
      </div>

      {/* Right — room detail panel */}
      {selectedRoom && (
        <div className="flex-1 min-w-0 overflow-hidden">
          <RoomDetail
            room={selectedRoom}
            agentSources={agentSources}
            activeProjectId={activeProjectId}
            selectedAgentId={selectedAgentId}
            onSelectAgent={selectAgent}
            onCreateAgent={data => createAgent(selectedRoom.id, data)}
            onDeleteAgent={agentId => deleteAgent(selectedRoom.id, agentId)}
            onToggleAllowTools={(agentId, current) => toggleAllowTools(selectedRoom.id, agentId, current)}
            onToggleRoomAllowTools={(current) => toggleRoomAllowTools(selectedRoom.id, current)}
            onUpdateContext={context_md => updateRoomContext(selectedRoom.id, context_md)}
            onUploadSource={(file, agentId) => uploadSource(selectedRoom.id, agentId, file)}
            onDeleteSource={sourceId => deleteSource(selectedRoom.id, sourceId)}
            onDispatch={(agentId, prompt) => {
              if (!activeProjectId) throw new Error('Select a project first')
              return dispatch(selectedRoom.id, agentId, prompt, activeProjectId)
            }}
            onTaskDone={() => refreshRoom(selectedRoom.id)}
            onClose={() => selectRoom(null)}
          />
        </div>
      )}

      {showCreateRoom && (
        <CreateRoomModal
          onClose={() => setShowCreateRoom(false)}
          onCreate={createRoom}
        />
      )}

      {/* Floating agent comms chat */}
      <AgentChat
        messages={chat.messages}
        unread={chat.unread}
        open={chat.open}
        activeProjectId={activeProjectId}
        runningCount={runningCount}
        onOpen={chat.openChat}
        onClose={() => chat.setOpen(false)}
        onOpenTerminal={openTerminalFromChat}
        onRerunWithPermissions={async (agentId, roomId, projectId, taskId) => {
          // Fetch prior task to get the original prompt, re-dispatch with allow_tools override
          try {
            const res = await fetch(`/api/command-centre/tasks/${taskId}`)
            if (!res.ok) return
            const priorTask = await res.json()
            // Temporarily enable allow_tools for this agent, dispatch, then the toggle persists
            // so user is aware. They can turn it off manually.
            await toggleAllowTools(roomId, agentId, 0) // ensure it's turned ON (0 = currently off → flip to 1)
            const newTaskId = await dispatch(roomId, agentId, priorTask.prompt, projectId)
            const room = rooms.find(r => r.id === roomId)
            const agent = room?.agents.find(a => a.id === agentId)
            if (room && agent) {
              selectRoom(roomId)
              pendingTerminalRef.current = { agentId, agentName: agent.name, taskId: newTaskId }
            }
            await chat.refetch()
          } catch { /* ignore */ }
        }}
        onReply={async (agentId, roomId, projectId, userMessage, refTaskId) => {
          // Build a contextual follow-up prompt that includes the prior exchange
          let followUpPrompt = userMessage
          if (refTaskId) {
            try {
              const res = await fetch(`/api/command-centre/tasks/${refTaskId}`)
              if (res.ok) {
                const priorTask = await res.json()
                const priorOutput = (priorTask.output ?? '')
                  .replace(/\x1b\[[0-9;]*[mGKHF]/g, '') // strip ANSI
                  .replace(/AGENT_SUMMARY:.*$/im, '')     // strip summary marker
                  .trim()
                followUpPrompt =
                  `[CONTINUING PREVIOUS CONVERSATION]\n\nMy previous task was:\n${priorTask.prompt}\n\nMy previous response was:\n${priorOutput.slice(0, 3000)}${priorOutput.length > 3000 ? '\n…[truncated]' : ''}\n\n[USER FOLLOW-UP]\n${userMessage}`
              }
            } catch { /* proceed without prior context */ }
          }

          const taskId = await dispatch(roomId, agentId, followUpPrompt, projectId)

          // Auto-open that room + terminal
          const room = rooms.find(r => r.id === roomId)
          const agent = room?.agents.find(a => a.id === agentId)
          if (room && agent) {
            selectRoom(roomId)
            pendingTerminalRef.current = { agentId, agentName: agent.name, taskId }
          }
          await chat.refetch()
        }}
      />
    </div>
  )
}
