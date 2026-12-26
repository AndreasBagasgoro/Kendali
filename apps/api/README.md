# API Kendali

Fastify, Drizzle, dan PostgreSQL.

1. Salin `.env.example` menjadi `.env`, lalu isi nilainya.
2. `pnpm install`
3. `pnpm run db:migrate`
4. `pnpm run dev`

## Tes

Tes memakai database terpisah yang datanya hanya di memori:

```bash
docker compose --profile test up -d postgres-test   # dari root repo
pnpm test
pnpm run typecheck
```
