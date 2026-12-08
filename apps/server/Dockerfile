# syntax=docker/dockerfile:1

FROM node:22-alpine AS builder
WORKDIR /app

RUN corepack enable

COPY package.json pnpm-workspace.yaml tsconfig.base.json ./
COPY pnpm-lock.yaml* ./
COPY packages/shared/package.json packages/shared/tsconfig.json ./packages/shared/
COPY apps/server/package.json apps/server/tsconfig.json ./apps/server/

RUN pnpm install --filter @bentodesk/server... --no-frozen-lockfile

COPY packages/shared/src ./packages/shared/src
COPY apps/server/src ./apps/server/src

RUN pnpm --filter @bentodesk/shared build && \
    pnpm --filter @bentodesk/server build && \
    pnpm --filter @bentodesk/server --prod deploy --legacy /prod && \
    test -f /prod/node_modules/@bentodesk/shared/dist/index.js

FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3100
ENV HOST=0.0.0.0
ENV DATA_DIR=/app/data

COPY --from=builder /prod ./
COPY --from=builder /app/apps/server/dist ./dist

RUN mkdir -p /app/data && chown -R node:node /app

USER node
EXPOSE 3100

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3100) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "dist/index.js"]
