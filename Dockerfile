# ==============================================================================
# Dockerfile — sgrai-api (Next.js + Socket.io custom server)
# Multi-stage build: deps → prod-deps → builder → runner (sin devDependencies)
# ==============================================================================

# -- Etapa 1: Dependencias completas (build) --
FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts

# -- Etapa 1b: Solo dependencias de producción --
FROM node:24-alpine AS prod-deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts

# -- Etapa 2: Build --
FROM node:24-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build && \
    npx esbuild src/server.ts --bundle --platform=node --target=node24 --format=cjs --outfile=dist/server.cjs --packages=external

# -- Etapa 3: Runtime --
FROM node:24-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

RUN apk upgrade --no-cache && \
    apk add --no-cache ffmpeg && \
    rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
           /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
           /opt/yarn* /usr/local/bin/yarn /usr/local/bin/yarnpkg

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

# Next.js standalone output (pages/routes compilados)
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
# Custom server compilado y scripts operativos
COPY --from=builder --chown=nextjs:nodejs /app/dist/server.cjs ./dist/server.cjs
COPY --from=builder --chown=nextjs:nodejs /app/scripts/db ./scripts/db
COPY --from=builder --chown=nextjs:nodejs /app/scripts/ops ./scripts/ops
COPY --from=builder --chown=nextjs:nodejs /app/package.json ./
COPY --from=builder --chown=nextjs:nodejs /app/next.config.ts ./
# Solo dependencias de producción (sin tsx, vitest, typescript ni devDependencies)
COPY --from=prod-deps --chown=nextjs:nodejs /app/node_modules ./node_modules

# Directorio de almacenamiento persistente de evidencias multimedia
RUN mkdir -p /app/uploads/evidencia && chown -R nextjs:nodejs /app

USER nextjs

EXPOSE 4001
ENV PORT=4001
ENV HOSTNAME="0.0.0.0"
ENV UPLOAD_DIR="/app/uploads"

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD sh -c 'wget -qO- "http://127.0.0.1:${PORT:-4001}/api/health" >/dev/null 2>&1 || exit 1'

CMD ["node", "dist/server.cjs"]
