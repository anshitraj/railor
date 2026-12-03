# Railor web (apps/web) for Cloud Run. Build from the repository root:
#   docker build -f deploy/web/Dockerfile .
# NEXT_PUBLIC_* values are compiled into the browser code, so they are build arguments.
# Everything secret is given to the running service, never to the image.

FROM node:24-slim AS build
WORKDIR /repo
ENV CI=1 NEXT_TELEMETRY_DISABLED=1
RUN corepack enable && corepack prepare pnpm@9.12.0 --activate

# Download dependencies from the lockfile alone, so source edits reuse this layer.
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
RUN pnpm fetch
COPY . .
RUN pnpm install --offline --frozen-lockfile

ARG NEXT_PUBLIC_APP_URL=https://www.railor.xyz
ARG NEXT_PUBLIC_POSTHOG_KEY=
ARG NEXT_PUBLIC_POSTHOG_UI_HOST=
ARG NEXT_PUBLIC_SENTRY_DSN=
ARG POSTHOG_REGION=us
# Empty optional values are removed so the code's own defaults apply. No database at build time.
RUN set -e; \
    [ -n "$NEXT_PUBLIC_POSTHOG_KEY" ] || unset NEXT_PUBLIC_POSTHOG_KEY; \
    [ -n "$NEXT_PUBLIC_POSTHOG_UI_HOST" ] || unset NEXT_PUBLIC_POSTHOG_UI_HOST; \
    [ -n "$NEXT_PUBLIC_SENTRY_DSN" ] || unset NEXT_PUBLIC_SENTRY_DSN; \
    DATABASE_URL= RAILOR_STANDALONE=1 NODE_OPTIONS=--max-old-space-size=6144 pnpm --filter @railor/web build

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=8080 HOSTNAME=0.0.0.0 SNAPSHOT_DIR=/tmp/snapshots
COPY --from=build --chown=node:node /repo/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=node:node /repo/apps/web/public ./apps/web/public
USER node
EXPOSE 8080
CMD ["node", "apps/web/server.js"]
