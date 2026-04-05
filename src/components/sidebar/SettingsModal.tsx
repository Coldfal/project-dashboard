'use client'
import { X } from 'lucide-react'
import { GitHubSection } from './GitHubSection'
import { SecretsSection } from './SecretsSection'
import { SSHSection } from './SSHSection'
import { AzureSection } from './AzureSection'
import { VercelSection } from './VercelSection'
import { StripeSection } from './StripeSection'
import { QuickLinksSection } from './QuickLinksSection'
import { SettingsSection } from './SettingsSection'

interface Props {
  open: boolean
  onClose: () => void
}

interface SectionBlockProps {
  title: string
  children: React.ReactNode
}

function SectionBlock({ title, children }: SectionBlockProps) {
  return (
    <div className="border-b border-slate-800 last:border-0 pb-6 mb-6 last:mb-0 last:pb-0">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">{title}</h3>
      {children}
    </div>
  )
}

export function SettingsModal({ open, onClose }: Props) {
  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-12 p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-50 w-full max-w-2xl bg-slate-900 border border-slate-700 rounded-xl shadow-2xl flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-700 shrink-0">
          <h2 className="text-base font-semibold text-slate-100">Settings</h2>
          <button
            onClick={onClose}
            className="text-slate-500 hover:text-slate-300 transition-colors p-1 rounded hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable content */}
        <div className="overflow-y-auto flex-1 p-5">
          <SectionBlock title="General">
            <SettingsSection />
          </SectionBlock>

          <SectionBlock title="GitHub">
            <GitHubSection />
          </SectionBlock>

          <SectionBlock title="Secrets Vault">
            <SecretsSection />
          </SectionBlock>

          <SectionBlock title="SSH Keys">
            <SSHSection />
          </SectionBlock>

          <SectionBlock title="Azure Key Vault">
            <AzureSection />
          </SectionBlock>

          <SectionBlock title="Vercel">
            <VercelSection />
          </SectionBlock>

          <SectionBlock title="Stripe">
            <StripeSection />
          </SectionBlock>

          <SectionBlock title="Quick Links">
            <QuickLinksSection />
          </SectionBlock>
        </div>
      </div>
    </div>
  )
}
