import path from 'path'
import os from 'os'

// Resolve projects root: try env var first, then default to D:/projects
export const PROJECTS_ROOT = process.env.PROJECTS_ROOT || path.join('D:', 'projects')
export const APP_DATA_DIR = path.join(PROJECTS_ROOT, '.app-data')
export const THUMBNAILS_DIR = path.join(APP_DATA_DIR, 'thumbnails')
export const SETTINGS_FILE = path.join(APP_DATA_DIR, 'settings.json')
export const SECRETS_FILE = path.join(APP_DATA_DIR, 'secrets.json')
export const GITHUB_FILE = path.join(APP_DATA_DIR, 'github.json')
export const RUN_COMMANDS_DIR = path.join(APP_DATA_DIR, 'run-commands')
export const CLAUDE_MD_FILE = path.join(APP_DATA_DIR, 'CLAUDE.md')
export const ENV_DIR = path.join(APP_DATA_DIR, 'env')
export const DEPLOYMENTS_DIR = path.join(APP_DATA_DIR, 'deployments')
export const ACTIVITY_DIR = path.join(APP_DATA_DIR, 'activity')
export const GIT_CACHE_DIR = path.join(APP_DATA_DIR, 'git-cache')

export const IGNORED_DIRS = [
  '.dashboard',
  '.app-data',
  '.git',
  'node_modules',
  '.next',
  '.DS_Store',
  'Thumbs.db',
]

export const STATUS_LABELS: Record<string, string> = {
  planning: 'Planning',
  'in-progress': 'In progress',
  launched: 'Launched',
  paused: 'Paused',
}

export const STATUS_COLORS: Record<string, string> = {
  planning: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
  'in-progress': 'bg-amber-500/20 text-amber-400 border-amber-500/30',
  launched: 'bg-green-500/20 text-green-400 border-green-500/30',
  paused: 'bg-slate-500/20 text-slate-400 border-slate-500/30',
}

export const PROVIDER_LIST = [
  { id: 'aws', name: 'AWS', icon: '☁️' },
  { id: 'azure', name: 'Azure', icon: '🔷' },
  { id: 'gcp', name: 'GCP', icon: '🌐' },
  { id: 'vercel', name: 'Vercel', icon: '▲' },
  { id: 'supabase', name: 'Supabase', icon: '⚡' },
  { id: 'stripe', name: 'Stripe', icon: '💳' },
  { id: 'github', name: 'GitHub', icon: '🐙' },
  { id: 'cloudflare', name: 'Cloudflare', icon: '🔶' },
  { id: 'railway', name: 'Railway', icon: '🚂' },
  { id: 'planetscale', name: 'PlanetScale', icon: '🌍' },
]
