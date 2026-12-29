# Tahap 1: Keuangan Inti — Rencana Implementasi

> **Untuk agent pelaksana:** SUB-SKILL WAJIB: superpowers:subagent-driven-development atau superpowers:executing-plans. Langkah memakai kotak centang (`- [ ]`).

**Tujuan:** Pengguna bisa membuat akun uang, mencatat pemasukan, pengeluaran, dan transfer, menyamakan saldo, serta melihat riwayatnya dari ponsel.

**Arsitektur:** Saldo disimpan di `accounts.current_balance` dan selalu diubah dalam transaksi database yang sama dengan barisnya di `transactions`, setelah akun dikunci. Semua perhitungan uang dilakukan oleh PostgreSQL (`numeric`), bukan JavaScript. Mobile hanya memformat teks dan memanggil API.

**Teknologi:** Fastify 5, Drizzle, PostgreSQL 18, Zod 3, Vitest; Expo SDK 58, React Query, NativeWind, Jest. Library baru hanya font Plus Jakarta Sans, pengganti Red Hat Display.

**Spec:** `docs/PRD.md` bagian 5.1, 7.2, 7.3, 7.14, dan 8.

**Cakupan:** AK-1, AK-2, AK-3, TR-1, TR-2, TR-3, TR-4. TR-5 (tag dan pencarian) serta anggaran tidak termasuk.

## Batasan global

- Setiap kueri dibatasi `user_id`; data milik orang lain dibalas **404**, dan ini diuji di setiap modul.
- Uang dikirim sebagai teks desimal, misalnya `"150000"` atau `"150000.50"`. Maksimal 13 angka sebelum koma dan 2 sesudahnya. Dilarang memakai `Number` atau `parseFloat` untuk menghitung uang.
- `amount` selalu > 0; arah ditentukan oleh `type`.
- Batas hari mengikuti zona waktu pengguna.
- Satu mata uang per pengguna. Mata uang akun disalin dari profil saat akun dibuat.
- Format balasan tetap `{ success, data }` atau `{ success, error: { code, message } }`, pesan berbahasa Indonesia.
- Nominal dan catatan tidak ditulis ke log.
- Mobile dapat dipakai pada lebar 360 dp, area sentuh minimal 44, dengan keadaan memuat, kosong, dan gagal di setiap layar.
- Kunci akun selalu diambil berurutan menurut `account_id` supaya dua transfer berlawanan arah tidak saling mengunci.
- **Git dikerjakan pengguna.** Agent hanya mengubah file dan mengusulkan pesan commit. Semua task dikerjakan di branch `mobile`, karena lockfile branch `api` tidak memuat library mobile.
- **Minta izin** sebelum menjalankan migrasi pada `kendali_db` dan sebelum memasang library.

## Fokus tinjauan

1. Dua pengeluaran dari akun yang sama dikirim bersamaan: kedua nominal harus mengurangi saldo (Task 5).
2. Transaksi diubah ke akun lain: saldo akun lama kembali dan akun baru berkurang (Task 5).
3. Transaksi lama pada akun yang sudah diarsipkan: catatannya masih bisa diubah dan masih bisa dihapus (Task 5).
4. Hari sudah berganti di Jayapura tetapi belum di Jakarta: "hari ini" mengikuti zona waktu pengguna (Task 5).
5. Koneksi putus setelah tombol Simpan ditekan, lalu pengguna menekan lagi: hanya satu transaksi tercatat (Task 5 dan 10).

## Kontrak API

| Endpoint | Isi permintaan | Hasil |
|---|---|---|
| `GET /accounts` | | Semua akun, termasuk arsip |
| `POST /accounts` | `name, type, initialBalance?` | 201, akun |
| `PATCH /accounts/:id` | `name?, type?, isArchived?` | akun |
| `DELETE /accounts/:id` | | pesan; hanya bila akun belum punya riwayat |
| `POST /accounts/:id/adjust` | `actualBalance` | akun |
| `GET /categories` | | Semua kategori |
| `POST /categories` | `name, type, icon?, color?` | 201, kategori |
| `PATCH /categories/:id` | `name?, icon?, color?` | kategori |
| `DELETE /categories/:id?moveTo=` | | pesan |
| `GET /transactions` | `from, to, accountId, categoryId, type, cursor, limit` | `{ items, nextCursor }` |
| `POST /transactions` | lihat Task 2 | 201, atau 200 bila permintaan ulang |
| `GET`, `PUT`, `DELETE /transactions/:id` | | transaksi / pesan |
| `GET /transactions/summary` | `from, to` | `{ income, expense, adjustment }` |

Kode error baru: `ACCOUNT_NOT_FOUND` 404, `ACCOUNT_ARCHIVED` 409, `ACCOUNT_IN_USE` 409, `CATEGORY_NOT_FOUND` 404, `CATEGORY_EXISTS` 409, `CATEGORY_IN_USE` 409, `CATEGORY_TYPE_MISMATCH` 400, `SAME_ACCOUNT` 400, `TRANSACTION_NOT_FOUND` 404, `TYPE_LOCKED` 400, `DATE_IN_FUTURE` 400, `AMOUNT_TOO_LARGE` 400, `CURRENCY_LOCKED` 409.

---

### Task 1: Skema dan migrasi

**File:** ubah `apps/api/src/modules/finance/schema/{account,category,transaction}.schema.ts`, `users/schema/users.schema.ts`; buat migrasi `apps/api/drizzle/*_core_finance`; tes `apps/api/test/schema.test.ts`.

**Menghasilkan:** enum `transaction_type` ditambah `adjustment_in` dan `adjustment_out`; kolom `transactions.client_request_id uuid null`; `updated_at` berubah otomatis (`$onUpdate`).

- [x] Tulis tes yang gagal: nominal 0 atau negatif ditolak database; `(user_id, client_request_id)` unik; nama kategori unik per pengguna dan jenis tanpa membedakan huruf besar; `updated_at` berubah setelah `update`.
- [x] Jalankan `pnpm --filter api test`. Harapan: tes baru gagal.
- [x] Tambahkan `CHECK (amount > 0)`, `CHECK (fee_amount >= 0)`, indeks unik di atas, dan indeks `transactions (user_id, tx_date desc, created_at desc, transaction_id desc)`, `(account_id)`, `(category_id)`. Jangan menyebut nilai enum baru di dalam migrasi yang sama; PostgreSQL menolaknya.
- [x] Buat migrasi dengan `db:generate`. Tambahkan pengisian kategori bawaan (daftar di Task 4, beserta kunci ikonnya) untuk pengguna yang belum punya kategori.
- [x] Jalankan tes lagi. Harapan: lulus.
- [x] **Berhenti:** minta izin menjalankan migrasi pada `kendali_db`.

### Task 2: Skema bersama

**File:** buat `packages/shared-schema/src/{money,finance}.ts`; tes `apps/api/test/finance-schema.test.ts`.

**Menghasilkan:**
- `moneySchema` (> 0), `balanceSchema` (boleh negatif), `dateSchema` (`YYYY-MM-DD`, tanggal nyata, minimal `2000-01-01`)
- `createAccountSchema`, `updateAccountSchema`, `adjustBalanceSchema`, `createCategorySchema`, `updateCategorySchema`
- `transactionInputSchema`: pilihan menurut `type`
  - `income`, `expense`: `accountId, categoryId, amount, txDate, note?`
  - `transfer`: `accountId, toAccountId, amount, feeAmount?, txDate, note?`
- `createTransactionSchema` = isi di atas + `clientRequestId` (uuid); `listTransactionsSchema`

- [x] Tulis tes: `"0"`, `"-5"`, `"1.234"`, `"1e5"`, `"12345678901234"`, `"2026-02-30"` ditolak; `"150000"` dan `"0.01"` diterima; akun asal dan tujuan yang sama ditolak; catatan lebih dari 500 karakter ditolak.
- [x] Jalankan, pastikan gagal; tulis skemanya; jalankan lagi, pastikan lulus.

### Task 3: Akun dan penyesuaian saldo

**File:** isi `finance/{repository/account.repository,service/account.service,routes/account.routes,index}.ts`; ubah `app.ts`, `users/service/user.service.ts`; tes `apps/api/test/accounts.test.ts`.

**Menghasilkan:** `lockAccounts(userId, accountIds, tx)`, `applyToBalance(accountId, delta, tx)`, `hasAccounts(userId)`.

- [x] Tulis tes:
  - Akun baru dengan `initialBalance: "2500000"` mempunyai `currentBalance` `"2500000.00"` dan mata uang dari profil.
  - Saldo 100.000 disesuaikan ke 85.000 mencatat `adjustment_out` 15.000; ke 120.000 mencatat `adjustment_in`; ke nilai yang sama tidak mencatat apa pun.
  - Dua penyesuaian ke nilai yang sama secara bersamaan hanya membuat satu baris.
  - Akun arsip menolak penyesuaian dengan 409 dan bisa diaktifkan lagi.
  - Akun orang lain dibalas 404 di semua endpoint.
  - Mengganti mata uang profil setelah punya akun dibalas 409 `CURRENCY_LOCKED`.
- [x] Jalankan (gagal), implementasikan, jalankan lagi (lulus).

### Task 4: Kategori

**File:** isi `finance/{repository/category.repository,service/category.service,routes/category.routes}.ts`; ubah `users/service/user.service.ts`; tes `apps/api/test/categories.test.ts`.

**Menghasilkan:** `createDefaultCategories(userId, tx)`, dipanggil di transaksi database yang sama dengan pembuatan pengguna.

Bawaan pengeluaran: Makan & minum, Transportasi, Belanja, Tagihan, Kesehatan, Hiburan, Pendidikan, Lainnya. Bawaan pemasukan: Gaji, Bonus, Hadiah, Lainnya.

- [x] Tulis tes:
  - Pendaftaran lewat email dan Google sama-sama menghasilkan 12 kategori; bila pembuatannya gagal, pengguna tidak tersisa.
  - Nama yang sama dengan beda huruf besar dibalas 409.
  - Kategori yang dipakai tidak bisa dihapus tanpa `moveTo`; dengan `moveTo`, transaksinya pindah lalu kategori terhapus.
  - `moveTo` ke jenis yang berbeda, ke dirinya sendiri, atau ke milik orang lain ditolak.
- [x] Jalankan (gagal), implementasikan, jalankan lagi (lulus).

### Task 5: Pemasukan dan pengeluaran

**File:** isi `finance/{repository/transaction.repository,service/transaction.service,routes/transaction.routes}.ts`; buat `apps/api/test/finance-helpers.ts`; tes `apps/api/test/transactions.test.ts`.

**Memakai:** `lockAccounts`, `applyToBalance`.
**Menghasilkan:** `createTransaction`, `updateTransaction`, `deleteTransaction`; helper tes `expectBalancesMatch(userId)`, yang memastikan saldo = saldo awal + seluruh dampak transaksi.

- [x] Tulis tes (setiap tes diakhiri `expectBalancesMatch`):
  - Catat, ubah nominal, ubah akun, dan hapus mengubah saldo dengan benar.
  - Kegagalan di tengah proses tidak mengubah saldo maupun transaksi.
  - 20 pengeluaran bersamaan semuanya mengurangi saldo.
  - `clientRequestId` yang sama, berurutan maupun bersamaan, menghasilkan satu transaksi; balasan kedua 200 dengan transaksi yang sama.
  - Kategori harus sejenis dengan transaksi. Akun arsip ditolak untuk transaksi baru, tetapi transaksi lamanya masih bisa diubah catatannya dan dihapus.
  - Tanggal besok ditolak menurut zona waktu pengguna: pukul 16.00 UTC, tanggal berikutnya diterima di Jayapura dan ditolak di Jakarta.
  - Saldo yang melebihi batas kolom dibalas 400 `AMOUNT_TOO_LARGE`.
  - Penyesuaian saldo bisa dihapus, tetapi tidak bisa diubah.
- [x] Jalankan (gagal), implementasikan, jalankan lagi (lulus).

### Task 6: Transfer

**File:** ubah file transaksi dari Task 5; tes `apps/api/test/transfers.test.ts`.

Dua baris dengan `transfer_pair_id` yang sama. `client_request_id` dan `fee_amount` hanya pada baris `transfer_out`. Balasan setiap baris memuat `counterpartAccountId`.

- [x] Tulis tes:
  - Transfer 100.000 dengan biaya 2.500: asal −102.500, tujuan +100.000.
  - Mengubah atau menghapus lewat baris mana pun memengaruhi keduanya.
  - Transfer A→B dan B→A masing-masing 20 kali secara bersamaan selesai tanpa error, dan saldonya cocok.
  - Mengubah transfer menjadi pengeluaran dibalas 400 `TYPE_LOCKED`.
- [x] Jalankan (gagal), implementasikan, jalankan lagi (lulus).

### Task 7: Riwayat dan ringkasan

**File:** ubah file transaksi; tes `apps/api/test/transaction-list.test.ts`.

Urutan: `tx_date`, `created_at`, `transaction_id`, semuanya terbaru dulu. `cursor` memuat ketiganya dengan ketelitian mikrodetik. `limit` bawaan 30, maksimal 100. Tanpa filter akun, baris `transfer_in` disembunyikan agar transfer tampil sekali; dengan filter akun, tampil baris milik akun itu.

- [x] Tulis tes:
  - Setiap filter dan gabungannya; 65 transaksi pada tanggal yang sama terbaca lengkap tanpa ganda, juga bila ada yang dihapus di antara dua halaman.
  - Ringkasan: biaya transfer masuk pengeluaran, transfer tidak dihitung, penyesuaian terpisah.
  - Perubahan total saldo = pemasukan − pengeluaran ± penyesuaian (aturan 5.1).
  - Data orang lain tidak pernah muncul.
- [x] Jalankan (gagal), implementasikan, jalankan lagi (lulus).
- [x] Ukur `GET /transactions` dan `/summary` dengan 10.000 transaksi di database tes. Harapan: p95 ≤ 500 ms.
- [x] Jalankan `docker build` dan seluruh tes API.

### Task 8: Desain layar

**File:** `Kendali.figcraft`, bagian baru "Tahap 1", memakai komponen dan warna Kendali 3.

- [x] Rancang pada lebar 360: tab **Uang** (terisi dan kosong), Tambah akun, Detail akun, Sesuaikan saldo, Catat transaksi (pengeluaran dan transfer), Pilih tanggal, Riwayat dengan filter, Kategori, serta Hapus kategori dan pindahkan transaksinya.
- [x] Periksa area sentuh, kontras, teks terpotong, dan nominal panjang seperti Rp1.234.567.890.
- [x] **Berhenti:** minta persetujuan desain.

### Task 9: Mobile — tab Uang dan akun

**File:** buat `src/lib/{money,date,finance}.ts`, `src/app/(app)/(tabs)/money.tsx`, `src/app/(app)/account/{new,[id],[id]/edit,[id]/adjust}.tsx`; ubah `tab-bar.tsx`, `queries.ts`; tes `test/{money,date}.test.ts`, `test/account-screens.test.tsx`.

**Menghasilkan:** `formatMoney("150000.00")` → `Rp150.000`; `parseMoneyInput("150.000")` → `"150000"`; `todayDate(timezone)` → `YYYY-MM-DD`; `useAccounts`, `useCategories`, `useTransactions`; `refreshFinance()` untuk memuat ulang semua data uang.

- [x] Tulis tes: format nominal 13 angka tanpa pembulatan, nilai negatif, dan sen; pengguna tanpa akun melihat ajakan membuat akun; tambah, ubah, arsipkan, hapus (akun tanpa riwayat), dan sesuaikan saldo; galat server tampil di formulir; keadaan tanpa internet.
- [x] Jalankan (gagal), implementasikan, jalankan lagi (lulus). Tiga tab muat pada lebar 360.

### Task 10: Mobile — catat transaksi

**File:** buat `src/app/(app)/transaction/{new,[id]}.tsx`, `src/components/{amount-field,picker-sheet,calendar-sheet}.tsx`; tes `test/transaction-screens.test.tsx`.

- [ ] Tulis tes:
  - Pengeluaran tercatat dengan isian minimum: nominal dan kategori. Akun terakhir dipakai dan tanggal hari ini terisi otomatis.
  - Transfer dengan biaya admin; ubah; hapus dengan konfirmasi.
  - Koneksi putus lalu Simpan ditekan lagi mengirim `clientRequestId` yang sama; transaksi berikutnya memakai yang baru.
  - Akun arsip tidak muncul di pilihan; tanggal setelah hari ini tidak bisa dipilih.
- [ ] Jalankan (gagal), implementasikan, jalankan lagi (lulus).

### Task 11: Mobile — riwayat dan kategori

**File:** buat `src/app/(app)/transactions.tsx`, `src/app/(app)/category/{index,new,[id]}.tsx`; ubah `settings.tsx`; tes `test/history-screens.test.tsx`, `test/category-screens.test.tsx`.

- [ ] Tulis tes: halaman berikutnya dimuat saat digulir; filter bisa digabung dan dihapus; hasil kosong dibedakan dari belum ada transaksi; tambah, ubah, dan hapus kategori beserta pemindahan transaksinya.
- [ ] Jalankan (gagal), implementasikan, jalankan lagi (lulus).

### Task 12: Pemeriksaan akhir

- [ ] Jalankan semua tes, tipe, lint, bundle Android, dan `docker build`.
- [ ] Coba seluruh alur di browser lebar 360 dengan database tes.
- [ ] Pengguna mencoba di ponsel: buat akun, catat pengeluaran, transfer, sesuaikan saldo, matikan API lalu simpan. Sekalian selesaikan uji Task 8 Tahap 0 yang ditunda.
- [ ] Tinjau seluruh perubahan, lalu perbaiki temuan penting dengan tes.

## Selesai bila

- [ ] AK-1 sampai AK-3 dan TR-1 sampai TR-4 terpenuhi.
- [ ] Baris tabel 5.1 untuk pemasukan, pengeluaran, transfer, biaya admin, dan sesuaikan saldo punya tes otomatis.
- [ ] Saldo setiap akun selalu sama dengan saldo awal ditambah riwayatnya.
