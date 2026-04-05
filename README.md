# Projects Dashboard

A local developer dashboard with an AI agent orchestration engine. Manage your projects, secrets, and integrations — then hand tasks to a team of Claude-powered agents that coordinate in real time.

---

## What it does

- **Project Gallery** — Browses a folder of projects, shows PLAN.md / CONTEXT.md summaries, links to editors, git status, and quick actions.
- **Command Centre** — Create rooms with multiple AI agents (each with a name, role, and system prompt). Dispatch tasks, watch live output in a terminal, and attach source files as context.
- **Master Orchestrator** — A built-in Master agent splits large tasks into phases, assigns them to specialist agents, reviews each result, and adapts the plan dynamically before starting the next phase.
- **Secrets Vault** — Encrypted local secret storage (AES-256). Secrets are also written to `~/.claude/` so Claude Code CLI can consume them automatically.
- **Integrations sidebar** — GitHub, Vercel, Stripe, Azure Key Vault, SSH keys, quick links. Credentials are stored encrypted locally and surfaced to agents as needed.

---

## Prerequisites

| Requirement | Version | Notes |
|-------------|---------|-------|
| Node.js | 18 + | Required by Next.js 14 |
| npm | 9 + | Comes with Node |
| Claude CLI | latest | `npm install -g @anthropic/claude-code` |
| `claude` in PATH | — | Run `claude --version` to verify |

The app spawns `claude --print` to run agents — Claude CLI must be installed and authenticated before agents will work.

---

## Quick start

```bash
# 1. Clone
git clone https://github.com/your-username/projects-dashboard.git
cd projects-dashboard

# 2. Install
npm install

# 3. (Optional) Set your projects folder
cp .env.local.example .env.local
# Edit .env.local and set PROJECTS_ROOT to wherever your projects live
# e.g. PROJECTS_ROOT=/Users/yourname/code
# Defaults to ~/projects if not set

# 4. Run
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

You can also change the projects root from **Settings → Projects Root** in the sidebar at any time (no file editing needed).

---

## Configuration

### Projects root

The dashboard scans a single folder for projects. Set it in order of priority:

1. **Settings UI** — Sidebar → Settings → Projects Root (persists to `.env.local` automatically)
2. **`.env.local`** — `PROJECTS_ROOT=/path/to/your/projects`
3. **Default** — `~/projects`

### App data

All app state (settings, encrypted secrets, agent rooms, orchestration history, uploaded sources) is stored in `.app-data/` at the repo root. This folder is git-ignored.

---

## Agent orchestration

### Rooms & agents

1. Open **Command Centre** from the sidebar.
2. Create a **Room** (a workspace — e.g. "Backend Team", "Frontend QA").
3. Add **Agents** to the room, each with a name, role, and system prompt (e.g. "Dev — writes implementation code").
4. Select an active **Project** from the top-right dropdown.
5. Click **Dispatch** on an agent to send it a task. A live terminal shows the output.

### Master orchestration

The **Command Centre** room contains a built-in **Master** agent. Dispatch a high-level task to it and it will:

1. Analyse the task and produce an execution plan.
2. Dispatch steps to the appropriate specialist agents in your rooms.
3. After each phase completes, review the results and decide what to do next.
4. Continue until the task is done (or signal completion with `ORCHESTRATION_DONE`).

The Orchestration panel shows each phase, step status, and per-agent output as it streams in.

### Agent tips

- Give agents a focused **system prompt** — what they're good at, what they should output, what format they should use.
- Attach **source files** to a room or agent as extra context (the prompt builder injects their contents automatically).
- Write a `CLAUDE.md` and `PLAN.md` in each project — agents read these for project context.

---

## Integrations

All integrations are optional. Configure them from the sidebar.

| Integration | What it does |
|-------------|-------------|
| **GitHub** | Shows repo info; OAuth App flow (Device Flow) |
| **Vercel** | Stores token at `~/.claude/vercel-token` for agent use |
| **Stripe** | Stores key at `~/.claude/stripe-key` for agent use |
| **Azure Key Vault** | Fetches secrets from your vault; stores SP credentials locally |
| **SSH Keys** | View / copy public keys |
| **Quick Links** | Custom bookmarks shown in the sidebar |

---

## Stack

- **Next.js 14** (App Router, server components, API routes)
- **TypeScript** + **Tailwind CSS**
- **SQLite** via `better-sqlite3` — agent rooms, tasks, orchestration history
- **AES-256-GCM** encryption for secrets vault

---

## Development

```bash
npm run dev      # start dev server with hot reload
npm run build    # production build
npm run lint     # ESLint
```

The dev server runs on port 3000 by default.

---

## License

MIT
