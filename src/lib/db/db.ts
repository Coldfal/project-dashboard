import Database from 'better-sqlite3'
import fs from 'fs'
import path from 'path'
import { v4 as uuidv4 } from 'uuid'
import { DB_FILE, SOURCES_DIR } from '@/lib/constants'
import type { Room, Agent, Task, Source, Message, OrchestrationPlan, OrchestrationStep, Trigger } from './types'

// ── Singleton ─────────────────────────────────────────────────────────────────

let _db: Database.Database | null = null

function getDb(): Database.Database {
  if (_db) return _db

  // Ensure data directory exists
  fs.mkdirSync(path.dirname(DB_FILE), { recursive: true })
  fs.mkdirSync(SOURCES_DIR, { recursive: true })

  _db = new Database(DB_FILE)
  _db.pragma('journal_mode = WAL')
  _db.pragma('foreign_keys = ON')
  migrate(_db)
  migrateAlter(_db)
  recover(_db)
  ensureMasterRoom(_db)
  return _db
}

function migrate(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS rooms (
      id          TEXT PRIMARY KEY,
      name        TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      theme       TEXT NOT NULL DEFAULT 'default',
      context_md  TEXT NOT NULL DEFAULT '',
      created_at  INTEGER NOT NULL,
      updated_at  INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS agents (
      id            TEXT PRIMARY KEY,
      room_id       TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
      name          TEXT NOT NULL,
      role          TEXT NOT NULL,
      system_prompt TEXT NOT NULL DEFAULT '',
      status        TEXT NOT NULL DEFAULT 'idle',
      current_pid   INTEGER,
      created_at    INTEGER NOT NULL,
      updated_at    INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id           TEXT PRIMARY KEY,
      agent_id     TEXT NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
      room_id      TEXT NOT NULL,
      project_id   TEXT NOT NULL,
      prompt       TEXT NOT NULL,
      full_prompt  TEXT NOT NULL,
      status       TEXT NOT NULL DEFAULT 'running',
      output       TEXT NOT NULL DEFAULT '',
      pid          INTEGER,
      started_at   INTEGER NOT NULL,
      finished_at  INTEGER
    );

    CREATE TABLE IF NOT EXISTS sources (
      id            TEXT PRIMARY KEY,
      room_id       TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
      agent_id      TEXT,
      original_name TEXT NOT NULL,
      stored_path   TEXT NOT NULL,
      mime_type     TEXT NOT NULL DEFAULT '',
      size_bytes    INTEGER NOT NULL DEFAULT 0,
      created_at    INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS messages (
      id         TEXT PRIMARY KEY,
      agent_id   TEXT NOT NULL,
      agent_name TEXT NOT NULL,
      room_id    TEXT NOT NULL,
      room_name  TEXT NOT NULL DEFAULT '',
      task_id    TEXT,
      project_id TEXT NOT NULL DEFAULT '',
      content    TEXT NOT NULL,
      type       TEXT NOT NULL DEFAULT 'done',
      read       INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_agents_room    ON agents(room_id);
    CREATE INDEX IF NOT EXISTS idx_tasks_agent    ON tasks(agent_id);
    CREATE INDEX IF NOT EXISTS idx_sources_room   ON sources(room_id);
    CREATE INDEX IF NOT EXISTS idx_sources_agent  ON sources(agent_id);
    CREATE INDEX IF NOT EXISTS idx_messages_room  ON messages(room_id);
    CREATE INDEX IF NOT EXISTS idx_messages_time  ON messages(created_at DESC);

    CREATE TABLE IF NOT EXISTS orchestration_plans (
      id             TEXT PRIMARY KEY,
      master_task_id TEXT NOT NULL,
      room_id        TEXT NOT NULL,
      project_id     TEXT NOT NULL,
      status         TEXT NOT NULL DEFAULT 'running',
      created_at     INTEGER NOT NULL,
      finished_at    INTEGER
    );

    CREATE TABLE IF NOT EXISTS orchestration_steps (
      id          TEXT PRIMARY KEY,
      plan_id     TEXT NOT NULL REFERENCES orchestration_plans(id) ON DELETE CASCADE,
      step_index  INTEGER NOT NULL,
      step_key    TEXT NOT NULL,
      agent_name  TEXT NOT NULL,
      agent_id    TEXT,
      prompt      TEXT NOT NULL,
      depends_on  TEXT NOT NULL DEFAULT '[]',
      status      TEXT NOT NULL DEFAULT 'pending',
      task_id     TEXT,
      created_at  INTEGER NOT NULL,
      finished_at INTEGER
    );

    CREATE INDEX IF NOT EXISTS idx_orch_steps_plan ON orchestration_steps(plan_id);
    CREATE INDEX IF NOT EXISTS idx_orch_plans_task ON orchestration_plans(master_task_id);

    CREATE TABLE IF NOT EXISTS triggers (
      id               TEXT    PRIMARY KEY,
      room_id          TEXT    NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
      agent_id         TEXT    NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
      name             TEXT    NOT NULL,
      prompt_template  TEXT    NOT NULL,
      cron_expression  TEXT    NOT NULL DEFAULT '',
      enabled          INTEGER NOT NULL DEFAULT 1,
      webhook_secret   TEXT    NOT NULL DEFAULT '',
      last_run_at      INTEGER,
      last_run_status  TEXT,
      created_at       INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_triggers_room    ON triggers(room_id);
    CREATE INDEX IF NOT EXISTS idx_triggers_enabled ON triggers(enabled);
  `)
}

/** Add columns introduced after initial schema creation. */
function migrateAlter(db: Database.Database) {
  try { db.exec("ALTER TABLE agents ADD COLUMN allow_tools INTEGER NOT NULL DEFAULT 0") } catch { /* already exists */ }
  try { db.exec("ALTER TABLE rooms ADD COLUMN allow_tools INTEGER NOT NULL DEFAULT 0") } catch { /* already exists */ }
  try { db.exec("ALTER TABLE orchestration_plans ADD COLUMN master_agent_id TEXT NOT NULL DEFAULT ''") } catch { /* already exists */ }
  try { db.exec("ALTER TABLE orchestration_steps ADD COLUMN round INTEGER NOT NULL DEFAULT 0") } catch { /* already exists */ }
  // Cost tracking
  try { db.exec("ALTER TABLE tasks ADD COLUMN tokens_in INTEGER NOT NULL DEFAULT 0") } catch { /* already exists */ }
  try { db.exec("ALTER TABLE tasks ADD COLUMN tokens_out INTEGER NOT NULL DEFAULT 0") } catch { /* already exists */ }
  try { db.exec("ALTER TABLE tasks ADD COLUMN cost_usd REAL NOT NULL DEFAULT 0") } catch { /* already exists */ }
  try { db.exec("ALTER TABLE orchestration_plans ADD COLUMN total_cost_usd REAL NOT NULL DEFAULT 0") } catch { /* already exists */ }
  // HITL messaging
  try { db.exec("ALTER TABLE messages ADD COLUMN step_id TEXT DEFAULT ''") } catch { /* already exists */ }
  try { db.exec("ALTER TABLE messages ADD COLUMN resolved INTEGER NOT NULL DEFAULT 0") } catch { /* already exists */ }
  try { db.exec("ALTER TABLE messages ADD COLUMN user_reply TEXT NOT NULL DEFAULT ''") } catch { /* already exists */ }
  // Agent provisioning
  try { db.exec("ALTER TABLE orchestration_steps ADD COLUMN step_type TEXT NOT NULL DEFAULT 'task'") } catch { /* already exists */ }
  // Per-project rooms
  try { db.exec("ALTER TABLE rooms ADD COLUMN project_id TEXT DEFAULT NULL") } catch { /* already exists */ }
}

/** On server restart, mark orphaned running tasks as failed. Only touches tasks older than 30s to avoid killing just-dispatched tasks during hot reload. */
function recover(db: Database.Database) {
  const now = Date.now()
  const staleThreshold = now - 30_000 // 30 seconds
  db.prepare("UPDATE tasks SET status = 'error', finished_at = ? WHERE status = 'running' AND finished_at IS NULL AND started_at < ?").run(now, staleThreshold)
  db.prepare("UPDATE agents SET status = 'idle', current_pid = NULL WHERE status = 'running' AND id NOT IN (SELECT agent_id FROM tasks WHERE status = 'running')").run()
}

// ── Messages ──────────────────────────────────────────────────────────────────

export function createMessage(data: Pick<Message, 'agent_id' | 'agent_name' | 'room_id' | 'room_name' | 'task_id' | 'project_id' | 'content' | 'type'> & { step_id?: string }): Message {
  const msg: Message = {
    id: uuidv4(),
    read: 0,
    resolved: 0,
    user_reply: '',
    step_id: data.step_id ?? null,
    created_at: Date.now(),
    ...data,
  }
  getDb().prepare(
    'INSERT INTO messages (id, agent_id, agent_name, room_id, room_name, task_id, step_id, project_id, content, type, read, resolved, user_reply, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(msg.id, msg.agent_id, msg.agent_name, msg.room_id, msg.room_name, msg.task_id, msg.step_id, msg.project_id, msg.content, msg.type, msg.read, msg.resolved, msg.user_reply, msg.created_at)
  return msg
}

export function getMessages(limit = 60): Message[] {
  return getDb().prepare('SELECT * FROM messages ORDER BY created_at DESC LIMIT ?').all(limit) as Message[]
}

export function getUnreadCount(): number {
  const row = getDb().prepare('SELECT COUNT(*) as n FROM messages WHERE read = 0').get() as { n: number }
  return row.n
}

export function markMessageRead(id: string): void {
  getDb().prepare('UPDATE messages SET read = 1 WHERE id = ?').run(id)
}

export function markAllMessagesRead(): void {
  getDb().prepare('UPDATE messages SET read = 1').run()
}

export function getMessagesByProject(projectId: string, limit = 60): Message[] {
  return getDb().prepare('SELECT * FROM messages WHERE project_id = ? ORDER BY created_at DESC LIMIT ?').all(projectId, limit) as Message[]
}

export function getUnreadCountByProject(projectId: string): number {
  const row = getDb().prepare('SELECT COUNT(*) as n FROM messages WHERE project_id = ? AND read = 0').get(projectId) as { n: number }
  return row.n
}

export function markAllMessagesReadByProject(projectId: string): void {
  getDb().prepare('UPDATE messages SET read = 1 WHERE project_id = ?').run(projectId)
}

// ── Rooms ─────────────────────────────────────────────────────────────────────

export function getRooms(): Room[] {
  return getDb().prepare('SELECT * FROM rooms ORDER BY created_at ASC').all() as Room[]
}

export function getRoom(id: string): Room | null {
  return (getDb().prepare('SELECT * FROM rooms WHERE id = ?').get(id) as Room) ?? null
}

export function getRoomByName(name: string): Room | null {
  return (getDb().prepare('SELECT * FROM rooms WHERE name = ? LIMIT 1').get(name) as Room) ?? null
}

export function getRoomsByProject(projectId: string): Room[] {
  return getDb().prepare('SELECT * FROM rooms WHERE project_id = ? ORDER BY created_at ASC').all(projectId) as Room[]
}

export function getGlobalRooms(): Room[] {
  return getDb().prepare('SELECT * FROM rooms WHERE project_id IS NULL ORDER BY created_at ASC').all() as Room[]
}

export function getRunningTasksByProject(projectId: string): Task[] {
  return getDb().prepare("SELECT * FROM tasks WHERE project_id = ? AND status = 'running'").all(projectId) as Task[]
}

export function getAgentsByProject(projectId: string): Agent[] {
  return getDb().prepare(
    'SELECT agents.* FROM agents JOIN rooms ON rooms.id = agents.room_id WHERE rooms.project_id = ? ORDER BY agents.created_at ASC'
  ).all(projectId) as Agent[]
}

export function ensureProjectMasterRoom(projectId: string): { room: Room; agent: Agent } {
  // Find existing project master room
  const existing = (getDb().prepare("SELECT * FROM rooms WHERE project_id = ? AND name = 'Master' LIMIT 1").get(projectId) as Room) ?? null
  if (existing) {
    const existingAgent = (getDb().prepare(
      "SELECT * FROM agents WHERE room_id = ? ORDER BY created_at ASC LIMIT 1"
    ).get(existing.id) as Agent) ?? null
    if (existingAgent) return { room: existing, agent: existingAgent }
  }

  const room = existing ?? createRoom({
    name: 'Master',
    description: `Master orchestrator for ${projectId}`,
    theme: 'slate',
    context_md: '',
    project_id: projectId,
  })

  const agent = createAgent({
    room_id: room.id,
    name: 'Master',
    role: 'Orchestrator — plans, delegates, and reviews work across the agent team',
    system_prompt: '',
  })

  return { room, agent }
}

export function createRoom(data: Pick<Room, 'name' | 'description' | 'theme' | 'context_md'> & { allow_tools?: number; project_id?: string | null }): Room {
  const now = Date.now()
  const room: Room = { id: uuidv4(), allow_tools: 0, project_id: null, created_at: now, updated_at: now, ...data }
  getDb().prepare(
    'INSERT INTO rooms (id, name, description, theme, context_md, allow_tools, project_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(room.id, room.name, room.description, room.theme, room.context_md, room.allow_tools, room.project_id, room.created_at, room.updated_at)
  return room
}

export function updateRoom(id: string, data: Partial<Pick<Room, 'name' | 'description' | 'theme' | 'context_md'>>): Room | null {
  const fields = Object.keys(data).map(k => `${k} = ?`).join(', ')
  if (!fields) return getRoom(id)
  getDb().prepare(`UPDATE rooms SET ${fields}, updated_at = ? WHERE id = ?`)
    .run(...Object.values(data), Date.now(), id)
  return getRoom(id)
}

export function deleteRoom(id: string): void {
  getDb().prepare('DELETE FROM rooms WHERE id = ?').run(id)
}

// ── Agents ────────────────────────────────────────────────────────────────────

export function getAgentsByRoom(roomId: string): Agent[] {
  return getDb().prepare('SELECT * FROM agents WHERE room_id = ? ORDER BY created_at ASC').all(roomId) as Agent[]
}

export function getAgent(id: string): Agent | null {
  return (getDb().prepare('SELECT * FROM agents WHERE id = ?').get(id) as Agent) ?? null
}

export function getAllAgents(): Agent[] {
  return getDb().prepare('SELECT * FROM agents').all() as Agent[]
}

export function createAgent(data: Pick<Agent, 'room_id' | 'name' | 'role' | 'system_prompt'> & { allow_tools?: number }): Agent {
  const now = Date.now()
  const agent: Agent = { id: uuidv4(), status: 'idle', allow_tools: 0, current_pid: null, created_at: now, updated_at: now, ...data }
  getDb().prepare(
    'INSERT INTO agents (id, room_id, name, role, system_prompt, status, allow_tools, current_pid, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(agent.id, agent.room_id, agent.name, agent.role, agent.system_prompt, agent.status, agent.allow_tools, agent.current_pid, agent.created_at, agent.updated_at)
  return agent
}

export function updateAgent(id: string, data: Partial<Pick<Agent, 'name' | 'role' | 'system_prompt' | 'status' | 'allow_tools' | 'current_pid'>>): Agent | null {
  const fields = Object.keys(data).map(k => `${k} = ?`).join(', ')
  if (!fields) return getAgent(id)
  getDb().prepare(`UPDATE agents SET ${fields}, updated_at = ? WHERE id = ?`)
    .run(...Object.values(data), Date.now(), id)
  return getAgent(id)
}

export function deleteAgent(id: string): void {
  getDb().prepare('DELETE FROM agents WHERE id = ?').run(id)
}

// ── Tasks ─────────────────────────────────────────────────────────────────────

export function getTask(id: string): Task | null {
  return (getDb().prepare('SELECT * FROM tasks WHERE id = ?').get(id) as Task) ?? null
}

export function getTasksByAgent(agentId: string, limit = 20): Task[] {
  return getDb().prepare(
    'SELECT * FROM tasks WHERE agent_id = ? ORDER BY started_at DESC LIMIT ?'
  ).all(agentId, limit) as Task[]
}

export function getLatestTaskByAgent(agentId: string): Task | null {
  return (getDb().prepare(
    'SELECT * FROM tasks WHERE agent_id = ? ORDER BY started_at DESC LIMIT 1'
  ).get(agentId) as Task) ?? null
}

export function getRunningTaskByAgent(agentId: string): Task | null {
  return (getDb().prepare(
    "SELECT * FROM tasks WHERE agent_id = ? AND status = 'running' LIMIT 1"
  ).get(agentId) as Task) ?? null
}

export function createTask(data: Pick<Task, 'agent_id' | 'room_id' | 'project_id' | 'prompt' | 'full_prompt' | 'pid'>): Task {
  const task: Task = {
    id: uuidv4(),
    status: 'running',
    output: '',
    finished_at: null,
    started_at: Date.now(),
    tokens_in: 0,
    tokens_out: 0,
    cost_usd: 0,
    ...data,
  }
  getDb().prepare(
    'INSERT INTO tasks (id, agent_id, room_id, project_id, prompt, full_prompt, status, output, pid, started_at, finished_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(task.id, task.agent_id, task.room_id, task.project_id, task.prompt, task.full_prompt, task.status, task.output, task.pid, task.started_at, task.finished_at)
  return task
}

export function updateTask(id: string, data: Partial<Pick<Task, 'status' | 'output' | 'finished_at' | 'pid' | 'tokens_in' | 'tokens_out' | 'cost_usd'>>): void {
  const fields = Object.keys(data).map(k => `${k} = ?`).join(', ')
  if (!fields) return
  getDb().prepare(`UPDATE tasks SET ${fields} WHERE id = ?`).run(...Object.values(data), id)
}

export function appendTaskOutput(id: string, chunk: string): void {
  getDb().prepare("UPDATE tasks SET output = output || ? WHERE id = ?").run(chunk, id)
}

// ── Sources ───────────────────────────────────────────────────────────────────

export function getSourcesByRoom(roomId: string, agentId?: string | null): Source[] {
  if (agentId === undefined) {
    return getDb().prepare('SELECT * FROM sources WHERE room_id = ? ORDER BY created_at ASC').all(roomId) as Source[]
  }
  if (agentId === null) {
    return getDb().prepare('SELECT * FROM sources WHERE room_id = ? AND agent_id IS NULL ORDER BY created_at ASC').all(roomId) as Source[]
  }
  return getDb().prepare('SELECT * FROM sources WHERE room_id = ? AND agent_id = ? ORDER BY created_at ASC').all(roomId, agentId) as Source[]
}

export function getSource(id: string): Source | null {
  return (getDb().prepare('SELECT * FROM sources WHERE id = ?').get(id) as Source) ?? null
}

export function createSource(data: Pick<Source, 'room_id' | 'agent_id' | 'original_name' | 'stored_path' | 'mime_type' | 'size_bytes'>): Source {
  const source: Source = { id: uuidv4(), created_at: Date.now(), ...data }
  getDb().prepare(
    'INSERT INTO sources (id, room_id, agent_id, original_name, stored_path, mime_type, size_bytes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(source.id, source.room_id, source.agent_id, source.original_name, source.stored_path, source.mime_type, source.size_bytes, source.created_at)
  return source
}

export function deleteSource(id: string): void {
  getDb().prepare('DELETE FROM sources WHERE id = ?').run(id)
}

// ── Master Room Bootstrap ─────────────────────────────────────────────────────

function ensureMasterRoom(db: Database.Database): void {
  const existing = db.prepare("SELECT id FROM rooms WHERE name = 'Command Centre' LIMIT 1").get() as { id: string } | undefined
  if (existing) {
    // Ensure the Master agent exists within this room
    const agent = db.prepare("SELECT id FROM agents WHERE room_id = ? AND name = 'Master' LIMIT 1").get(existing.id) as { id: string } | undefined
    if (!agent) {
      const now = Date.now()
      db.prepare(
        'INSERT INTO agents (id, room_id, name, role, system_prompt, status, allow_tools, current_pid, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(uuidv4(), existing.id, 'Master', 'Orchestrator', '', 'idle', 0, null, now, now)
    }
    return
  }
  const now = Date.now()
  const roomId = uuidv4()
  db.prepare(
    'INSERT INTO rooms (id, name, description, theme, context_md, allow_tools, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(roomId, 'Command Centre', 'Orchestration hub for coordinating multi-agent tasks', 'command', '', 0, now, now)
  db.prepare(
    'INSERT INTO agents (id, room_id, name, role, system_prompt, status, allow_tools, current_pid, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(uuidv4(), roomId, 'Master', 'Orchestrator', '', 'idle', 0, null, now, now)
}

// ── Orchestration Plans ───────────────────────────────────────────────────────

export function createOrchestrationPlan(data: Pick<OrchestrationPlan, 'master_task_id' | 'master_agent_id' | 'room_id' | 'project_id'>): OrchestrationPlan {
  const plan: OrchestrationPlan = {
    id: uuidv4(),
    status: 'running',
    total_cost_usd: 0,
    created_at: Date.now(),
    finished_at: null,
    ...data,
  }
  getDb().prepare(
    'INSERT INTO orchestration_plans (id, master_task_id, master_agent_id, room_id, project_id, status, created_at, finished_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(plan.id, plan.master_task_id, plan.master_agent_id, plan.room_id, plan.project_id, plan.status, plan.created_at, plan.finished_at)
  return plan
}

export function getOrchestrationPlan(id: string): OrchestrationPlan | null {
  return (getDb().prepare('SELECT * FROM orchestration_plans WHERE id = ?').get(id) as OrchestrationPlan) ?? null
}

export function getOrchestrationPlanByTask(masterTaskId: string): OrchestrationPlan | null {
  return (getDb().prepare('SELECT * FROM orchestration_plans WHERE master_task_id = ? ORDER BY created_at DESC LIMIT 1').get(masterTaskId) as OrchestrationPlan) ?? null
}

export function getOrchestrationPlansByRoom(roomId: string, limit = 20): OrchestrationPlan[] {
  return getDb().prepare('SELECT * FROM orchestration_plans WHERE room_id = ? ORDER BY created_at DESC LIMIT ?').all(roomId, limit) as OrchestrationPlan[]
}

export function updateOrchestrationPlan(id: string, data: Partial<Pick<OrchestrationPlan, 'status' | 'finished_at' | 'total_cost_usd'>>): void {
  const fields = Object.keys(data).map(k => `${k} = ?`).join(', ')
  if (!fields) return
  getDb().prepare(`UPDATE orchestration_plans SET ${fields} WHERE id = ?`).run(...Object.values(data), id)
}

// ── Orchestration Steps ───────────────────────────────────────────────────────

export function createOrchestrationStep(data: Pick<OrchestrationStep, 'plan_id' | 'step_index' | 'step_key' | 'agent_name' | 'prompt' | 'depends_on' | 'round'> & { step_type?: 'task' | 'provision' }): OrchestrationStep {
  const step: OrchestrationStep = {
    id: uuidv4(),
    agent_id: null,
    status: 'pending',
    step_type: data.step_type ?? 'task',
    task_id: null,
    created_at: Date.now(),
    finished_at: null,
    ...data,
  }
  getDb().prepare(
    'INSERT INTO orchestration_steps (id, plan_id, step_index, step_key, agent_name, agent_id, prompt, depends_on, status, step_type, task_id, round, created_at, finished_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(step.id, step.plan_id, step.step_index, step.step_key, step.agent_name, step.agent_id, step.prompt, step.depends_on, step.status, step.step_type, step.task_id, step.round, step.created_at, step.finished_at)
  return step
}

export function getOrchestrationSteps(planId: string): OrchestrationStep[] {
  return getDb().prepare('SELECT * FROM orchestration_steps WHERE plan_id = ? ORDER BY step_index ASC').all(planId) as OrchestrationStep[]
}

export function updateOrchestrationStep(id: string, data: Partial<Pick<OrchestrationStep, 'status' | 'agent_id' | 'task_id' | 'finished_at'>>): void {
  const fields = Object.keys(data).map(k => `${k} = ?`).join(', ')
  if (!fields) return
  getDb().prepare(`UPDATE orchestration_steps SET ${fields} WHERE id = ?`).run(...Object.values(data), id)
}

// ── Usage Stats ───────────────────────────────────────────────────────────────

export interface UsageStats {
  totalTokensIn: number
  totalTokensOut: number
  totalCostUsd: number
  taskCount: number
}

export function getUsageStats(): UsageStats {
  const row = getDb().prepare(
    'SELECT COALESCE(SUM(tokens_in),0) as ti, COALESCE(SUM(tokens_out),0) as to_, COALESCE(SUM(cost_usd),0) as cost, COUNT(*) as cnt FROM tasks WHERE status != \'running\''
  ).get() as { ti: number; to_: number; cost: number; cnt: number }
  return {
    totalTokensIn: row.ti,
    totalTokensOut: row.to_,
    totalCostUsd: row.cost,
    taskCount: row.cnt,
  }
}

export function sumPlanCost(planId: string): number {
  const row = getDb().prepare(
    'SELECT COALESCE(SUM(t.cost_usd),0) as total FROM tasks t JOIN orchestration_steps s ON t.id = s.task_id WHERE s.plan_id = ?'
  ).get(planId) as { total: number }
  return row.total
}

// ── Triggers ──────────────────────────────────────────────────────────────────

export function createTrigger(data: Pick<Trigger, 'room_id' | 'agent_id' | 'name' | 'prompt_template' | 'cron_expression' | 'webhook_secret'>): Trigger {
  const trigger: Trigger = {
    id: uuidv4(),
    enabled: 1,
    last_run_at: null,
    last_run_status: null,
    created_at: Date.now(),
    ...data,
  }
  getDb().prepare(
    'INSERT INTO triggers (id, room_id, agent_id, name, prompt_template, cron_expression, enabled, webhook_secret, last_run_at, last_run_status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(trigger.id, trigger.room_id, trigger.agent_id, trigger.name, trigger.prompt_template, trigger.cron_expression, trigger.enabled, trigger.webhook_secret, trigger.last_run_at, trigger.last_run_status, trigger.created_at)
  return trigger
}

export function getTrigger(id: string): Trigger | null {
  return (getDb().prepare('SELECT * FROM triggers WHERE id = ?').get(id) as Trigger) ?? null
}

export function getTriggersByRoom(roomId: string): Trigger[] {
  return getDb().prepare('SELECT * FROM triggers WHERE room_id = ? ORDER BY created_at ASC').all(roomId) as Trigger[]
}

export function getAllEnabledTriggers(): Trigger[] {
  return getDb().prepare('SELECT * FROM triggers WHERE enabled = 1').all() as Trigger[]
}

export function updateTrigger(id: string, data: Partial<Pick<Trigger, 'name' | 'prompt_template' | 'cron_expression' | 'enabled' | 'webhook_secret' | 'last_run_at' | 'last_run_status'>>): Trigger | null {
  const fields = Object.keys(data).map(k => `${k} = ?`).join(', ')
  if (!fields) return getTrigger(id)
  getDb().prepare(`UPDATE triggers SET ${fields} WHERE id = ?`).run(...Object.values(data), id)
  return getTrigger(id)
}

export function deleteTrigger(id: string): void {
  getDb().prepare('DELETE FROM triggers WHERE id = ?').run(id)
}

// ── HITL Message helpers ──────────────────────────────────────────────────────

/** Resolve an action_required message with the user's reply. */
export function resolveMessage(id: string, userReply: string): void {
  getDb().prepare("UPDATE messages SET resolved = 1, user_reply = ?, read = 1 WHERE id = ?").run(userReply, id)
}

/** Get the unresolved action_required message linked to an orchestration step. */
export function getUnresolvedHitlByStep(stepId: string): Message | null {
  return (getDb().prepare(
    "SELECT * FROM messages WHERE step_id = ? AND type = 'action_required' AND resolved = 0 ORDER BY created_at DESC LIMIT 1"
  ).get(stepId) as Message) ?? null
}

/** Get the resolved action_required message linked to an orchestration step (for resuming). */
export function getResolvedHitlByStep(stepId: string): Message | null {
  return (getDb().prepare(
    "SELECT * FROM messages WHERE step_id = ? AND type = 'action_required' AND resolved = 1 ORDER BY created_at DESC LIMIT 1"
  ).get(stepId) as Message) ?? null
}

/** Auto-resolve all pending HITL messages tied to steps in a plan (called when plan ends). */
export function resolveStaleHitlForPlan(planId: string): void {
  getDb().prepare(`
    UPDATE messages
    SET resolved = 1, user_reply = '[Auto-resolved — plan ended]', read = 1
    WHERE type = 'action_required'
      AND resolved = 0
      AND step_id IN (SELECT id FROM orchestration_steps WHERE plan_id = ?)
  `).run(planId)
}

// ── Master Agent lookup ───────────────────────────────────────────────────────

/** Returns the Master/Orchestrator agent from the Command Centre room, or null. */
export function getMasterAgent(): { agent: Agent; room: Room } | null {
  const room = getDb().prepare("SELECT * FROM rooms WHERE name = 'Command Centre' LIMIT 1").get() as Room | undefined
  if (!room) return null
  const agent = getDb().prepare(
    "SELECT * FROM agents WHERE room_id = ? AND role LIKE '%Orchestrat%' ORDER BY created_at ASC LIMIT 1"
  ).get(room.id) as Agent | undefined
  if (!agent) return null
  return { agent, room }
}
