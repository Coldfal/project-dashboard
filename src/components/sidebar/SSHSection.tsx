'use client'
import { useState, useEffect } from 'react'
import { Copy, Loader2 } from 'lucide-react'
import { useApp } from '../AppContext'

interface SSHKey {
  name: string
  type: string
  fingerprint: string
  publicKey: string
}

export function SSHSection() {
  const { toast } = useApp()
  const [keys, setKeys] = useState<SSHKey[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/ssh-keys')
      .then(r => r.json())
      .then(data => { if (Array.isArray(data)) setKeys(data) })
      .finally(() => setLoading(false))
  }, [])

  const copyKey = async (publicKey: string) => {
    await navigator.clipboard.writeText(publicKey)
    toast('Public key copied to clipboard', 'info')
  }

  if (loading) {
    return <div className="flex justify-center py-2"><Loader2 className="w-4 h-4 animate-spin text-slate-500" /></div>
  }

  if (keys.length === 0) {
    return <p className="text-xs text-slate-500">No SSH keys found in ~/.ssh/</p>
  }

  return (
    <div className="space-y-1.5">
      {keys.map(k => (
        <div key={k.name} className="bg-slate-800/60 rounded p-2">
          <div className="flex items-start justify-between gap-1">
            <div className="flex-1 min-w-0">
              <div className="text-xs font-medium text-slate-200 truncate">{k.name.replace('.pub', '')}</div>
              <div className="text-xs text-slate-500 font-mono truncate">{k.fingerprint}</div>
              <div className="text-xs text-slate-600 truncate">{k.type}</div>
            </div>
            <button
              onClick={() => copyKey(k.publicKey)}
              className="text-slate-400 hover:text-slate-200 transition-colors p-1 rounded hover:bg-slate-700 flex-shrink-0"
              title="Copy public key"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ))}
    </div>
  )
}
