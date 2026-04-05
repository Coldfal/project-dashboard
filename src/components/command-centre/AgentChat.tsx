'use client'
import { useRef, useEffect, useState, useCallback } from 'react'
import { MessageCircle, X, ChevronDown, Send, Terminal, ShieldCheck, CornerDownLeft, HelpCircle, CheckCircle2, Bot, Loader2 } from 'lucide-react'
import type { Message } from '@/lib/db/types'

const BLOCKED_RE = /\bpermission|approve|grant|auto.?approve|write access|tool call\b/i

interface Props {
  messages: Message[]
  unread: number
  open: boolean
  activeProjectId: string | null
  onOpen: () => void
  onClose: () => void
  onReply: (agentId: string, roomId: string, projectId: string, prompt: string, refTaskId: string | null) => Promise<void>
  onRerunWithPermissions?: (agentId: string, roomId: string, projectId: string, taskId: string) => Promise<void>
  onOpenTerminal?: (agentId: string, agentName: string, taskId: string | null) => void
  runningCount?: number
}

const TYPE_STYLES: Record<string, { dot: string; bubble: string }> = {
  done:            { dot: 'bg-green-400',  bubble: 'border-green-500/20 bg-green-500/5' },
  error:           { dot: 'bg-red-400',    bubble: 'border-red-500/20 bg-red-500/5' },
  user:            { dot: 'bg-blue-400',   bubble: 'border-blue-500/20 bg-blue-500/10' },
  action_required: { dot: 'bg-orange-400', bubble: 'border-orange-500/30 bg-orange-500/5' },
}

function formatTime(ts: number) {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function InlineReply({
  msg,
  activeProjectId,
  onSend,
  onCancel,
}: {
  msg: Message
  activeProjectId: string | null
  onSend: (text: string) => Promise<void>
  onCancel: () => void
}) {
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const ref = useRef<HTMLTextAreaElement>(null)

  useEffect(() => { ref.current?.focus() }, [])

  async function submit() {
    if (!text.trim() || sending) return
    setSending(true)
    try {
      await onSend(text.trim())
      setText('')
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed to send')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="mt-2 pt-2 border-t border-slate-700/60">
      {!activeProjectId && (
        <p className="text-[10px] text-amber-400 mb-1">⚠️ Select a project first</p>
      )}
      <div className="flex items-end gap-1.5">
        <textarea
          ref={ref}
          value={text}
          onChange={e => setText(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); submit() }
            if (e.key === 'Escape') onCancel()
          }}
          disabled={sending || !activeProjectId}
          placeholder={`Tell ${msg.agent_name} what to do next… (Ctrl+Enter to send)`}
          rows={2}
          className="flex-1 resize-none bg-slate-800 border border-slate-600 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 placeholder-slate-600 focus:outline-none focus:border-blue-500 disabled:opacity-50"
        />
        <div className="flex flex-col gap-1 shrink-0">
          <button
            onClick={submit}
            disabled={!text.trim() || sending || !activeProjectId}
            title="Send (Ctrl+Enter)"
            className="p-1.5 rounded-lg bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onCancel}
            title="Cancel (Esc)"
            className="p-1.5 rounded-lg bg-slate-700 text-slate-400 hover:bg-slate-600 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  )
}

/** Card rendered for action_required (HITL) messages */
function HitlCard({ msg, onResolved }: { msg: Message; onResolved: () => void }) {
  const [reply, setReply] = useState('')
  const [sending, setSending] = useState(false)
  const ref = useRef<HTMLTextAreaElement>(null)

  const isResolved = msg.resolved === 1

  async function resolve() {
    if (!reply.trim() || sending) return
    setSending(true)
    try {
      const res = await fetch(`/api/command-centre/messages/${msg.id}/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reply: reply.trim() }),
      })
      if (!res.ok) throw new Error(await res.text())
      onResolved()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed to send')
    } finally {
      setSending(false)
    }
  }

  if (isResolved) {
    return (
      <div className="mt-2 pt-2 border-t border-orange-800/40 flex items-center gap-1.5 text-[11px] text-green-400">
        <CheckCircle2 className="w-3 h-3 shrink-0" />
        <span>Resolved{msg.user_reply ? ` — "${msg.user_reply.slice(0, 60)}${msg.user_reply.length > 60 ? '…' : ''}"` : ''}</span>
      </div>
    )
  }

  async function dismiss() {
    if (sending) return
    setSending(true)
    try {
      const res = await fetch(`/api/command-centre/messages/${msg.id}/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reply: '[Dismissed by user]' }),
      })
      if (!res.ok) throw new Error(await res.text())
      onResolved()
    } catch { /* ignore dismiss errors silently */ } finally {
      setSending(false)
    }
  }

  return (
    <div className="mt-2 pt-2 border-t border-orange-700/40">
      <p className="text-[10px] text-orange-400/80 mb-1.5 font-medium uppercase tracking-wide">Agent is waiting for your reply</p>
      <div className="flex items-end gap-1.5">
        <textarea
          ref={ref}
          value={reply}
          onChange={e => setReply(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); resolve() }
          }}
          disabled={sending}
          placeholder="Type your response… (Ctrl+Enter to send)"
          rows={2}
          className="flex-1 resize-none bg-slate-800 border border-orange-700/50 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 placeholder-slate-600 focus:outline-none focus:border-orange-500 disabled:opacity-50"
        />
        <div className="flex flex-col gap-1 shrink-0">
          <button
            onClick={resolve}
            disabled={!reply.trim() || sending}
            title="Send reply and resume agent (Ctrl+Enter)"
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-orange-600 text-white text-[11px] font-semibold hover:bg-orange-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <Send className="w-3 h-3" />
            {sending ? '…' : 'Send'}
          </button>
          <button
            onClick={dismiss}
            disabled={sending}
            title="Dismiss — agent will be re-dispatched without a reply"
            className="flex items-center justify-center gap-1 px-2.5 py-1 rounded-lg bg-slate-700 text-slate-400 text-[11px] hover:bg-slate-600 hover:text-slate-200 disabled:opacity-40 transition-colors"
          >
            <X className="w-3 h-3" /> Dismiss
          </button>
        </div>
      </div>
    </div>
  )
}

/** Global chat input — sends a freeform message to Master */
function GlobalChatInput({ activeProjectId }: { activeProjectId: string | null }) {
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [lastTaskId, setLastTaskId] = useState<string | null>(null)
  const ref = useRef<HTMLTextAreaElement>(null)

  async function send() {
    if (!text.trim() || sending) return
    setSending(true)
    try {
      const res = await fetch('/api/command-centre/master/dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: text.trim(), projectId: activeProjectId ?? '' }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? 'Dispatch failed')
      setLastTaskId(json.taskId ?? null)
      setText('')
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed to send')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="shrink-0 border-t border-slate-800 px-3 py-2.5 bg-slate-950/60">
      <div className="flex items-center gap-1.5 mb-1.5">
        <Bot className="w-3 h-3 text-slate-500 shrink-0" />
        <span className="text-[10px] text-slate-500 font-medium uppercase tracking-wide">Message Command Centre</span>
        {lastTaskId && (
          <span className="ml-auto text-[10px] text-green-500">✓ Dispatched</span>
        )}
      </div>
      <div className="flex items-end gap-1.5">
        <textarea
          ref={ref}
          value={text}
          onChange={e => { setText(e.target.value); setLastTaskId(null) }}
          onKeyDown={e => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send() }
          }}
          disabled={sending}
          placeholder="Ask anything or start a task… (Ctrl+Enter to send)"
          rows={2}
          className="flex-1 resize-none bg-slate-800/80 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 placeholder-slate-600 focus:outline-none focus:border-blue-500 disabled:opacity-50"
        />
        <button
          onClick={send}
          disabled={!text.trim() || sending}
          title="Send to Command Centre (Ctrl+Enter)"
          className="shrink-0 p-2 rounded-lg bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  )
}

export function AgentChat({
  messages, unread, open, activeProjectId, runningCount = 0,
  onOpen, onClose, onReply, onRerunWithPermissions, onOpenTerminal,
}: Props) {
  const [replyingToId, setReplyingToId] = useState<string | null>(null)
  const [resolvedIds, setResolvedIds] = useState<Set<string>>(new Set())
  const [dismissingAll, setDismissingAll] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (open) setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50)
  }, [messages, open])

  // Close inline reply when panel closes
  useEffect(() => { if (!open) setReplyingToId(null) }, [open])

  const handleReply = useCallback(async (msg: Message, text: string) => {
    if (!activeProjectId) return
    await onReply(msg.agent_id, msg.room_id, activeProjectId, text, msg.task_id)
    setReplyingToId(null)
  }, [activeProjectId, onReply])

  const sorted = [...messages].sort((a, b) => a.created_at - b.created_at)
  const pendingHitlMsgs = messages.filter(m => m.type === 'action_required' && m.resolved === 0 && !resolvedIds.has(m.id))
  const pendingHitl = pendingHitlMsgs.length

  async function dismissAll() {
    if (dismissingAll || pendingHitlMsgs.length === 0) return
    setDismissingAll(true)
    try {
      await Promise.all(pendingHitlMsgs.map(m =>
        fetch(`/api/command-centre/messages/${m.id}/resolve`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reply: '[Dismissed by user]' }),
        }).catch(() => {})
      ))
      setResolvedIds(prev => {
        const n = new Set(prev)
        pendingHitlMsgs.forEach(m => n.add(m.id))
        return n
      })
    } finally {
      setDismissingAll(false)
    }
  }

  return (
    <div className="absolute bottom-4 right-4 z-40 flex flex-col items-end gap-2">
      {open && (
        <div className="w-[440px] max-h-[620px] flex flex-col rounded-xl border border-slate-700 bg-slate-900 shadow-2xl overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-800 bg-slate-950 shrink-0">
            <div className="flex items-center gap-2">
              <MessageCircle className="w-4 h-4 text-slate-400" />
              <span className="text-sm font-semibold text-slate-200">Agent Comms</span>
              <span className="text-xs text-slate-500">{messages.length} messages</span>
              {runningCount > 0 && (
                <span className="flex items-center gap-1 text-xs text-amber-400">
                  <Loader2 className="w-3 h-3 animate-spin" /> {runningCount} running
                </span>
              )}
            </div>
            <div className="flex items-center gap-1">
              {pendingHitl > 0 && (
                <button
                  onClick={dismissAll}
                  disabled={dismissingAll}
                  title="Dismiss all pending requests"
                  className="text-[11px] px-2 py-1 rounded bg-orange-500/10 text-orange-400 border border-orange-500/20 hover:bg-orange-500/20 disabled:opacity-50 transition-colors"
                >
                  {dismissingAll ? 'Clearing…' : `Dismiss all (${pendingHitl})`}
                </button>
              )}
              <button onClick={onClose} className="p-1 rounded hover:bg-slate-800 text-slate-500 hover:text-slate-300 transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-3 space-y-2.5 min-h-0">
            {sorted.length === 0 && (
              <p className="text-xs text-slate-600 text-center py-10">
                No messages yet.<br />Agents post here when tasks complete.
              </p>
            )}

            {sorted.map(msg => {
              const isHitl = msg.type === 'action_required'
              const styles = TYPE_STYLES[msg.type] ?? TYPE_STYLES.done
              const isUser = msg.type === 'user'
              const isReplying = replyingToId === msg.id
              const isBlocked = !isUser && !isHitl && BLOCKED_RE.test(msg.content)
              // Use local resolved state OR the DB resolved flag
              const isResolved = resolvedIds.has(msg.id) || msg.resolved === 1

              return (
                <div
                  key={msg.id}
                  className={`rounded-lg border p-3 text-xs transition-shadow ${styles.bubble} ${msg.read === 0 && !isHitl ? 'ring-1 ring-slate-600/60 ring-offset-1 ring-offset-slate-900' : ''} ${isHitl && !isResolved ? 'ring-1 ring-orange-500/40 ring-offset-1 ring-offset-slate-900' : ''}`}
                >
                  {/* Message header */}
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {isHitl
                        ? <HelpCircle className="w-3 h-3 text-orange-400 shrink-0" />
                        : <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${styles.dot}`} />
                      }
                      <span className="font-semibold text-slate-200 truncate">
                        {isUser ? 'You → ' : ''}{msg.agent_name}
                      </span>
                      {!isUser && <span className="text-slate-600 shrink-0 truncate">{msg.room_name}</span>}
                      {isHitl && !isResolved && (
                        <span className="shrink-0 text-[10px] font-semibold text-orange-400 bg-orange-500/15 border border-orange-500/30 rounded px-1 py-0.5">
                          Needs you
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0 text-slate-600">
                      <span>{formatTime(msg.created_at)}</span>
                      {msg.task_id && onOpenTerminal && !isUser && (
                        <button
                          title="Open terminal for this task"
                          onClick={() => onOpenTerminal(msg.agent_id, msg.agent_name, msg.task_id)}
                          className="p-0.5 rounded hover:bg-slate-700 hover:text-slate-300 transition-colors"
                        >
                          <Terminal className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Message body */}
                  <p className="text-slate-300 leading-relaxed whitespace-pre-wrap break-words">{msg.content}</p>

                  {/* HITL reply section */}
                  {isHitl && (
                    <HitlCard
                      msg={isResolved ? { ...msg, resolved: 1 } : msg}
                      onResolved={() => setResolvedIds(prev => new Set(prev).add(msg.id))}
                    />
                  )}

                  {/* Action row — only for regular agent messages */}
                  {!isUser && !isHitl && (
                    <div className="flex items-center gap-1.5 mt-2 pt-1.5 border-t border-slate-700/40">
                      {/* Reply button */}
                      <button
                        onClick={() => setReplyingToId(isReplying ? null : msg.id)}
                        className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                          isReplying
                            ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                            : 'bg-slate-800 text-slate-400 border border-slate-700 hover:text-slate-200 hover:border-slate-600'
                        }`}
                      >
                        <CornerDownLeft className="w-3 h-3" />
                        {isReplying ? 'Replying…' : 'Reply'}
                      </button>

                      {/* Allow (permission bypass) */}
                      {isBlocked && msg.task_id && onRerunWithPermissions && activeProjectId && (
                        <button
                          title="Re-run with auto-approve enabled"
                          onClick={() => onRerunWithPermissions(msg.agent_id, msg.room_id, activeProjectId, msg.task_id!)}
                          className="flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium bg-green-500/10 text-green-400 border border-green-500/20 hover:bg-green-500/20 transition-colors"
                        >
                          <ShieldCheck className="w-3 h-3" /> Allow & re-run
                        </button>
                      )}
                    </div>
                  )}

                  {/* Inline reply input */}
                  {isReplying && (
                    <InlineReply
                      msg={msg}
                      activeProjectId={activeProjectId}
                      onSend={text => handleReply(msg, text)}
                      onCancel={() => setReplyingToId(null)}
                    />
                  )}
                </div>
              )
            })}

            <div ref={bottomRef} />
          </div>

          {/* Global chat input */}
          <GlobalChatInput activeProjectId={activeProjectId} />
        </div>
      )}

      {/* Toggle button */}
      <button
        onClick={open ? onClose : onOpen}
        className={`relative flex items-center gap-2 px-4 py-2.5 rounded-full border shadow-lg transition-all ${
          pendingHitl > 0
            ? 'bg-orange-950/60 border-orange-700/60 text-orange-200 hover:bg-orange-900/60'
            : runningCount > 0
              ? 'bg-amber-950/40 border-amber-700/50 text-amber-200 hover:bg-amber-900/40'
              : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700 hover:text-slate-100'
        }`}
      >
        {open
          ? <ChevronDown className="w-4 h-4" />
          : pendingHitl > 0
            ? <HelpCircle className="w-4 h-4 text-orange-400" />
            : runningCount > 0
              ? <Loader2 className="w-4 h-4 text-amber-400 animate-spin" />
              : <MessageCircle className="w-4 h-4" />
        }
        <span className="text-sm font-medium">
          {!open && runningCount > 0 && pendingHitl === 0
            ? `${runningCount} running`
            : 'Agent Comms'
          }
        </span>
        {/* Pending HITL badge (orange) */}
        {!open && pendingHitl > 0 && (
          <span className="absolute -top-1.5 -right-1.5 flex items-center justify-center w-5 h-5 rounded-full bg-orange-500 text-white text-[10px] font-bold">
            {pendingHitl > 9 ? '9+' : pendingHitl}
          </span>
        )}
        {/* Regular unread badge (blue) — only show if no HITL pending and not running */}
        {!open && pendingHitl === 0 && runningCount === 0 && unread > 0 && (
          <span className="absolute -top-1.5 -right-1.5 flex items-center justify-center w-5 h-5 rounded-full bg-blue-600 text-white text-[10px] font-bold">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
    </div>
  )
}
