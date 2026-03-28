'use client'
import { useState, useEffect } from 'react'
import {
  Folder, FolderOpen, File, FileText, Image, Code,
  ChevronRight, ChevronDown, Edit3
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useApp } from '../AppContext'

interface FileNode {
  name: string
  path: string
  type: 'file' | 'directory'
  children?: FileNode[]
  ext?: string
}

const CODE_EXTS = new Set(['ts', 'tsx', 'js', 'jsx', 'py', 'go', 'rs', 'java', 'rb', 'php', 'c', 'cpp', 'h', 'cs', 'swift'])
const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'ico'])

function fileIcon(node: FileNode) {
  if (node.type === 'directory') return null
  const ext = node.ext || ''
  if (CODE_EXTS.has(ext)) return <Code className="w-3.5 h-3.5 text-blue-400 flex-shrink-0" />
  if (IMAGE_EXTS.has(ext)) return <Image className="w-3.5 h-3.5 text-green-400 flex-shrink-0" />
  if (ext === 'md') return <FileText className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
  return <File className="w-3.5 h-3.5 text-slate-500 flex-shrink-0" />
}

interface TreeNodeProps {
  node: FileNode
  depth: number
  onSelect: (node: FileNode) => void
  selected: string | null
}

function TreeNode({ node, depth, onSelect, selected }: TreeNodeProps) {
  const [open, setOpen] = useState(depth === 0)
  const isSelected = selected === node.path
  const isDir = node.type === 'directory'

  return (
    <div>
      <div
        className={cn(
          'flex items-center gap-1.5 py-0.5 px-2 rounded cursor-pointer hover:bg-slate-700/50 group transition-colors text-xs',
          isSelected && 'bg-slate-700',
        )}
        style={{ paddingLeft: `${(depth * 12) + 8}px` }}
        onClick={() => {
          if (isDir) setOpen(v => !v)
          else onSelect(node)
        }}
      >
        {isDir ? (
          <>
            {open ? <ChevronDown className="w-3 h-3 text-slate-500 flex-shrink-0" /> : <ChevronRight className="w-3 h-3 text-slate-500 flex-shrink-0" />}
            {open ? <FolderOpen className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" /> : <Folder className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />}
          </>
        ) : (
          <>
            <span className="w-3 flex-shrink-0" />
            {fileIcon(node)}
          </>
        )}
        <span className={cn('truncate', isDir ? 'text-slate-300' : 'text-slate-400')}>{node.name}</span>
      </div>
      {isDir && open && node.children?.map(child => (
        <TreeNode
          key={child.path}
          node={child}
          depth={depth + 1}
          onSelect={onSelect}
          selected={selected}
        />
      ))}
    </div>
  )
}

export function FileTree({ projectSlug }: { projectSlug: string }) {
  const { settings, toast } = useApp()
  const [tree, setTree] = useState<FileNode[]>([])
  const [selected, setSelected] = useState<string | null>(null)
  const [preview, setPreview] = useState<{ content: string; name: string } | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch(`/api/files/${projectSlug}`)
      .then(r => r.json())
      .then(data => { if (data.tree) setTree(data.tree) })
      .finally(() => setLoading(false))
  }, [projectSlug])

  const selectFile = async (node: FileNode) => {
    setSelected(node.path)
    try {
      const res = await fetch(`/api/files/${projectSlug}?file=${encodeURIComponent(node.path)}`)
      const data = await res.json()
      if (data.content !== undefined) {
        setPreview({ content: data.content, name: node.name })
      }
    } catch {
      toast('Could not read file', 'error')
    }
  }

  const openInEditor = async () => {
    if (!selected || !settings) return
    await fetch('/api/open-editor', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: selected, editor: settings.editor }),
    })
    toast(`Opening in ${settings.editor}`)
  }

  if (loading) return <div className="text-xs text-slate-500 p-4">Loading files…</div>

  return (
    <div className="flex gap-4 h-full min-h-0">
      {/* File tree */}
      <div className="w-56 flex-shrink-0 overflow-y-auto border-r border-slate-700/50 pr-2">
        {tree.map(node => (
          <TreeNode key={node.path} node={node} depth={0} onSelect={selectFile} selected={selected} />
        ))}
      </div>

      {/* Preview */}
      <div className="flex-1 min-w-0">
        {preview ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono text-slate-400">{preview.name}</span>
              <button
                onClick={openInEditor}
                className="flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300 transition-colors"
              >
                <Edit3 className="w-3 h-3" /> Open in editor
              </button>
            </div>
            <pre className="bg-slate-900 rounded-lg p-3 text-xs text-slate-300 overflow-auto max-h-96 font-mono leading-relaxed">
              {preview.content}
            </pre>
          </div>
        ) : (
          <div className="flex items-center justify-center h-32 text-xs text-slate-600">
            Select a file to preview
          </div>
        )}
      </div>
    </div>
  )
}
