# TickyBot

**AI-powered Slack-to-Jira automation with repository-aware context.**

[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Slack](https://img.shields.io/badge/Slack-Bolt-4A154B?logo=slack&logoColor=white)](https://slack.dev/bolt-js/)
[![Jira](https://img.shields.io/badge/Jira-Integrated-0052CC?logo=jira&logoColor=white)](https://www.atlassian.com/software/jira)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)

> **Project status:** Functional portfolio project with public source code. No hosted demo is currently available. Running it requires your own Slack, Jira, GitHub, database, and AI-provider credentials.
>
> **Reviewing the code?** Start with the [Reviewer Guide](#reviewer-guide): where to look, key design decisions, and known limitations.

TickyBot turns Slack conversations into actionable Jira issues. An LLM agent gathers conversation context, asks for clarification when needed, inspects relevant GitHub repositories, discovers required Jira fields, and creates a structured ticket with a link back to the original Slack request.

## Why TickyBot

Bug reports and feature requests often begin in Slack but lose important context when manually copied into Jira. TickyBot connects discussion, source code, and issue tracking in one workflow:

- Preserves the original Slack conversation.
- Grounds ticket content in relevant repository files.
- Adapts to each Jira project's issue types and required fields.
- Adds traceability from the generated issue back to its Slack request.
- Reports progress and completion inside Slack.

## How It Works

```mermaid
flowchart LR
    A["Slack conversation"] --> B["Mention TickyBot"]
    B --> C["LLM agent analyzes context"]
    C --> D["Ask for clarification when needed"]
    C --> E["Inspect relevant GitHub repositories"]
    C --> F["Read Jira project metadata"]
    D --> C
    E --> G["Create structured Jira issue"]
    F --> G
    G --> H["Post confirmation in Slack"]
```

1. A user mentions TickyBot in a Slack thread.
2. TickyBot loads the full conversation and available Jira projects.
3. The agent selects relevant repositories and explores their files.
4. The agent reads Jira metadata to satisfy required fields.
5. TickyBot creates the issue and appends Slack-request traceability.
6. Slack receives status updates and a completion response.

## Features

- Repository-aware Jira ticket generation.
- GitHub file listing, search, and targeted file reading.
- Jira project metadata and required-field discovery.
- In-thread clarification through Slack.
- Cancellable agent sessions with progress feedback.
- Standalone and multi-organization modes.
- Organization-scoped Slack, GitHub, Jira, and AI configuration.
- Encrypted integration credentials in multi-organization mode.
- Usage dashboards for sessions, models, tools, tokens, duration, and cost.
- Type-safe APIs across frontend and backend.

## Reviewer Guide

TickyBot is a solo project: I designed and built the agent, the integrations, the dashboard, and the deployment setup. It was tested privately with a small team; it is not an active SaaS.

### Where to start

The agent is about 800 lines. Read these files in order:

| File | What it shows |
|---|---|
| [`packages/bot/src/bot/workflows/ticket-creation.ts`](packages/bot/src/bot/workflows/ticket-creation.ts) | Entry point: Slack mention → load thread, repos, and Jira projects → run agent → report result |
| [`packages/bot/src/ai/ticket-creator-agent.ts`](packages/bot/src/ai/ticket-creator-agent.ts) | Tool-calling loop (AI SDK `ToolLoopAgent`), Slack progress updates, token and cost tracking |
| [`packages/bot/src/ai/ticket-creator-agent-prompts.ts`](packages/bot/src/ai/ticket-creator-agent-prompts.ts) | System prompt and the workflow the agent follows |
| [`packages/bot/src/ai/tools/github/`](packages/bot/src/ai/tools/github) | Read-only repository tools: list, search, read files |
| [`packages/bot/src/ai/tools/jira/`](packages/bot/src/ai/tools/jira) | Project metadata discovery and ticket creation, split into payload, fields, guards, and traceability |
| [`packages/bot/src/ai/tools/slack/respond-to-slack.ts`](packages/bot/src/ai/tools/slack/respond-to-slack.ts) | Clarification tool: the agent asks the user in-thread instead of guessing |
| [`packages/shared/src/crypto.ts`](packages/shared/src/crypto.ts) | Encryption of per-organization integration credentials |

### Design decisions

- **Agent with tools, not a single prompt.** The model decides which repositories and files to read, so tickets reference real code. Each tool does one thing and returns structured results, which keeps the loop debuggable.
- **Guardrails in code, not only in the prompt.** `createJiraTicket` refuses to run until the agent has read at least 3 files. File reads are capped at 5 files per call and 3,000 characters per file to control context size and cost. The loop stops after 50 steps.
- **Ask instead of guess.** When the request is ambiguous (unclear issue or target project), the agent uses `respondToSlack` to ask in the same thread and stops.
- **Jira fields discovered at runtime.** The agent reads each project's issue types and required fields before creating the ticket, so it works across Jira projects without per-project configuration.
- **Read-only GitHub access, scoped by allowlist.** The agent can only list, search, and read files in organizations and repositories allowed via `GITHUB_ORGS` / `GITHUB_REPOS` or each organization's settings.
- **Visible and cancellable.** Each tool call updates a Slack status message, and users can cancel a running session (backed by an `AbortController`).
- **Cost visibility.** Every session records steps, tool calls, tokens, and cost, shown in the usage dashboard.
- **Errors as values.** The codebase uses `neverthrow` `Result` types instead of `throw` / `try-catch`, so failure paths are explicit in function signatures. Custom checks in `scripts/` enforce this along with immutability and no type casts.
- **Encrypted credentials.** In multi-organization mode, Slack, GitHub, Jira, and AI credentials are stored encrypted with XChaCha20-Poly1305.

### Known limitations and next steps

- **No automated tests or evals yet.** Quality checks cover types, lint, and code style only. Next step: an eval set of real Slack threads with expected tickets, run on every prompt or model change, plus unit tests for the Jira payload builders.
- **Result detection parses the agent's final text.** The ticket key is extracted with a regex. A structured final output (or reading the `createJiraTicket` tool result directly) would be more robust.
- **Tool usage stats are partial.** Success counts and timings per tool are placeholders; only call counts are real.
- **Encryption key is derived from `BETTER_AUTH_SECRET`.** Fine for a prototype; production would use a dedicated key with rotation (for example, a KMS).
- **Session state lives in process memory.** Running more than one instance would need shared state (for example, Redis or the database).
- **Logging is plain `console` output.** Production would need structured logs and tracing per agent session.

### AI-assisted development

I built TickyBot with AI coding agents (Claude Code and Cursor) as the main development tools. To keep generated code consistent, the repository includes:

- [`AGENTS.md`](AGENTS.md): coding standards and project rules that agents read before making changes.
- Automated checks that run on every commit via Lefthook: type checking, Ultracite/Biome lint, and custom scripts that reject mutations, type casts, `throw`, `try-catch`, and `switch`.

Agents get immediate feedback from these checks and fix their own output. My focus was architecture, agent and tool design, and reviewing every change.

## Tech Stack

| Area | Technology |
|---|---|
| Language and runtime | TypeScript, Bun |
| Monorepo | Turborepo |
| Web application | React, TanStack Start, TanStack Router |
| API layer | oRPC |
| AI agent | AI SDK with OpenAI or OpenRouter |
| Integrations | Slack Bolt, GitHub Octokit, Jira API |
| Database | PostgreSQL 17, Drizzle ORM |
| Authentication | Better Auth |
| UI | Tailwind CSS, shadcn/ui |
| Validation and errors | Zod, neverthrow |
| Quality | Ultracite, Biome, TypeScript checks, Lefthook |
| Deployment | Docker |

## Repository Structure

```text
ticky-bot/
├── apps/
│   └── web/              # TanStack Start dashboard and API routes
├── packages/
│   ├── api/              # oRPC routers and application logic
│   ├── auth/             # Authentication and organizations
│   ├── bot/              # Slack workflows and AI ticket agent
│   ├── db/               # PostgreSQL schema and migrations
│   ├── email/            # Transactional email templates
│   ├── env/              # Environment validation
│   └── shared/           # Encryption and shared utilities
└── scripts/              # Development, quality, and database tooling
```

## Local Setup

### Prerequisites

- [Bun](https://bun.sh/) 1.3 or newer.
- Docker with Docker Compose.
- A Slack app with Socket Mode enabled.
- Jira API credentials.
- A GitHub token with access to repositories TickyBot may inspect.
- An OpenAI or OpenRouter API key.

### Installation

1. Clone and install dependencies:

```bash
git clone https://github.com/joacoiannuzzi/ticky-bot.git
cd ticky-bot
bun install
```

2. Start PostgreSQL:

```bash
docker compose up -d db
```

3. Create local configuration:

```bash
cp .env.example .env
openssl rand -base64 32
```

Copy the generated value into `BETTER_AUTH_SECRET`, then complete required Slack, Jira, GitHub, and AI variables in `.env`.

4. Start development:

```bash
bun run dev
```

The development command runs the app behind [Portless](https://github.com/vercel-labs/portless), which gives each branch or worktree a stable local hostname instead of a port number. It prints the URL, normally under `ticky.localhost:1355`.

## Configuration

`.env.example` documents all supported variables. Main groups:

| Group | Purpose |
|---|---|
| Application | Base URL and standalone or multi-organization mode |
| Database | PostgreSQL connection |
| AI | OpenAI or OpenRouter provider and model |
| Slack | Bot, app, and signing credentials |
| GitHub | Token and allowed organizations or repositories |
| Jira | Host, email, and API token |
| Email | Optional Resend configuration |
| OAuth | Optional multi-organization installation flows |

Never commit `.env`. Repository ignores local environment files while keeping `.env.example` public.

## Application Modes

- **Standalone:** Default mode for one organization using environment-based credentials.
- **Multiple:** Organization-aware mode with user authentication, invitations, integration configuration, and per-organization usage data.

Set `APP_MODE=multiple` when configuring multi-organization operation.

## Quality Checks

Run complete validation suite:

```bash
bun run check
```

Individual commands:

```bash
bun run check-types
bun run lint
bun run check:immutable
bun run check:code-style
```

## Production Container

`docker-compose.deploy.yml` builds and runs the application container. It expects a reachable PostgreSQL database and complete `.env` configuration:

```bash
docker compose -f docker-compose.deploy.yml up --build -d
```

No public production instance is maintained for this repository.
