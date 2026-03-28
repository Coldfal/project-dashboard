'use client'
import { useState } from 'react'
import { Code, Folder, ArrowRight, Check, Loader2 } from 'lucide-react'
import { useApp } from './AppContext'

type Step = 'editor' | 'done'

export function FirstLaunchWizard({ onComplete }: { onComplete: () => void }) {
  const { refreshSettings } = useApp()
  const [step, setStep] = useState<Step>('editor')
  const [editor, setEditor] = useState('code')
  const [saving, setSaving] = useState(false)

  const handleEditorStep = async () => {
    setSaving(true)
    try {
      await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ editor, firstLaunchComplete: true }),
      })
      await refreshSettings()
      setStep('done')
    } finally {
      setSaving(false)
    }
  }

  const steps = [
    { id: 'editor', label: 'Editor', icon: <Code className="w-4 h-4" /> },
    { id: 'done', label: 'Ready', icon: <Check className="w-4 h-4" /> },
  ]

  return (
    <div className="fixed inset-0 z-50 bg-slate-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Logo / title */}
        <div className="text-center mb-8">
          <div className="w-12 h-12 rounded-2xl bg-blue-600 flex items-center justify-center mx-auto mb-3">
            <Folder className="w-6 h-6 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-slate-100">Project Dashboard</h1>
          <p className="text-slate-500 text-sm mt-1">Let's set up your command centre</p>
        </div>

        {/* Step indicators */}
        <div className="flex items-center justify-center gap-3 mb-8">
          {steps.map((s, i) => {
            const stepOrder: Step[] = ['editor', 'done']
            const currentIdx = stepOrder.indexOf(step)
            const thisIdx = stepOrder.indexOf(s.id as Step)
            const isDone = thisIdx < currentIdx
            const isCurrent = s.id === step
            return (
              <div key={s.id} className="flex items-center gap-2">
                <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs transition-colors ${
                  isDone ? 'bg-green-500 text-white' :
                  isCurrent ? 'bg-blue-600 text-white' :
                  'bg-slate-800 text-slate-500'
                }`}>
                  {isDone ? <Check className="w-3.5 h-3.5" /> : s.icon}
                </div>
                {i < steps.length - 1 && (
                  <div className={`w-8 h-px ${isDone ? 'bg-green-500' : 'bg-slate-700'}`} />
                )}
              </div>
            )
          })}
        </div>

        {/* Step content */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
          {step === 'editor' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-semibold text-slate-100">Choose Default Editor</h2>
                <p className="text-sm text-slate-500 mt-1">
                  Used when opening projects and files.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { id: 'code', label: 'VS Code', desc: 'code .', emoji: '🔵' },
                  { id: 'cursor', label: 'Cursor', desc: 'cursor .', emoji: '⚡' },
                ].map(e => (
                  <button
                    key={e.id}
                    onClick={() => setEditor(e.id)}
                    className={`p-4 rounded-xl border text-left transition-colors ${
                      editor === e.id
                        ? 'border-blue-500 bg-blue-500/10'
                        : 'border-slate-700 hover:border-slate-500'
                    }`}
                  >
                    <div className="text-xl mb-1">{e.emoji}</div>
                    <div className="text-sm font-medium text-slate-200">{e.label}</div>
                    <div className="text-xs text-slate-500 font-mono">{e.desc}</div>
                  </button>
                ))}
              </div>
              <button
                onClick={handleEditorStep}
                disabled={saving}
                className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 text-white text-sm py-2.5 rounded-lg transition-colors font-medium disabled:opacity-50"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <>Continue <ArrowRight className="w-4 h-4" /></>}
              </button>
            </div>
          )}

          {step === 'done' && (
            <div className="text-center space-y-4 py-4">
              <div className="w-14 h-14 rounded-full bg-green-500/20 flex items-center justify-center mx-auto">
                <Check className="w-7 h-7 text-green-400" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-100">You're all set!</h2>
                <p className="text-sm text-slate-500 mt-1">Your dashboard is ready to use.</p>
              </div>
              <button
                onClick={onComplete}
                className="w-full bg-blue-600 hover:bg-blue-500 text-white text-sm py-2.5 rounded-lg transition-colors font-medium"
              >
                Open Dashboard
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
