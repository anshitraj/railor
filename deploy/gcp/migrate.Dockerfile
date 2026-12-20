FROM mirror.gcr.io/library/node:24-slim
WORKDIR /repo
ENV CI=1
RUN corepack enable && corepack prepare pnpm@9.12.0 --activate
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY packages/database/package.json packages/database/
COPY packages/types/package.json packages/types/
RUN pnpm install --filter @railor/database... --frozen-lockfile
COPY packages/database/src/ packages/database/src/
COPY packages/database/drizzle/ packages/database/drizzle/
COPY packages/types/src/ packages/types/src/
WORKDIR /repo/packages/database
ENV NODE_ENV=production
USER node
ENTRYPOINT ["node","--import","tsx","src/migrate-run.ts"]
CMD ["--dry-run"]
