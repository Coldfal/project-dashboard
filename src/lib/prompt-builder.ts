import fs from 'fs'
import path from 'path'
import { getAgent, getRoom, getSourcesByRoom, getAllAgents, getAgentsByProject, getRooms } from '@/lib/db/db'
import { PROJECTS_ROOT } from '@/lib/constants'
import { readMemory } from '@/lib/memory'
import { readSettings } from '@/lib/settings'

const TEXT_EXTENSIONS = new Set([
  '.md', '.txt', '.ts', '.tsx', '.js', '.jsx', '.json', '.py', '.rb', '.go',
  '.rs', '.java', '.c', '.cpp', '.h', '.css', '.html', '.xml', '.yaml', '.yml',
  '.toml', '.env', '.sh', '.bash', '.ps1', '.sql', '.graphql', '.prisma',
])

function isTextFile(filePath: string): boolean {
  return TEXT_EXTENSIONS.has(path.extname(filePath).toLowerCase())
}

function readSourceContent(storedPath: string, originalName: string): string {
  try {
    if (isTextFile(storedPath)) {
      const content = fs.readFileSync(storedPath, 'utf-8')
      return `=== SOURCE: ${originalName} ===\n${content}`
    }
    return `=== SOURCE: ${originalName} (binary file, path: ${storedPath}) ===`
  } catch {
    return `=== SOURCE: ${originalName} (could not read file) ===`
  }
}

function readProjectClaude(projectPath: string): string {
  const claudePath = path.join(projectPath, 'CLAUDE.md')
  try {
    if (fs.existsSync(claudePath)) return fs.readFileSync(claudePath, 'utf-8')
  } catch { /* ignore */ }
  return ''
}

export interface BuildPromptInput {
  agentId: string
  roomId: string
  projectId: string   // project slug
  userPrompt: string
}

export interface BuiltPrompt {
  fullPrompt: string
  agentName: string
}

export function buildContextPrompt(input: BuildPromptInput): BuiltPrompt {
  const agent = getAgent(input.agentId)
  if (!agent) throw new Error(`Agent ${input.agentId} not found`)

  const room = getRoom(input.roomId)
  if (!room) throw new Error(`Room ${input.roomId} not found`)

  const projectPath = path.join(PROJECTS_ROOT, input.projectId)
  const claudeMd = readProjectClaude(projectPath)

  // Room-level sources (agent_id IS NULL) + agent-scoped sources
  const roomSources = getSourcesByRoom(input.roomId, null)
  const agentSources = getSourcesByRoom(input.roomId, input.agentId)
  const allSources = [...roomSources, ...agentSources]

  const sourceBlocks = allSources.map(s => readSourceContent(s.stored_path, s.original_name))

  const parts: string[] = []

  parts.push(`# AGENT IDENTITY\nYou are ${agent.name} — ${agent.role}.`)
  if (agent.system_prompt.trim()) {
    parts.push(agent.system_prompt.trim())
  }

  if (claudeMd.trim()) {
    parts.push(`# PROJECT CONTEXT\nProject: ${input.projectId}\n\n${claudeMd.trim()}`)
  } else {
    parts.push(`# PROJECT CONTEXT\nProject: ${input.projectId}\nWorking directory: ${projectPath}`)
  }

  if (room.context_md.trim()) {
    parts.push(`# ROOM CONTEXT (${room.name})\n${room.context_md.trim()}`)
  }

  // Inject persistent workflow memory for orchestrator agents
  if (agent.role.toLowerCase().includes('orchestrat')) {
    const memory = readMemory(input.roomId)
    if (memory.trim()) {
      parts.push(`## WORKFLOW MEMORY\n\n${memory.trim()}`)
    }
  }

  if (sourceBlocks.length > 0) {
    parts.push(`# ATTACHED SOURCES\n\n${sourceBlocks.join('\n\n')}`)
  }

  parts.push(`# TASK\n${input.userPrompt.trim()}`)

  if (agent.role.toLowerCase().includes('orchestrat')) {
    // Checkpoint prompts ([ORCHESTRATION CHECKPOINT...]) already contain their own instructions
    // embedded in the userPrompt. Don't add the roster/instructions again — just let the prompt through.
    const isCheckpoint = input.userPrompt.trimStart().startsWith('[ORCHESTRATION CHECKPOINT')

    if (!isCheckpoint) {
      // Initial planning dispatch — inject agent roster + format instructions
      // Use project-scoped agents when projectId is set; fall back to all agents for global rooms
      const allAgents = input.projectId ? getAgentsByProject(input.projectId) : getAllAgents()
      const allRooms = getRooms()
      const roomMap = new Map(allRooms.map(r => [r.id, r.name]))
      const delegateAgents = allAgents.filter(a => a.id !== agent.id && !a.role.toLowerCase().includes('orchestrat'))

      const rosterRows = delegateAgents.map(a => `| ${a.name} | ${a.role} | ${roomMap.get(a.room_id) ?? 'Unknown'} |`).join('\n')
      const rosterTable = delegateAgents.length > 0
        ? `| Agent | Role | Room |\n|-------|------|------|\n${rosterRows}`
        : '_(No agents available yet — create agents in other rooms first.)_'

      parts.push(`# AVAILABLE AGENTS

You have the following specialized agents available to delegate tasks to:

${rosterTable}`)

      const autoProvision = readSettings().autoProvisionAgents ?? false

      parts.push(`# ORCHESTRATION INSTRUCTIONS
Your role is to analyze the user's request, break it into focused sub-tasks, and assign each to the most suitable agent.

Important: you will be called again after each phase of work completes so you can review results and decide next steps. You do NOT need to plan everything upfront — plan only the first logical phase, then adapt once you see results.

At the END of your response, output your plan using this EXACT format:

ORCHESTRATION_PLAN:
\`\`\`json
[
  {
    "id": "1",
    "agent": "AgentName",
    "prompt": "Detailed, self-contained task description for this agent...",
    "depends_on": []
  },
  {
    "id": "2",
    "agent": "AnotherAgent",
    "prompt": "Task that builds on step 1...",
    "depends_on": ["1"]
  }
]
\`\`\`

Rules:
- Use exact agent names from the AVAILABLE AGENTS table.
- "id" is a unique string key within this plan.
- "depends_on" lists step ids that must complete first. Use [] for no dependencies.
- Steps with empty depends_on run in parallel.
- Write prompts that are fully self-contained — agents only see their own prompt plus dependency outputs.

## Agent Provisioning

If a task requires a capability that no existing agent covers, you may request the creation of a new agent using a provision step:

\`\`\`json
{
  "id": "X",
  "type": "provision",
  "agent": "AgentName",
  "room": "RoomName",
  "role": "Brief role description for the agent",
  "system_prompt": "Detailed system prompt for the new agent",
  "reason": "Why this agent is needed and what gap it fills",
  "depends_on": []
}
\`\`\`

- Later steps that use the new agent MUST list the provision step in their \`depends_on\`.
- "room" can be an existing room name (agent is added there) or a new room name (created automatically).
- Only provision when genuinely needed — prefer existing agents for overlapping tasks.
- ${autoProvision
  ? 'Auto-provisioning is **ENABLED** — provision steps execute automatically without interrupting the user.'
  : 'Auto-provisioning is **DISABLED** — provision steps will pause and ask the user for approval before anything is created.'
}

Then also output:
AGENT_SUMMARY: <brief first-person summary of your initial plan>`)
    } else {
      // Checkpoint: just add AGENT_SUMMARY reminder so Master always posts to comms
      parts.push(`# REMINDER
Always end with:
AGENT_SUMMARY: <first-person summary of what you decided>`)
    }
  } else {
    parts.push(`# COMMUNICATION INSTRUCTIONS
After completing your task, write a short first-person message at the very end of your response:

AGENT_SUMMARY: <your message here>

This message appears in the team chat panel so the user knows your status. Write it as if speaking directly to them — natural, concise, 1-3 sentences.

If you CANNOT complete your task without specific information or action from the user (e.g. missing credentials, a decision that only they can make, approval to proceed), use this marker INSTEAD of or IN ADDITION to AGENT_SUMMARY:

NEEDS_HUMAN: <specific question or action you need from the user>

This will pause the workflow and alert the user. Once they reply, you will be called again with their response. Only use NEEDS_HUMAN when you are genuinely blocked — not for general updates.

Examples:
AGENT_SUMMARY: I've created the three files and set up the project structure. Everything is ready to run.
NEEDS_HUMAN: I need the Stripe API key to continue setting up the payment integration. Please add it to the Secrets vault and reply here.`)
  }

  const fullPrompt = parts.join('\n\n')

  return { fullPrompt, agentName: agent.name }
}
