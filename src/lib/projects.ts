import fs from 'fs'
import path from 'path'
import matter from 'gray-matter'
import { IGNORED_DIRS } from './constants'

export interface ProjectPhaseItem {
  text: string
  completed: boolean
}

export interface ProjectPhase {
  name: string
  items: ProjectPhaseItem[]
}

export interface Project {
  name: string
  slug: string
  path: string
  description: string
  status: string
  phase: string
  techStack: string[]
  keyLinks: string[]
  phases: ProjectPhase[]
  nextActions: ProjectPhaseItem[]
  openQuestions: string[]
  lastUpdated: string
  hasPlan: boolean
  hasContext: boolean
  thumbnail?: string
  progressTotal: number
  progressDone: number
}

export function isProjectDir(dirPath: string): boolean {
  try {
    const stat = fs.statSync(dirPath)
    if (!stat.isDirectory()) return false
    const name = path.basename(dirPath)
    if (name.startsWith('.') || name.startsWith('_')) return false
    if (IGNORED_DIRS.includes(name)) return false
    // Skip files that clearly aren't project dirs
    if (name.includes('.')) return false
    return true
  } catch {
    return false
  }
}

function parseChecklist(lines: string[]): ProjectPhaseItem[] {
  return lines
    .map(line => {
      const match = line.match(/^[-*]\s+\[([ xX])\]\s+(.+)$/)
      if (!match) return null
      return { completed: match[1].toLowerCase() === 'x', text: match[2].trim() }
    })
    .filter(Boolean) as ProjectPhaseItem[]
}

function parsePhases(content: string): ProjectPhase[] {
  const phases: ProjectPhase[] = []
  const lines = content.split('\n')
  let currentPhase: ProjectPhase | null = null

  for (const line of lines) {
    const phaseMatch = line.match(/^###\s+(?:Phase\s+\d+\s*[—–-]\s*)?(.+)$/)
    if (phaseMatch) {
      if (currentPhase) phases.push(currentPhase)
      currentPhase = { name: phaseMatch[1].trim(), items: [] }
      continue
    }
    if (currentPhase) {
      const item = parseChecklist([line])[0]
      if (item) currentPhase.items.push(item)
    }
  }
  if (currentPhase) phases.push(currentPhase)
  return phases
}

function extractSection(content: string, heading: string): string[] {
  const regex = new RegExp(`##\\s+${heading}[\\s\\S]*?(?=\\n##|$)`, 'i')
  const match = content.match(regex)
  if (!match) return []
  return match[0].split('\n').slice(1).filter(l => l.trim())
}

export function parsePlanMd(planPath: string): Partial<Project> {
  try {
    const raw = fs.readFileSync(planPath, 'utf-8')
    const { data, content } = matter(raw)

    const phases = parsePhases(content)
    const nextActionsLines = extractSection(content, 'Next [Aa]ctions?')
    const nextActions = parseChecklist(nextActionsLines)
    const openQuestionsLines = extractSection(content, 'Open [Qq]uestions?')
    const openQuestions = openQuestionsLines
      .filter(l => l.match(/^[-*]\s+/))
      .map(l => l.replace(/^[-*]\s+/, '').trim())

    // Find current phase
    const currentPhase = phases.find(p => p.items.some(i => !i.completed)) || phases[phases.length - 1]
    const phaseName = currentPhase ? currentPhase.name : ''

    // Count overall progress
    const allItems = phases.flatMap(p => p.items)
    const progressTotal = allItems.length
    const progressDone = allItems.filter(i => i.completed).length

    // Extract key links
    const linksSection = extractSection(content, 'Key [Ll]inks?|Links?')
    const keyLinks = linksSection
      .filter(l => l.match(/https?:\/\//))
      .map(l => l.replace(/^[-*]\s+/, '').trim())

    return {
      description: data.description || '',
      status: (data.status || 'planning').toLowerCase().replace(' ', '-'),
      phase: phaseName,
      techStack: Array.isArray(data.tech) ? data.tech : (data.techStack || data.tech_stack || []),
      keyLinks,
      phases,
      nextActions,
      openQuestions,
      progressTotal,
      progressDone,
      hasPlan: true,
    }
  } catch {
    return {
      hasPlan: false,
      phases: [],
      nextActions: [],
      openQuestions: [],
      progressTotal: 0,
      progressDone: 0,
      techStack: [],
      keyLinks: [],
    }
  }
}

export function scanProjects(projectsRoot: string): Project[] {
  try {
    const entries = fs.readdirSync(projectsRoot)
    const projects: Project[] = []

    for (const entry of entries) {
      const fullPath = path.join(projectsRoot, entry)
      if (!isProjectDir(fullPath)) continue

      const planPath = path.join(fullPath, 'PLAN.md')
      const contextPath = path.join(fullPath, 'CONTEXT.md')
      const stat = fs.statSync(fullPath)
      const planData = parsePlanMd(planPath)
      const hasContext = fs.existsSync(contextPath)

      // Check for thumbnail
      const thumbPath = path.join(projectsRoot, '.app-data', 'thumbnails', `${entry}.jpg`)
      const thumbPng = path.join(projectsRoot, '.app-data', 'thumbnails', `${entry}.png`)
      const thumbnail = fs.existsSync(thumbPath) ? `/api/thumbnail/${entry}` :
                        fs.existsSync(thumbPng) ? `/api/thumbnail/${entry}` : undefined

      projects.push({
        name: entry,
        slug: entry,
        path: fullPath,
        description: planData.description || '',
        status: planData.status || 'planning',
        phase: planData.phase || '',
        techStack: planData.techStack || [],
        keyLinks: planData.keyLinks || [],
        phases: planData.phases || [],
        nextActions: planData.nextActions || [],
        openQuestions: planData.openQuestions || [],
        lastUpdated: stat.mtime.toISOString(),
        hasPlan: planData.hasPlan || false,
        hasContext,
        thumbnail,
        progressTotal: planData.progressTotal || 0,
        progressDone: planData.progressDone || 0,
      })
    }

    return projects.sort((a, b) =>
      new Date(b.lastUpdated).getTime() - new Date(a.lastUpdated).getTime()
    )
  } catch {
    return []
  }
}

