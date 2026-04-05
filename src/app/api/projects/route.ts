import { NextRequest, NextResponse } from 'next/server'
import path from 'path'
import fs from 'fs'
import { execSync } from 'child_process'
import { readSettings } from '@/lib/settings'
import { scanProjects } from '@/lib/projects'
import { IGNORED_DIRS } from '@/lib/constants'
import { ensureProjectMasterRoom } from '@/lib/db/db'

export async function GET(req: NextRequest) {
  try {
    const settings = readSettings()
    const { searchParams } = new URL(req.url)
    const showExcluded = searchParams.get('showExcluded') === 'true'
    const excluded = settings.excludedProjects || []
    let projects = scanProjects(settings.projectsRoot)
    if (!showExcluded) {
      projects = projects.filter(p => !excluded.includes(p.slug))
    } else {
      projects = projects.map(p => ({ ...p, excluded: excluded.includes(p.slug) }))
    }
    return NextResponse.json(projects)
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { name, description, status, techStack } = body

    if (!name || !/^[a-zA-Z0-9_-]+$/.test(name)) {
      return NextResponse.json({ error: 'Invalid project name' }, { status: 400 })
    }

    const settings = readSettings()
    const projectPath = path.join(settings.projectsRoot, name)

    if (fs.existsSync(projectPath)) {
      return NextResponse.json({ error: 'Project already exists' }, { status: 409 })
    }

    // Create folder
    fs.mkdirSync(projectPath, { recursive: true })

    // Generate PLAN.md from template
    const planContent = `---
description: "${description || ''}"
status: "${status || 'planning'}"
tech: [${(techStack || []).map((t: string) => `"${t}"`).join(', ')}]
created: "${new Date().toISOString().split('T')[0]}"
---

# ${name}

${description || 'Project description here.'}

## Phase 1 — Setup

- [ ] Initial setup
- [ ] Define requirements

## Next Actions

- [ ] First task

## Open Questions

- What is the main goal?

## Key Links

## Progress Log

### ${new Date().toISOString().split('T')[0]}

Project created.
`
    fs.writeFileSync(path.join(projectPath, 'PLAN.md'), planContent)

    // Generate CONTEXT.md stub
    const contextContent = `# ${name} — Context

## Architecture

<!-- Describe the system structure: entry points, key modules, data flow -->

## Active Work

<!-- What is currently in progress or partially implemented -->

## Known Issues

<!-- Bugs, workarounds, and things not to accidentally "fix" -->

## Decisions Log

<!-- Date-stamped: what was decided and why -->
### ${new Date().toISOString().split('T')[0]}
- Project created

## Environment

<!-- Required env vars (names only), port numbers, external services -->
- Port:
- External services:

## Conventions

<!-- Project-specific patterns to follow or avoid -->
`
    fs.writeFileSync(path.join(projectPath, 'CONTEXT.md'), contextContent)

    // Ensure project has a master orchestrator from the start
    ensureProjectMasterRoom(name)

    return NextResponse.json({ success: true, name, path: projectPath })
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
