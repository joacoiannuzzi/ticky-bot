# ---- Base ----
FROM oven/bun:1.3.3 AS base
WORKDIR /app

# ---- Package files ----
# Collect all package.json files preserving directory structure
FROM base AS packages
COPY . .
RUN find apps packages -name 'package.json' -not -path '*/node_modules/*' | xargs -I{} sh -c 'mkdir -p "/tmp/pkg/$(dirname "{}")" && cp "{}" "/tmp/pkg/{}"'

# ---- Dependencies ----
FROM base AS deps

# Copy root workspace config
COPY package.json bun.lock turbo.json ./
# Copy all workspace package.json files
COPY --from=packages /tmp/pkg/ ./

# --ignore-scripts: skip lefthook (needs git) and better-sqlite3 (needs python/node-gyp)
RUN bun install --frozen-lockfile --ignore-scripts --linker=hoisted

# ---- Build ----
FROM base AS build

COPY --from=deps /app/ ./
COPY . .

RUN CI=1 bun run build

# ---- Production ----
FROM oven/bun:1.3.3-slim
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3001

COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/apps ./apps
COPY --from=deps /app/packages ./packages
COPY --from=build /app/server.ts ./apps/web/server.ts
COPY --from=build /app/apps/web/dist ./apps/web/dist

RUN mkdir -p /app/data

EXPOSE 3001

CMD ["bun", "--cwd", "apps/web", "server.ts"]
