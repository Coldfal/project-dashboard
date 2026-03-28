'use client'
import { ExternalLink, FileEdit } from 'lucide-react'
import { useApp } from '../AppContext'
import { useEffect, useState } from 'react'

interface QuickLink {
  label: string
  url: string
}

function parseLinks(content: string): QuickLink[] {
  const lines = content.split('\n')
  const links: QuickLink[] = []
  for (const line of lines) {
    const mdLink = line.match(/\[(.+?)\]\((https?:\/\/[^\s)]+)\)/)
    if (mdLink) {
      links.push({ label: mdLink[1], url: mdLink[2] })
      continue
    }
    const bareUrl = line.match(/(https?:\/\/\S+)/)
    if (bareUrl) {
      links.push({ label: bareUrl[1], url: bareUrl[1] })
    }
  }
  return links
}

export function QuickLinksSection() {
  const { settings, toast } = useApp()
  const [links, setLinks] = useState<QuickLink[]>([])

  useEffect(() => {
    if (!settings?.projectsRoot) return
    fetch(`/api/files/dummy?file=${encodeURIComponent(settings.projectsRoot + '/_shared/resources.md')}`)
      .then(r => r.json())
      .then(data => {
        if (data.content) setLinks(parseLinks(data.content))
      })
      .catch(() => {})
  }, [settings])

  const openInEditor = async () => {
    if (!settings) return
    const filePath = settings.projectsRoot + '/_shared/resources.md'
    await fetch('/api/open-editor', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: filePath, editor: settings.editor }),
    })
  }

  if (links.length === 0) {
    return (
      <div className="space-y-1">
        <p className="text-xs text-slate-500">
          Add links to <code className="text-xs bg-slate-800 px-1 rounded">_shared/resources.md</code>
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-1">
      {links.slice(0, 8).map((l, i) => (
        <div key={i} className="flex items-center gap-1">
          <a
            href={l.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 text-xs text-blue-400 hover:text-blue-300 truncate transition-colors"
          >
            {l.label}
          </a>
          <ExternalLink className="w-3 h-3 text-slate-600 flex-shrink-0" />
        </div>
      ))}
      <button
        onClick={openInEditor}
        className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-300 mt-1 transition-colors"
      >
        <FileEdit className="w-3 h-3" /> Edit in file
      </button>
    </div>
  )
}
