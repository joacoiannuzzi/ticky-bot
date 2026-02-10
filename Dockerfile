# ---- Base ----
FROM oven/bun:1.3.3 AS base
WORKDIR /app

# ---- Dependencies ----
FROM base AS deps

# Copy workspace package files for dependency resolution
COPY package.json bun.lock turbo.json ./
COPY apps/web/package.json ./apps/web/
COPY packages/api/package.json ./packages/api/
COPY packages/auth/package.json ./packages/auth/
COPY packages/bot/package.json ./packages/bot/
COPY packages/config/package.json ./packages/config/
COPY packages/db/package.json ./packages/db/
COPY packages/env/package.json ./packages/env/
COPY packages/shared/package.json ./packages/shared/

# --ignore-scripts: skip lefthook (needs git) and better-sqlite3 (needs python/node-gyp)
RUN bun install --frozen-lockfile --ignore-scripts

# ---- Build ----
FROM base AS build

COPY --from=deps /app/node_modules ./node_modules
COPY . .

RUN CI=1 bun run build

# ---- Production ----
FROM oven/bun:1.3.3-slim
WORKDIR /app

# Copy only the Nitro bundled output (includes server + migrations)
COPY --from=build /app/apps/web/.output ./.output

RUN mkdir -p /app/data

ENV NODE_ENV=production
ENV PORT=3001

EXPOSE 3001

CMD ["bun", "run", ".output/server/index.mjs"]
