# Build dari root repo: docker build -f apps/api/Dockerfile .

FROM node:24-alpine AS builder
# Samakan versi pnpm dengan yang dipakai saat membuat pnpm-lock.yaml.
RUN npm install --global pnpm@11.15.1
WORKDIR /app

# Dependensi dipasang lebih dulu supaya tersimpan di cache selama lockfile tidak berubah.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY packages/shared-schema/package.json packages/shared-schema/
RUN pnpm install --frozen-lockfile --filter "api..."

COPY packages/shared-schema packages/shared-schema
COPY apps/api apps/api
RUN pnpm --filter @kendali/shared-schema build \
 && pnpm --filter api build:ts
# Sisakan dependensi produksi saja, tetap dengan versi dari lockfile.
RUN rm -rf node_modules apps/api/node_modules packages/shared-schema/node_modules \
 && pnpm install --frozen-lockfile --prod --offline --filter "api..."

FROM node:24-alpine AS runner
ENV NODE_ENV=production
WORKDIR /app/apps/api
COPY --from=builder /app/node_modules /app/node_modules
COPY --from=builder /app/packages/shared-schema/package.json /app/packages/shared-schema/
COPY --from=builder /app/packages/shared-schema/dist /app/packages/shared-schema/dist
COPY --from=builder /app/packages/shared-schema/node_modules /app/packages/shared-schema/node_modules
COPY --from=builder /app/apps/api/package.json ./
COPY --from=builder /app/apps/api/node_modules ./node_modules
COPY --from=builder /app/apps/api/dist ./dist

USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT:-3000}/api/v1/health" || exit 1

CMD ["node", "dist/server.js"]
