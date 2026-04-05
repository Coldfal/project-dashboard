'use client'
import { useState, useEffect } from 'react'
import { Check } from 'lucide-react'

interface Props {
  roomId: string
  initialValue: string
  onSave: (value: string) => Promise<void>
}

export function RoomContextEditor({ roomId, initialValue, onSave }: Props) {
  const [value, setValue] = useState(initialValue)
  const [saved, setSaved] = useState(false)

  // Reset when room changes
  useEffect(() => { setValue(initialValue) }, [roomId, initialValue])

  async function handleBlur() {
    if (value === initialValue) return
    await onSave(value)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  return (
    <div className="relative">
      <div className="flex items-center justify-between mb-1">
        <label className="text-xs font-medium text-slate-500">Room context</label>
        {saved && (
          <span className="flex items-center gap-1 text-xs text-green-400">
            <Check className="w-3 h-3" /> Saved
          </span>
        )}
      </div>
      <textarea
        value={value}
        onChange={e => setValue(e.target.value)}
        onBlur={handleBlur}
        placeholder="Describe this room's purpose, goals, conventions… (Markdown)"
        rows={5}
        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-300 placeholder-slate-600 focus:outline-none focus:border-blue-500 resize-none font-mono"
      />
    </div>
  )
}
