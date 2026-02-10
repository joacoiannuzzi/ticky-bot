# ticky-bot

An AI-powered Slack bot that creates Jira tickets from conversations. It listens to Slack channels, uses AI to extract ticket details, and creates well-structured Jira issues — all without leaving Slack.

Comes with a web dashboard for managing the bot, configuring integrations, and monitoring agent sessions.

## Tech Stack

- **TypeScript** monorepo with [Turborepo](https://turbo.build/) and [Bun](https://bun.sh/)
- **TanStack Start** — SSR web app with TanStack Router
- **oRPC** — End-to-end type-safe APIs
- **Drizzle ORM** + **SQLite** — Database layer
- **Better-Auth** — Authentication with org support
- **Slack Bolt** — Slack bot framework (Socket Mode)
- **AI SDK** — AI-powered ticket generation (OpenRouter / OpenAI)
- **TailwindCSS** + **shadcn/ui** — UI components

## Project Structure

```
ticky-bot/
├── apps/
│   └── web/            # Web dashboard (React + TanStack Start)
├── packages/
│   ├── api/            # oRPC API layer and business logic
│   ├── auth/           # Authentication configuration
│   ├── bot/            # Slack bot — AI ticket creation engine
│   ├── db/             # Database schema and migrations
│   ├── env/            # Environment variable validation (Zod)
│   └── shared/         # Shared utilities (crypto, etc.)
```

## Getting Started

### Prerequisites

- [Bun](https://bun.sh/) v1.3+
- A Slack app with Socket Mode enabled
- Jira API token (or OAuth in multi-org mode)
- An AI provider API key (OpenRouter or OpenAI)

### Setup

1. Install dependencies:

```bash
bun install
```

2. Copy the example env file and fill in your values:

```bash
cp .env.example .env
```

3. Start the dev server:

```bash
bun run dev
```

The app will be available at [http://localhost:3001](http://localhost:3001). Database migrations run automatically on startup.

## Docker

Build and run with Docker Compose:

```bash
docker compose up -d
```

This starts the app on port 3001 with a persistent SQLite volume. Make sure your `.env` file is configured before running.

## Available Scripts

| Script | Description |
|---|---|
| `bun run dev` | Start all apps in development mode |
| `bun run build` | Build all apps for production |
| `bun run start` | Start the production server |
| `bun run check` | Run all checks (types, lint, code style) |
| `bun run db:push` | Push schema changes to the database |
| `bun run db:studio` | Open Drizzle Studio |
| `bun run db:generate` | Generate database migrations |
| `bun run db:migrate` | Run database migrations |
