# Concordium x402 facilitator (testnet only). Built from the repository root:
#   docker build -f apps/facilitator/Dockerfile .
# No key is ever part of this image; the sponsor key file is mounted at run time.
FROM node:24-bookworm-slim AS deps
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
RUN corepack enable && corepack prepare pnpm@11.15.1 --activate
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json ./apps/api/package.json
COPY apps/web/package.json ./apps/web/package.json
COPY apps/facilitator/package.json ./apps/facilitator/package.json
COPY packages/shared/package.json ./packages/shared/package.json
RUN pnpm install --filter facilitator --frozen-lockfile

FROM deps AS builder
COPY apps/facilitator ./apps/facilitator
RUN pnpm config set verify-deps-before-run false && \
    pnpm --filter facilitator build && \
    pnpm --filter facilitator deploy --prod --legacy /deploy

FROM node:24-bookworm-slim AS production
ENV NODE_ENV=production
WORKDIR /app
COPY --from=builder /deploy/node_modules ./node_modules
COPY --from=builder /deploy/package.json ./package.json
COPY --from=builder /repo/apps/facilitator/dist ./dist
USER node
CMD ["node", "dist/main.js"]
