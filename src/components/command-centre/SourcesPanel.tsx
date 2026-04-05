'use client'
import { useRef, useState } from 'react'
import { Upload, Trash2, FileText, File, Loader2 } from 'lucide-react'
import type { Source } from '@/lib/db/types'

interface Props {
  roomId: string
  roomSources: Source[]
  agentId: string | null
  agentSources: Source[]
  onUpload: (file: File, agentId: string | null) => Promise<void>
  onDelete: (sourceId: string) => Promise<void>
}

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}

function SourceRow({ source, onDelete }: { source: Source; onDelete: (id: string) => void }) {
  const isText = /\.(md|txt|ts|tsx|js|jsx|json|py|rs|go|sh|sql|yaml|yml|toml|html|css)$/i.test(source.original_name)
  return (
    <div className="flex items-center justify-between gap-2 py-1.5 group">
      <div className="flex items-center gap-2 min-w-0">
        {isText ? <FileText className="w-3.5 h-3.5 text-blue-400 shrink-0" /> : <File className="w-3.5 h-3.5 text-slate-500 shrink-0" />}
        <span className="text-xs text-slate-300 truncate">{source.original_name}</span>
        <span className="text-xs text-slate-600 shrink-0">{formatBytes(source.size_bytes)}</span>
      </div>
      <button
        onClick={() => onDelete(source.id)}
        className="p-1 rounded opacity-0 group-hover:opacity-100 hover:bg-red-500/10 text-red-400 transition-all"
      >
        <Trash2 className="w-3 h-3" />
      </button>
    </div>
  )
}

function DropZone({ onUpload, label }: { onUpload: (file: File) => Promise<void>; label: string }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [dragging, setDragging] = useState(false)

  async function handleFile(file: File) {
    setUploading(true)
    try { await onUpload(file) } finally { setUploading(false) }
  }

  return (
    <div
      onDragOver={e => { e.preventDefault(); setDragging(true) }}
      onDragLeave={() => setDragging(false)}
      onDrop={e => { e.preventDefault(); setDragging(false); const f = e.dataTransfer.files[0]; if (f) handleFile(f) }}
      onClick={() => inputRef.current?.click()}
      className={`flex items-center justify-center gap-2 p-2 rounded border border-dashed text-xs cursor-pointer transition-colors ${
        dragging ? 'border-blue-500 bg-blue-500/10 text-blue-300' : 'border-slate-700 text-slate-600 hover:border-slate-600 hover:text-slate-400'
      }`}
    >
      <input ref={inputRef} type="file" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f) }} />
      {uploading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
      {uploading ? 'Uploading…' : label}
    </div>
  )
}

export function SourcesPanel({ roomId, roomSources, agentId, agentSources, onUpload, onDelete }: Props) {
  return (
    <div className="space-y-3">
      {/* Room-level sources */}
      <div>
        <p className="text-xs font-medium text-slate-500 mb-1.5">Room sources</p>
        {roomSources.length === 0 && <p className="text-xs text-slate-700 mb-1">No room sources yet</p>}
        {roomSources.map(s => <SourceRow key={s.id} source={s} onDelete={onDelete} />)}
        <DropZone onUpload={f => onUpload(f, null)} label="Drop file or click to upload to room" />
      </div>

      {/* Agent-level sources */}
      {agentId && (
        <div>
          <p className="text-xs font-medium text-slate-500 mb-1.5">Agent sources</p>
          {agentSources.length === 0 && <p className="text-xs text-slate-700 mb-1">No agent sources yet</p>}
          {agentSources.map(s => <SourceRow key={s.id} source={s} onDelete={onDelete} />)}
          <DropZone onUpload={f => onUpload(f, agentId)} label="Drop file or click to upload to agent" />
        </div>
      )}
    </div>
  )
}
