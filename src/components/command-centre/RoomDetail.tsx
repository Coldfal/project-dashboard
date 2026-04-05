'use client'
import { useState } from 'react'
import { X, Plus, ChevronDown, ChevronRight, Database, ShieldCheck, ShieldOff, Brain, Zap } from 'lucide-react'
import type { RoomWithAgents } from '@/hooks/useCommandCentre'
import type { Source } from '@/lib/db/types'
import { AgentCard } from './AgentCard'
import { AgentTerminal } from './AgentTerminal'
import { SourcesPanel } from './SourcesPanel'
import { RoomContextEditor } from './RoomContextEditor'
import { DispatchModal } from './DispatchModal'
import { CreateAgentModal } from './CreateAgentModal'
import { OrchestrationPanel } from './OrchestrationPanel'
import { MemoryTab } from './MemoryTab'
import { TriggersPanel } from './TriggersPanel'

interface Props {
  room: RoomWithAgents
  agentSources: Record<string, Source[]>
  activeProjectId: string | null
  selectedAgentId: string | null
  onSelectAgent: (id: string | null) => void
  onCreateAgent: (data: { name: string; role: string; system_prompt: string }) => Promise<void>
  onDeleteAgent: (agentId: string) => Promise<void>
  onToggleAllowTools: (agentId: string, current: number) => Promise<void>
  onToggleRoomAllowTools: (current: number) => Promise<void>
  onUpdateContext: (context_md: string) => Promise<void>
  onUploadSource: (file: File, agentId: string | null) => Promise<void>
  onDeleteSource: (sourceId: string) => Promise<void>
  onDispatch: (agentId: string, prompt: string) => Promise<string>
  onTaskDone: () => void
  onClose: () => void
}

const THEME_ICONS: Record<string, string> = {
  default: '🏠', dev: '💻', research: '🔬', marketing: '📣',
  design: '🎨', ops: '⚙️', data: '📊', writing: '✍️',
}

export function RoomDetail({
  room, agentSources, activeProjectId, selectedAgentId,
  onSelectAgent, onCreateAgent, onDeleteAgent, onToggleAllowTools, onToggleRoomAllowTools,
  onUpdateContext, onUploadSource, onDeleteSource,
  onDispatch, onTaskDone, onClose,
}: Props) {
  const [dispatchAgentId, setDispatchAgentId] = useState<string | null>(null)
  const [terminalTaskId, setTerminalTaskId] = useState<string | null>(null)
  const [terminalAgent, setTerminalAgent] = useState<{ id: string; name: string } | null>(null)
  const [showCreateAgent, setShowCreateAgent] = useState(false)
  const [sourcesOpen, setSourcesOpen] = useState(false)
  const [memoryOpen, setMemoryOpen] = useState(false)
  const [triggersOpen, setTriggersOpen] = useState(false)

  const hasRunningAgent = room.agents.some(a => a.status === 'running')

  const isMasterRoom = room.name === 'Command Centre'
  const dispatchAgent = dispatchAgentId ? room.agents.find(a => a.id === dispatchAgentId) : null

  async function handleDispatch(prompt: string) {
    if (!dispatchAgentId || !activeProjectId) return
    const agentName = dispatchAgent?.name ?? ''
    const agentId = dispatchAgentId
    setDispatchAgentId(null)
    const taskId = await onDispatch(agentId, prompt)
    setTerminalTaskId(taskId)
    setTerminalAgent({ id: agentId, name: agentName })
  }

  async function openTerminal(agentId: string, agentName: string) {
    setTerminalAgent({ id: agentId, name: agentName })
    try {
      const res = await fetch(`/api/command-centre/rooms/${room.id}/agents/${agentId}/tasks?limit=1`)
      if (res.ok) {
        const tasks = await res.json()
        setTerminalTaskId(tasks[0]?.id ?? null)
      } else {
        setTerminalTaskId(null)
      }
    } catch {
      setTerminalTaskId(null)
    }
  }

  return (
    <div className="flex flex-col h-full border-l border-slate-800 bg-slate-950/50 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 shrink-0">
        <div className="flex items-center gap-2">
          <span className="text-xl">{THEME_ICONS[room.theme] ?? '🏠'}</span>
          <div>
            <h2 className="text-sm font-semibold text-slate-200">{room.name}</h2>
            {room.description && <p className="text-xs text-slate-500">{room.description}</p>}
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => onToggleRoomAllowTools(room.allow_tools)}
            title={room.allow_tools === 1 ? 'Auto-approve ON for all agents — click to disable' : 'Enable auto-approve for all agents in this room'}
            className={`flex items-center gap-1 px-2 py-1 rounded text-xs transition-colors ${
              room.allow_tools === 1
                ? 'bg-green-500/10 text-green-400 border border-green-500/20 hover:bg-red-500/10 hover:text-red-400 hover:border-red-500/20'
                : 'bg-slate-800 text-slate-500 border border-slate-700 hover:text-green-400 hover:border-green-500/20'
            }`}
          >
            {room.allow_tools === 1 ? <ShieldCheck className="w-3 h-3" /> : <ShieldOff className="w-3 h-3" />}
            <span>{room.allow_tools === 1 ? 'Auto-approve ON' : 'Auto-approve'}</span>
          </button>
          <button onClick={onClose} className="p-1 rounded hover:bg-slate-800 text-slate-500 hover:text-slate-300 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {/* Terminal */}
        {terminalAgent && (
          <div className="p-3 border-b border-slate-800 shrink-0">
            <div className="h-72">
              <AgentTerminal
                taskId={terminalTaskId}
                agentName={terminalAgent.name}
                onDone={onTaskDone}
                onClose={() => { setTerminalAgent(null); setTerminalTaskId(null) }}
              />
            </div>
            {isMasterRoom && terminalTaskId && (
              <div className="mt-2">
                <OrchestrationPanel
                  taskId={terminalTaskId}
                  onStepClick={(stepTaskId, agentName) => {
                    setTerminalTaskId(stepTaskId)
                    setTerminalAgent({ id: '', name: agentName })
                  }}
                />
              </div>
            )}
          </div>
        )}

        <div className="p-4 space-y-5">
          {/* Agents */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wide">Agents</h3>
              {!isMasterRoom && (
                <button
                  onClick={() => setShowCreateAgent(true)}
                  className="flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300 transition-colors"
                >
                  <Plus className="w-3 h-3" /> Add
                </button>
              )}
            </div>
            {room.agents.length === 0 && (
              <p className="text-xs text-slate-600 py-2">No agents yet. Add one to get started.</p>
            )}
            <div className="space-y-2">
              {room.agents.map(agent => (
                <AgentCard
                  key={agent.id}
                  agent={agent}
                  isSelected={selectedAgentId === agent.id}
                  onSelect={() => onSelectAgent(agent.id)}
                  onDispatch={() => setDispatchAgentId(agent.id)}
                  onViewTerminal={() => openTerminal(agent.id, agent.name)}
                  onDelete={() => onDeleteAgent(agent.id)}
                  onToggleAllowTools={() => onToggleAllowTools(agent.id, agent.allow_tools)}
                />
              ))}
            </div>
          </div>

          {/* Sources */}
          <div>
            <button
              onClick={() => setSourcesOpen(v => !v)}
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2 hover:text-slate-300 transition-colors"
            >
              <Database className="w-3 h-3" />
              Sources
              {sourcesOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
              <span className="text-slate-600 font-normal normal-case">
                ({(room.sources ?? []).length + Object.values(agentSources).flat().length})
              </span>
            </button>
            {sourcesOpen && (
              <SourcesPanel
                roomId={room.id}
                roomSources={room.sources ?? []}
                agentId={selectedAgentId}
                agentSources={selectedAgentId ? (agentSources[selectedAgentId] ?? []) : []}
                onUpload={onUploadSource}
                onDelete={onDeleteSource}
              />
            )}
          </div>

          {/* Memory */}
          <div>
            <button
              onClick={() => setMemoryOpen(v => !v)}
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2 hover:text-slate-300 transition-colors"
            >
              <Brain className="w-3 h-3" />
              Memory
              {memoryOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
            </button>
            {memoryOpen && (
              <MemoryTab roomId={room.id} hasRunningAgent={hasRunningAgent} />
            )}
          </div>

          {/* Triggers */}
          <div>
            <button
              onClick={() => setTriggersOpen(v => !v)}
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2 hover:text-slate-300 transition-colors"
            >
              <Zap className="w-3 h-3" />
              Triggers
              {triggersOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
            </button>
            {triggersOpen && (
              <TriggersPanel
                roomId={room.id}
                agents={room.agents}
                onRunTrigger={(taskId, agentName) => {
                  setTerminalTaskId(taskId)
                  setTerminalAgent({ id: '', name: agentName })
                }}
              />
            )}
          </div>

          {/* Room context — hidden for Command Centre */}
          {!isMasterRoom && (
            <RoomContextEditor
              roomId={room.id}
              initialValue={room.context_md}
              onSave={onUpdateContext}
            />
          )}
        </div>
      </div>

      {/* Modals */}
      {dispatchAgent && (
        <DispatchModal
          agentName={dispatchAgent.name}
          agentRole={dispatchAgent.role}
          projectId={activeProjectId}
          onDispatch={handleDispatch}
          onClose={() => setDispatchAgentId(null)}
        />
      )}
      {showCreateAgent && (
        <CreateAgentModal
          roomName={room.name}
          onClose={() => setShowCreateAgent(false)}
          onCreate={onCreateAgent}
        />
      )}
    </div>
  )
}
