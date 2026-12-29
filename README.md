# Kendali

Aplikasi pribadi untuk mengatur keuangan, target tabungan, dan kebiasaan.

| Folder | Isi |
|---|---|
| `apps/api` | API (Fastify, Drizzle, PostgreSQL) |
| `apps/mobile` | Aplikasi Android dan iPhone (Expo) |
| `apps/web` | Dashboard web, dikerjakan setelah tahap 2 |
| `packages/shared-schema` | Aturan validasi yang dipakai bersama |
| `docs` | PRD dan rencana kerja |

Yang diperlukan: Node 24, pnpm 11, dan Docker.

## Menjalankan di komputer

1. Pasang dependensi dari folder utama: `pnpm install`
2. Salin `apps/api/.env.example` menjadi `apps/api/.env` dan `apps/mobile/.env.example` menjadi `apps/mobile/.env`, lalu isi nilainya.
3. Nyalakan database: `docker compose up -d postgres`
4. Buat tabel: `pnpm --filter api db:migrate`
5. Nyalakan API: `pnpm --filter @kendali/shared-schema build`, lalu `pnpm --filter api dev`
6. Buka <http://localhost:3000/api/v1/health> untuk memastikan API berjalan.

PostgreSQL Kendali memakai port **5433** di komputer supaya tidak bentrok dengan PostgreSQL lain di 5432.

## Menjalankan di ponsel

1. Sambungkan ponsel dan komputer ke Wi-Fi yang sama.
2. Nyalakan API. Aplikasi otomatis memakai alamat komputer yang menjalankan Expo, jadi `.env` tidak perlu diubah saat berganti Wi-Fi.
3. Jalankan `pnpm --filter mobile start --go --clear`, lalu pindai barcode dengan Expo Go.
4. Kalau development build sudah terpasang, hilangkan `--go` dan pindai barcode dari aplikasi Kendali.
5. Kalau tidak bisa terhubung, cari alamat IPv4 komputer dengan `ipconfig`, lalu buka `http://ALAMAT_IP:3000/api/v1/health` di browser ponsel. Kalau tidak terbuka, periksa Wi-Fi dan firewall.

Login Google hanya tersedia di development build, tidak di Expo Go.

## Melihat tampilan di browser

Hanya untuk mempercepat pengecekan, bukan untuk pengguna. Nyalakan API dan Expo, lalu buka <http://localhost:8081>. Harus lewat `localhost`, bukan alamat IP. Sesi hilang saat tab ditutup, dan login Google tidak tersedia.

## Membuat aplikasi untuk ponsel

Jalankan dari `apps/mobile`. Perintah ini mengirim kode ke layanan build Expo.

| Perintah | Hasil |
|---|---|
| `pnpm dlx eas-cli build --platform android --profile development` | Aplikasi untuk pengembangan, memuat kode dari komputer |
| `pnpm dlx eas-cli build --platform android --profile preview` | APK yang berjalan sendiri untuk dicoba |
| `pnpm dlx eas-cli build --platform android --profile production` | Berkas untuk Google Play |

File `.env` tidak ikut dikirim. Isi variabel `preview` dan `production` lewat `eas env:set`. Kedua profil itu memerlukan API dengan alamat `https`.

## Menjalankan API di Docker

```bash
docker compose up --build
```

API tersedia di <http://localhost:8080/api/v1/health>. Migrasi tetap dijalankan dari komputer dengan `pnpm --filter api db:migrate`.

## Variabel `.env`

### `apps/api/.env`

| Variabel | Wajib | Keterangan |
|---|---|---|
| `DATABASE_URL` | Ya | Alamat database dari komputer, port 5433 |
| `DB_URL` | Untuk Docker | Alamat database dari dalam Docker: host `postgres`, port 5432 |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | Untuk Docker | Akun dan nama database saat container pertama kali dibuat |
| `JWT_SECRET` | Ya | Teks acak, minimal 32 karakter |
| `GOOGLE_CLIENT_ID` | Tidak | Client ID Web dari Google Console |
| `PORT` | Tidak | Bawaan 3000 |
| `NODE_ENV` | Tidak | `development` atau `production` |

### `apps/mobile/.env`

| Variabel | Wajib | Keterangan |
|---|---|---|
| `EXPO_PUBLIC_API_URL` | Ya | Alamat API, diakhiri `/api/v1` |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | Tidak | Sama dengan `GOOGLE_CLIENT_ID` di API |
| `GOOGLE_IOS_URL_SCHEME` | Untuk iPhone | Client ID iOS yang dibalik |

## Pemeriksaan

```bash
docker compose --profile test up -d postgres-test
pnpm --filter api test
pnpm --filter api typecheck
pnpm --filter mobile test
pnpm --filter mobile typecheck
pnpm --filter mobile lint
```
