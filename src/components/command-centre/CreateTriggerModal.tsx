'use client'
import { useState } from 'react'
import { v4 as uuidv4 } from 'uuid'
import { Modal } from '@/components/ui/Modal'
import type { Agent, Trigger } from '@/lib/db/types'

interface Props {
  roomId: string
  agents: Agent[]
  onCreated: (trigger: Trigger) => void
  onClose: () => void
}

const TEMPLATE_VARS = ['{date}', '{time}', '{datetime}', '{day_of_week}']

const CRON_PRESETS = [
  { label: 'Every minute',  value: '* * * * *' },
  { label: 'Every hour',    value: '0 * * * *' },
  { label: 'Daily 8 AM',    value: '0 8 * * *' },
  { label: 'Daily 9 PM',    value: '0 21 * * *' },
  { label: 'Every Monday',  value: '0 9 * * 1' },
  { label: 'Webhook only',  value: '' },
]

export function CreateTriggerModal({ roomId, agents, onCreated, onClose }: Props) {
  const [name, setName] = useState('')
  const [agentId, setAgentId] = useState(agents[0]?.id ?? '')
  const [promptTemplate, setPromptTemplate] = useState('')
  const [cronExpression, setCronExpression] = useState('')
  const [webhookSecret, setWebhookSecret] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function handleSave() {
    if (!name.trim()) { setError('Name is required'); return }
    if (!agentId) { setError('Select an agent'); return }
    if (!promptTemplate.trim()) { setError('Prompt template is required'); return }

    setSaving(true)
    setError('')
    try {
      const res = await fetch(`/api/command-centre/rooms/${roomId}/triggers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agentId, name: name.trim(), promptTemplate: promptTemplate.trim(), cronExpression, webhookSecret }),
      })
      if (!res.ok) throw new Error((await res.json()).error ?? 'Failed to create trigger')
      const trigger = await res.json()
      onCreated(trigger)
    } catch (e) {
      setError(String(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open onClose={onClose} title="Add Trigger" size="md">
      <div className="space-y-4">
        {/* Name */}
        <div>
          <label className="block text-xs text-slate-400 mb-1">Name</label>
          <input
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="Daily research run"
            className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-blue-500"
          />
        </div>

        {/* Agent */}
        <div>
          <label className="block text-xs text-slate-400 mb-1">Target Agent</label>
          <select
            value={agentId}
            onChange={e => setAgentId(e.target.value)}
            className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded text-sm text-slate-200 focus:outline-none focus:border-blue-500"
          >
            {agents.map(a => (
              <option key={a.id} value={a.id}>{a.name} — {a.role}</option>
            ))}
          </select>
        </div>

        {/* Prompt template */}
        <div>
          <label className="block text-xs text-slate-400 mb-1">
            Prompt Template
            <span className="ml-2 text-slate-600 font-normal">
              {TEMPLATE_VARS.map(v => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setPromptTemplate(p => p + v)}
                  className="mr-1 px-1 rounded bg-slate-700 text-slate-400 hover:text-slate-200 font-mono text-[10px]"
                >
                  {v}
                </button>
              ))}
            </span>
          </label>
          <textarea
            value={promptTemplate}
            onChange={e => setPromptTemplate(e.target.value)}
            rows={4}
            placeholder="Research trending products for {date}. Look at Etsy, TikTok, and Reddit. Output a WORKFLOW_MEMORY: summary of top 5 trends."
            className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-blue-500 resize-none font-mono"
          />
        </div>

        {/* Cron schedule */}
        <div>
          <label className="block text-xs text-slate-400 mb-1">Schedule (cron expression)</label>
          <div className="flex gap-2 mb-2 flex-wrap">
            {CRON_PRESETS.map(p => (
              <button
                key={p.label}
                type="button"
                onClick={() => setCronExpression(p.value)}
                className={`text-[10px] px-2 py-1 rounded border transition-colors ${
                  cronExpression === p.value
                    ? 'bg-blue-500/20 border-blue-500/40 text-blue-300'
                    : 'bg-slate-800 border-slate-700 text-slate-500 hover:text-slate-300'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <input
            value={cronExpression}
            onChange={e => setCronExpression(e.target.value)}
            placeholder="0 8 * * * (or leave blank for webhook-only)"
            className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-blue-500 font-mono"
          />
          {!cronExpression && (
            <p className="text-[10px] text-slate-600 mt-1">No schedule — trigger via webhook only</p>
          )}
        </div>

        {/* Webhook secret */}
        <div>
          <label className="block text-xs text-slate-400 mb-1">Webhook Secret <span className="text-slate-600">(optional)</span></label>
          <div className="flex gap-2">
            <input
              value={webhookSecret}
              onChange={e => setWebhookSecret(e.target.value)}
              placeholder="Leave blank to disable inbound webhook"
              className="flex-1 px-3 py-2 bg-slate-800 border border-slate-700 rounded text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-blue-500 font-mono"
            />
            <button
              type="button"
              onClick={() => setWebhookSecret(uuidv4())}
              className="px-3 py-2 bg-slate-700 hover:bg-slate-600 rounded text-xs text-slate-300 transition-colors whitespace-nowrap"
            >
              Generate
            </button>
          </div>
          {webhookSecret && (
            <p className="text-[10px] text-slate-600 mt-1">
              POST to <code className="text-slate-500">/api/webhooks/[triggerId]</code> with header <code className="text-slate-500">X-Webhook-Secret: {webhookSecret}</code>
            </p>
          )}
        </div>

        {error && <p className="text-xs text-red-400">{error}</p>}

        <div className="flex justify-end gap-2 pt-2">
          <button onClick={onClose} className="px-4 py-2 text-sm text-slate-400 hover:text-slate-200 transition-colors">Cancel</button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-4 py-2 text-sm bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded transition-colors"
          >
            {saving ? 'Creating…' : 'Create Trigger'}
          </button>
        </div>
      </div>
    </Modal>
  )
}
