import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import { SETTINGS_FILE, APP_DATA_DIR } from './constants'

export interface Settings {
  theme: 'dark' | 'light'
  editor: 'code' | 'cursor' | string
  projectsRoot: string
  sidebarCollapsed: boolean
  sidebarSections: Record<string, boolean>
  firstLaunchComplete: boolean
  appKey: string              // auto-generated, used for all encryption
  githubClientId?: string
  excludedProjects?: string[] // slugs hidden from gallery
}

const DEFAULT_SETTINGS: Omit<Settings, 'appKey'> = {
  theme: 'dark',
  editor: 'code',
  projectsRoot: 'D:/projects',
  sidebarCollapsed: false,
  sidebarSections: {
    github: true,
    secrets: true,
    envVars: true,
    azure: true,
    quickLinks: true,
    sshKeys: true,
  },
  firstLaunchComplete: false,
  excludedProjects: [],
}

export function readSettings(): Settings {
  try {
    fs.mkdirSync(APP_DATA_DIR, { recursive: true })
    if (!fs.existsSync(SETTINGS_FILE)) {
      const fresh = { ...DEFAULT_SETTINGS, appKey: crypto.randomBytes(32).toString('hex') }
      fs.writeFileSync(SETTINGS_FILE, JSON.stringify(fresh, null, 2))
      return fresh
    }
    const raw = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf-8'))
    // Ensure appKey exists (migration for existing installs)
    if (!raw.appKey) {
      raw.appKey = crypto.randomBytes(32).toString('hex')
      fs.writeFileSync(SETTINGS_FILE, JSON.stringify(raw, null, 2))
    }
    return { ...DEFAULT_SETTINGS, ...raw }
  } catch {
    return { ...DEFAULT_SETTINGS, appKey: crypto.randomBytes(32).toString('hex') }
  }
}

export function writeSettings(partial: Partial<Settings>): Settings {
  const current = readSettings()
  const updated = { ...current, ...partial }
  fs.mkdirSync(APP_DATA_DIR, { recursive: true })
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(updated, null, 2))
  return updated
}

export function getAppKey(): string {
  return readSettings().appKey
}
