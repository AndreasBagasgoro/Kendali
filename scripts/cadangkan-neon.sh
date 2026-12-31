#!/usr/bin/env bash
# Menyalin database Neon ke data/cadangan/ (diabaikan git). Jalankan dari Git Bash:
#   bash scripts/cadangkan-neon.sh
# Alamat database dibaca dari apps/api/.env.neon. Docker harus menyala.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."

DATABASE_URL=$(sed -nE "s/^DATABASE_URL *= *[\"']?([^\"'[:space:]]+).*/\1/p" apps/api/.env.neon | head -n 1)
if [ -z "$DATABASE_URL" ]; then
  echo "DATABASE_URL tidak ada di apps/api/.env.neon" >&2
  exit 1
fi
export DATABASE_URL

mkdir -p data/cadangan
hasil="data/cadangan/neon-$(date +%Y%m%d-%H%M%S).sql.gz"
trap 'rm -f "$hasil.sementara"' EXIT

# "pg_attver" hanya dikenal Neon; bila ikut, cadangan gagal dipulihkan di PostgreSQL biasa.
docker run --rm -e DATABASE_URL postgres:alpine \
  sh -c 'pg_dump --no-owner --no-privileges "$DATABASE_URL"' |
  sed -E '/^ALTER TABLE ONLY .* SET \(pg_attver=[0-9]+\);$/d' |
  gzip > "$hasil.sementara"
# Berkas yang terpotong tidak boleh dianggap cadangan.
gzip -dc "$hasil.sementara" | tail -n 10 | grep -q '^-- PostgreSQL database dump complete'

mv "$hasil.sementara" "$hasil"
echo "Cadangan tersimpan: $hasil ($(wc -c < "$hasil") byte)"
