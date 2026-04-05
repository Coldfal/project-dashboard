import fs from 'fs'
import path from 'path'
import {
  CLAUDE_GLOBAL_MD,
  VERCEL_CONFIG_FILE,
  STRIPE_CONFIG_FILE,
  PROJECTS_ROOT,
} from './constants'
import { readAzureConfig } from './azure'

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Inject or replace a ## section in a CLAUDE.md file.
 * `section` must start with "## Heading".
 */
export function injectSection(filePath: string, section: string): void {
  const headingMatch = section.match(/^(##\s+[^\n]+)/)
  if (!headingMatch) return
  const heading = headingMatch[1]

  let existing = ''
  try { existing = fs.readFileSync(filePath, 'utf-8') } catch { /* new file */ }

  if (existing.includes(heading)) {
    existing = existing.replace(
      new RegExp(escapeRegex(heading) + '[\\s\\S]*?(?=\\n## |\\n---|\\s*$)'),
      section,
    )
  } else {
    existing = (existing.trimEnd() + '\n\n' + section).trimStart()
  }

  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  fs.writeFileSync(filePath, existing.trim() + '\n')
}

/**
 * Remove a ## section from a CLAUDE.md file.
 * `heading` e.g. "## Vercel"
 */
export function removeSection(filePath: string, heading: string): void {
  try {
    let content = fs.readFileSync(filePath, 'utf-8')
    content = content.replace(
      new RegExp('\\n*' + escapeRegex(heading) + '[\\s\\S]*?(?=\\n## |\\n---|\\s*$)'),
      '',
    )
    fs.writeFileSync(filePath, content.trim() + '\n')
  } catch { /* nothing to do */ }
}

/**
 * Sync the developer profile (`.app-data/CLAUDE.md`) into `~/.claude/CLAUDE.md`
 * as a `## Developer Profile` section. Sub-headings are downgraded from ## to ###
 * so the section regex keeps working correctly.
 */
export function syncDeveloperProfile(content: string): void {
  // Strip the top-level # title if present
  const stripped = content.replace(/^#\s+[^\n]+\n/, '').trim()
  // Downgrade ## headings to ### to avoid breaking the section boundary regex
  const body = stripped.replace(/^## /gm, '### ')
  injectSection(CLAUDE_GLOBAL_MD, `## Developer Profile\n\n${body}`)
}

/**
 * Refresh the ## About This File header in ~/.claude/CLAUDE.md.
 * Lists which integrations are currently connected.
 */
export function refreshGlobalHeader(): void {
  const integrations: string[] = []

  try {
    if (fs.existsSync(VERCEL_CONFIG_FILE)) {
      const cfg = JSON.parse(fs.readFileSync(VERCEL_CONFIG_FILE, 'utf-8'))
      if (cfg.connected) integrations.push('Vercel')
    }
  } catch { /* ignore */ }

  try {
    if (fs.existsSync(STRIPE_CONFIG_FILE)) {
      const cfg = JSON.parse(fs.readFileSync(STRIPE_CONFIG_FILE, 'utf-8'))
      if (cfg.connected) integrations.push('Stripe')
    }
  } catch { /* ignore */ }

  try {
    if (readAzureConfig()) integrations.push('Azure')
  } catch { /* ignore */ }

  const configuredLine = integrations.length > 0
    ? `Configured integrations: ${integrations.join(', ')}`
    : `Configured integrations: (none yet)`

  const projectsRootNorm = PROJECTS_ROOT.replace(/\\/g, '/')

  const body = `This file is automatically loaded by Claude Code in every session, regardless of project.
It contains your account integrations and developer profile.

Developer profile: \`${projectsRootNorm}/.app-data/CLAUDE.md\`
Projects root: \`${projectsRootNorm}/\`

${configuredLine}`

  injectSection(CLAUDE_GLOBAL_MD, `## About This File\n\n${body}`)
}

/**
 * Build the ## Shared Access section content for a project CLAUDE.md.
 * Lists currently connected integrations.
 */
export function buildSharedAccessSection(): string {
  const integrations: string[] = []

  try {
    if (fs.existsSync(VERCEL_CONFIG_FILE)) {
      const cfg = JSON.parse(fs.readFileSync(VERCEL_CONFIG_FILE, 'utf-8'))
      if (cfg.connected) integrations.push('Vercel')
    }
  } catch { /* ignore */ }

  try {
    if (fs.existsSync(STRIPE_CONFIG_FILE)) {
      const cfg = JSON.parse(fs.readFileSync(STRIPE_CONFIG_FILE, 'utf-8'))
      if (cfg.connected) integrations.push('Stripe')
    }
  } catch { /* ignore */ }

  try {
    if (readAzureConfig()) integrations.push('Azure')
  } catch { /* ignore */ }

  const projectsRootNorm = PROJECTS_ROOT.replace(/\\/g, '/')
  const integrationsList = integrations.length > 0
    ? integrations.join(', ')
    : '(none yet — connect via dashboard sidebar)'

  return `## Shared Access

Global integrations are configured and available in every Claude Code session via \`~/.claude/CLAUDE.md\`.

Currently connected: ${integrationsList}

For credentials and API tokens, read \`~/.claude/CLAUDE.md\`.
For developer profile and conventions, read \`${projectsRootNorm}/.app-data/CLAUDE.md\`.`
}
