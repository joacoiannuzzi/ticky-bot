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
