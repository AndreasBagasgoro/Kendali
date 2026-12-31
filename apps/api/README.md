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

## Server online

API berjalan di Vercel (`vercel.json`, pintu masuknya `src/vercel.ts`) dan datanya di Neon.
Push ke branch `mobile` langsung mengganti server, jadi urutannya:

1. Bila ada migrasi baru, jalankan dulu ke Neon memakai alamat *direct* (tanpa `-pooler`):
   `DATABASE_URL="<alamat direct>" pnpm run db:migrate`
2. Push branch `mobile`.

Pendaftaran akun baru tertutup. Untuk membukanya, tambahkan `REGISTRATION_OPEN=true` di
Environment Variables pada dashboard Vercel lalu Redeploy. Setelah selesai, hapus dan Redeploy lagi.
