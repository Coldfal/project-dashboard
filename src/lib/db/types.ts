export type AgentStatus = 'idle' | 'running' | 'error'
export type TaskStatus = 'running' | 'done' | 'error' | 'killed'

export interface Room {
  id: string
  name: string
  description: string
  theme: string
  context_md: string
  allow_tools: number  // 0 | 1 — when 1, all agents in room run with --dangerously-skip-permissions
  project_id: string | null  // null = global (Command Centre), slug = project-scoped
  created_at: number
  updated_at: number
}

export interface Agent {
  id: string
  room_id: string
  name: string
  role: string
  system_prompt: string
  status: AgentStatus
  allow_tools: number  // 0 | 1 — run with --dangerously-skip-permissions when 1
  current_pid: number | null
  created_at: number
  updated_at: number
}

export interface Task {
  id: string
  agent_id: string
  room_id: string
  project_id: string
  prompt: string
  full_prompt: string
  status: TaskStatus
  output: string
  pid: number | null
  started_at: number
  finished_at: number | null
  tokens_in: number
  tokens_out: number
  cost_usd: number
}

export interface Source {
  id: string
  room_id: string
  agent_id: string | null
  original_name: string
  stored_path: string
  mime_type: string
  size_bytes: number
  created_at: number
}

export type MessageType = 'done' | 'error' | 'user' | 'action_required'

export interface Message {
  id: string
  agent_id: string
  agent_name: string
  room_id: string
  room_name: string
  task_id: string | null
  step_id: string | null   // linked orchestration step (for action_required messages)
  project_id: string
  content: string
  type: MessageType
  read: number             // 0 | 1
  resolved: number         // 0 | 1 — for action_required: has the user responded?
  user_reply: string       // user's reply when resolving an action_required message
  created_at: number
}

// Extended types with joined data
export interface RoomWithAgents extends Room {
  agents: Agent[]
}

export interface AgentWithTasks extends Agent {
  recent_tasks: Task[]
}

export type OrchestrationStatus = 'running' | 'done' | 'error'
export type StepStatus = 'pending' | 'running' | 'done' | 'error' | 'skipped' | 'waiting'

export interface OrchestrationPlan {
  id: string
  master_task_id: string   // initial task that created the plan
  master_agent_id: string  // agent id of Master (used for review dispatches)
  room_id: string
  project_id: string
  status: OrchestrationStatus
  total_cost_usd: number
  created_at: number
  finished_at: number | null
}

export interface Trigger {
  id: string
  room_id: string
  agent_id: string
  name: string
  prompt_template: string   // supports {date} {time} {datetime} {day_of_week}
  cron_expression: string   // empty string = webhook-only (no schedule)
  enabled: number           // 0 | 1
  webhook_secret: string    // empty = webhook endpoint disabled
  last_run_at: number | null
  last_run_status: string | null
  created_at: number
}

export interface OrchestrationStep {
  id: string
  plan_id: string
  step_index: number
  step_key: string        // LLM-defined key prefixed with round: "r0-1", "r1-step-auth"
  agent_name: string
  agent_id: string | null
  prompt: string
  depends_on: string      // JSON array of step_key strings
  status: StepStatus
  step_type: 'task' | 'provision'  // 'provision' = create a new agent/room before running
  task_id: string | null
  round: number           // which Master review round created this step (0 = initial plan)
  created_at: number
  finished_at: number | null
}
