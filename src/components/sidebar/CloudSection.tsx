'use client'
import { useState, useEffect } from 'react'
import { ExternalLink, Settings } from 'lucide-react'
import { PROVIDER_LIST } from '@/lib/constants'
import { Modal } from '../ui/Modal'
import { useApp } from '../AppContext'

interface ProviderConfig {
  id: string
  label: string
  secretIds: string[]
  docsUrl: string
}

export function CloudSection() {
  const { toast } = useApp()
  const [configs, setConfigs] = useState<Record<string, ProviderConfig>>({})
  const [selectedProvider, setSelectedProvider] = useState<typeof PROVIDER_LIST[0] | null>(null)
  const [secrets, setSecrets] = useState<Array<{ id: string; name: string }>>([])

  useEffect(() => {
    fetch('/api/secrets').then(r => r.json()).then(data => {
      if (Array.isArray(data)) setSecrets(data)
    })
    // Load configs from localStorage for simplicity
    try {
      const saved = localStorage.getItem('cloud-configs')
      if (saved) setConfigs(JSON.parse(saved))
    } catch {}
  }, [])

  const saveConfig = (id: string, label: string, secretIds: string[]) => {
    const updated = { ...configs, [id]: { id, label, secretIds, docsUrl: '' } }
    setConfigs(updated)
    localStorage.setItem('cloud-configs', JSON.stringify(updated))
    setSelectedProvider(null)
    toast('Provider configured')
  }

  return (
    <div className="space-y-1.5">
      {PROVIDER_LIST.map(p => {
        const config = configs[p.id]
        const hasCredentials = config?.secretIds?.length > 0
        return (
          <div key={p.id} className="flex items-center justify-between bg-slate-800/60 rounded p-2">
            <div className="flex items-center gap-2">
              <span className="text-sm">{p.icon}</span>
              <div>
                <div className="text-xs font-medium text-slate-300">{p.name}</div>
                {config?.label && (
                  <div className="text-xs text-slate-500">{config.label}</div>
                )}
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <div
                className={`w-1.5 h-1.5 rounded-full ${hasCredentials ? 'bg-green-400' : 'bg-slate-600'}`}
                title={hasCredentials ? 'Configured' : 'Not configured'}
              />
              <button
                onClick={() => setSelectedProvider(p)}
                className="text-slate-500 hover:text-slate-300 p-0.5 rounded hover:bg-slate-700 transition-colors"
                title="Configure"
              >
                <Settings className="w-3 h-3" />
              </button>
            </div>
          </div>
        )
      })}

      {selectedProvider && (
        <ProviderModal
          provider={selectedProvider}
          existing={configs[selectedProvider.id]}
          secrets={secrets}
          onSave={saveConfig}
          onClose={() => setSelectedProvider(null)}
        />
      )}
    </div>
  )
}

function ProviderModal({
  provider, existing, secrets, onSave, onClose,
}: {
  provider: typeof PROVIDER_LIST[0]
  existing?: ProviderConfig
  secrets: Array<{ id: string; name: string }>
  onSave: (id: string, label: string, secretIds: string[]) => void
  onClose: () => void
}) {
  const [label, setLabel] = useState(existing?.label || '')
  const [selectedIds, setSelectedIds] = useState<string[]>(existing?.secretIds || [])

  const toggle = (id: string) => {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    )
  }

  return (
    <Modal open title={`Configure ${provider.name}`} onClose={onClose} size="sm">
      <div className="space-y-3">
        <div>
          <label className="text-xs text-slate-400 mb-1 block">Label (e.g. "personal account")</label>
          <input
            value={label}
            onChange={e => setLabel(e.target.value)}
            placeholder="personal"
            className="w-full bg-slate-800 border border-slate-600 rounded px-3 py-2 text-sm text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
          />
        </div>
        <div>
          <label className="text-xs text-slate-400 mb-1 block">Map secrets from vault</label>
          {secrets.length === 0 ? (
            <p className="text-xs text-slate-500">No secrets in vault yet.</p>
          ) : (
            <div className="space-y-1 max-h-32 overflow-y-auto">
              {secrets.map(s => (
                <label key={s.id} className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(s.id)}
                    onChange={() => toggle(s.id)}
                    className="accent-blue-500"
                  />
                  {s.name}
                </label>
              ))}
            </div>
          )}
        </div>
        <div className="flex gap-2 justify-end pt-1">
          <button onClick={onClose} className="text-xs text-slate-400 hover:text-slate-200 px-3 py-1.5 rounded hover:bg-slate-800">Cancel</button>
          <button onClick={() => onSave(provider.id, label, selectedIds)} className="text-xs bg-blue-600 hover:bg-blue-500 text-white px-3 py-1.5 rounded">Save</button>
        </div>
      </div>
    </Modal>
  )
}
