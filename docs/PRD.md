# PRD Kendali: Personal OS

| | |
|---|---|
| **Status** | Draf 1, menunggu tinjauan |
| **Tanggal** | 27 Desember 2026 |
| **Cakupan** | Seluruh produk: rancangan awal dan tiga fitur tambahan |
| **Platform** | Aplikasi iOS dan Android (React Native, Expo) sebagai aplikasi utama; dashboard web (React) sebagai pendamping; satu API bersama (Fastify, PostgreSQL) |

## 1. Ringkasan

Kendali menyatukan **keuangan, target tabungan, dan kebiasaan** dalam satu aplikasi. Layar utamanya menjawab dua pertanyaan setiap hari: *berapa yang aman saya belanjakan?* dan *apa yang perlu saya lakukan hari ini?*

Tiga fitur tambahan yang sudah dipilih:

1. **Utang-piutang dan split bill:** uang yang ditalangi atau dipinjam tidak merusak catatan pengeluaran.
2. **Aman dibelanjakan hari ini:** satu angka harian yang sudah memperhitungkan tagihan, utang, dan tabungan.
3. **Habit yang menabung:** habit yang selesai menambah janji menabung ke sebuah target.

**Kondisi saat ini:** kode autentikasi dan profil sudah ada di API. Modul lain baru berupa skema database, aplikasi mobile belum ada, dan web masih template bawaan.

**Pembagian peran:** mobile untuk pemakaian harian dan dashboard ringkas; web untuk laporan mendalam, tabel transaksi, ubah massal, dan ekspor. Semua angka dihitung di API agar keduanya selalu sama.

## 2. Masalah

Catatan uang, target, dan kebiasaan biasanya tersebar di beberapa aplikasi, sehingga hubungan di antaranya tidak terlihat. Saldo rekening juga menyesatkan: sebagian sudah terikat tagihan, utang, atau tabungan, dan uang talangan untuk teman tercatat seolah-olah pengeluaran pribadi. Akibatnya, orang sulit tahu berapa yang benar-benar boleh dipakai dan niat menabung tidak terhubung ke tindakan harian.

> **Catatan bukti:** belum ada riset pengguna. Masalah ini masih hipotesis dan perlu diuji lewat pemakaian sendiri, lalu 5–10 pengguna awal.

### Pengguna sasaran

| Persona | Kebutuhan utama |
|---|---|
| **Pengguna bergaji tetap** | Uang cukup sampai gajian berikutnya |
| **Pengguna berpenghasilan tidak tetap** (mahasiswa, freelancer) | Batas belanja tanpa bergantung pada tanggal gajian |
| **Penalang** yang sering membayar dulu untuk teman | Tahu siapa yang belum membayar, tanpa mengacaukan anggaran |

Satu orang bisa masuk lebih dari satu persona.

## 3. Tujuan

| # | Tujuan | Ukuran keberhasilan |
|---|---|---|
| T1 | Pengguna mencatat keuangan secara rutin | ≥ 50% pengguna aktif mencatat transaksi pada ≥ 4 hari per minggu |
| T2 | Angka di Kendali bisa dipercaya | Median selisih saat "sesuaikan saldo" ≤ 5% dari saldo akun |
| T3 | Pengguna membelanjakan uang sesuai batas | ≥ 60% hari aktif berakhir dalam batas aman |
| T4 | Habit berujung pada tabungan nyata | ≥ 60% nilai janji menabung direalisasikan |
| T5 | Uang talangan tidak terlupakan | ≥ 70% piutang selesai dalam 30 hari |

Semua angka adalah hipotesis awal dan ditinjau setelah ada data satu bulan.

## 4. Bukan tujuan

- **Memindahkan uang.** Kendali hanya mencatat; transfer dilakukan pengguna di bank atau e-wallet.
- **Sinkronisasi bank otomatis.** Integrasi dan kewajiban kepatuhannya terlalu besar untuk versi pertama.
- **Split bill antar akun Kendali.** Teman cukup dicatat namanya, sehingga fitur berguna walau dipakai sendirian.
- **Banyak mata uang.** Versi pertama memakai satu mata uang per pengguna, agar total saldo tidak memerlukan kurs.
- **Investasi, pajak, dan akuntansi usaha.** Ini kebutuhan yang berbeda dari pengelolaan uang harian.
- **Tugas, kalender, dan catatan.** Ditunda sampai tiga pilar terbukti dipakai.
- **Semua fitur mobile di web.** Check-in habit dan split bill lebih sering dipakai dari ponsel.
- **Mode offline.** Versi pertama memerlukan internet; tanpa koneksi, sesi tetap ada dan pengguna bisa mencoba lagi.

Ide yang sudah dipertimbangkan tetapi belum dipilih: catat cepat lewat teks, scan struk, pengelola langganan khusus, dan review mingguan.

## 5. Aturan keuangan

Bagian ini mengikat semua modul. Jika fitur lain bertentangan, aturan di sini yang berlaku.

### 5.1 Dampak setiap kejadian

| Kejadian | Saldo akun | Pemasukan | Pengeluaran | Piutang / utang |
|---|---|---|---|---|
| Pemasukan | + | + | | |
| Pengeluaran | − | | + | |
| Transfer antar akun | − asal, + tujuan | | | |
| Biaya admin transfer | − asal | | + | |
| Meminjamkan uang | − | | | Piutang + |
| Menerima pelunasan piutang | + | | | Piutang − |
| Meminjam uang | + | | | Utang + |
| Membayar utang | − | | | Utang − |
| Bagian saya dibayarkan teman | | | + | Utang + |
| Piutang diikhlaskan | | | + | Piutang − |
| Utang saya diikhlaskan | | + | | Utang − |
| Sesuaikan saldo | + atau − | | | |

- **Kekayaan bersih** = saldo semua akun aktif + piutang − utang.
- **Pemeriksaan:** perubahan kekayaan bersih = pemasukan − pengeluaran ± penyesuaian saldo.
- Penyesuaian saldo ditampilkan terpisah, tidak masuk pemasukan, pengeluaran, atau anggaran.

### 5.2 Contoh split bill

**Saya membayar Rp300.000 untuk 3 orang.** Saldo turun Rp300.000, pengeluaran naik Rp100.000, piutang naik Rp200.000. Saat kedua teman melunasi, saldo naik Rp200.000 dan pemasukan tidak berubah.

**Teman yang membayar.** Saldo saya tetap, pengeluaran naik Rp100.000, dan utang naik Rp100.000. Saat saya melunasi, saldo turun Rp100.000 dan pengeluaran tidak bertambah lagi.

### 5.3 Rumus aman dibelanjakan

```
dana bebas   = saldo akun yang diikutkan
             − tagihan berulang yang belum dibayar sampai akhir periode
             − utang yang jatuh tempo sampai akhir periode
             − dana target yang tersimpan di akun yang diikutkan
             − sisa kebutuhan tabungan periode ini

jatah hari ini = (dana bebas + belanja hari ini) ÷ sisa hari, termasuk hari ini
sisa hari ini  = jatah hari ini − belanja hari ini
```

- **Belanja hari ini** adalah pengeluaran dari akun yang diikutkan, tidak termasuk tagihan berulang. Nilainya ditambahkan kembali agar jatah tidak berubah setiap kali belanja.
- **Sisa kebutuhan tabungan** dihitung per target: nilai terbesar antara (rencana periode − kontribusi periode, minimal 0) dan janji menabung yang belum direalisasikan. Dengan begitu janji tidak dihitung dua kali.
- **Piutang dan pemasukan yang belum diterima tidak dihitung.**
- Tagihan dan utang yang lewat jatuh tempo tetap mengurangi dana bebas sampai dibayar.
- Tampilan dibulatkan ke bawah ke Rp1.000; perhitungan memakai nilai asli.

**Contoh:** saldo Rp2.500.000, tagihan Rp400.000, sisa kebutuhan tabungan Rp300.000, dan sisa 12 hari. Dana bebas Rp1.800.000, jadi jatah hari ini Rp150.000. Setelah belanja Rp45.000, sisa hari ini Rp105.000.

**Periode:** pengguna memilih *sampai gajian* (tanggal 1–31), *sampai akhir minggu*, atau *sampai akhir bulan*. Nilai awalnya sampai akhir bulan. Jika tanggal gajian tidak ada di bulan itu, dipakai hari terakhir bulan. Periode berakhir sehari sebelum gajian.

## 6. User story

**Semua pengguna**
- Sebagai pengguna, saya ingin mencatat pengeluaran dengan cepat agar tidak menundanya.
- Sebagai pengguna, saya ingin membetulkan saldo yang meleset agar tidak perlu mencari transaksi yang terlewat.
- Sebagai pengguna, saya ingin melihat uang dan habit hari ini dalam satu layar agar tahu apa yang perlu dilakukan.
- Sebagai pengguna baru, saya ingin dipandu membuat akun pertama agar layar utama tidak kosong.
- Sebagai pengguna, saya ingin mengekspor dan menghapus data saya agar tetap memegang kendali atasnya.

**Pengguna bergaji tetap**
- Saya ingin tahu batas belanja hari ini agar uang cukup sampai gajian.
- Saya ingin tagihan rutin diperhitungkan otomatis agar tidak terpakai.

**Pengguna berpenghasilan tidak tetap**
- Saya ingin memakai periode mingguan atau bulanan agar fitur tetap berguna tanpa tanggal gajian.

**Penalang**
- Saya ingin membagi tagihan agar hanya bagian saya yang dihitung sebagai pengeluaran.
- Saya ingin mencatat pelunasan sebagian agar sisa piutang selalu benar.
- Saya ingin mengikhlaskan piutang yang tidak akan kembali agar catatan saya jujur.

**Pembangun kebiasaan**
- Saya ingin habit yang selesai menambah tabungan agar kemajuannya terasa nyata.
- Saya ingin membatalkan check-in yang keliru agar janji menabungnya ikut batal.

## 7. Persyaratan

**P0** wajib untuk rilis fitur tersebut. **P1** menyusul segera setelahnya. **P2** belum dibuat, tetapi jangan sampai dipersulit oleh desain sekarang.

### 7.1 Autentikasi dan profil

| ID | Prioritas | Persyaratan | Kriteria penerimaan |
|---|---|---|---|
| AU-1 | P0 | Daftar, login email, login Google, perpanjang sesi, logout satu/semua perangkat | Alur berjalan dari aplikasi mobile; refresh token lama ditolak setelah diperbarui, kecuali percobaan ulang dalam 60 detik karena koneksi putus; pemakaian ulang setelah itu mencabut semua sesi |
| AU-2 | P0 | Tautkan dan lepas metode login | Google ditautkan dengan token native yang diverifikasi API; akun Google milik pengguna lain ditolak; metode login terakhir tidak bisa dilepas |
| AU-3 | P0 | Rahasia wajib dikonfigurasi | API menolak menyala bila `JWT_SECRET` kosong |
| AU-4 | P0 | Batasi percobaan login | Setelah 5 kali gagal dalam 15 menit per email dan IP, respons 429 |
| AU-5 | P0 | Pendaftaran bersifat atomik | Bila satu langkah gagal, tidak ada data pengguna tersisa; email sampai 255 karakter diterima |
| AU-6 | P0 | Aturan password seragam | Minimal 8 karakter saat daftar, ganti, dan tambah password |
| AU-7 | P0 | Login Google tanpa URL callback | Aplikasi mengirim ID token; API memverifikasinya dengan client ID dari konfigurasi, di lokal dan produksi |
| AU-8 | P1 | Verifikasi email dan lupa password | Tautan sekali pakai dan memiliki masa berlaku |
| AU-9 | P0 sebelum rilis publik | Ekspor dan hapus akun | Data keuangan bisa diunduh sebagai CSV; penghapusan mencakup semua modul dan bisa dilakukan dari dalam aplikasi |
| AU-10 | P0 sebelum rilis App Store | Login dengan Apple | Setara dengan login Google dan mendukung email tersembunyi |

### 7.2 Akun dan kategori

| ID | Prioritas | Persyaratan | Kriteria penerimaan |
|---|---|---|---|
| AK-1 | P0 | Buat, ubah, arsipkan, dan hapus akun kas, bank, e-wallet, atau lainnya | Akun arsip tidak bisa dipilih untuk transaksi baru, tetapi riwayatnya tetap ada; hanya akun tanpa riwayat yang bisa dihapus |
| AK-2 | P0 | Sesuaikan saldo | Pengguna memasukkan saldo nyata; sistem mencatat selisihnya sebagai penyesuaian |
| AK-3 | P0 | Kategori bawaan untuk pengguna baru, ditambah kategori sendiri | Kategori yang sudah dipakai hanya bisa dihapus setelah transaksinya dipindahkan |

### 7.3 Transaksi

| ID | Prioritas | Persyaratan | Kriteria penerimaan |
|---|---|---|---|
| TR-1 | P0 | Catat, ubah, dan hapus pemasukan serta pengeluaran | Saldo dan transaksi berubah bersama atau tidak sama sekali; nominal harus > 0 |
| TR-2 | P0 | Transfer antar akun dengan biaya admin | Dua baris berpasangan; mengubah atau menghapus satu sisi memengaruhi keduanya |
| TR-3 | P0 | Daftar dengan filter tanggal, akun, kategori, dan jenis | Memiliki paginasi; pengguna hanya melihat datanya sendiri |
| TR-4 | P0 | Cegah pencatatan ganda | Permintaan yang sama dikirim dua kali hanya membuat satu transaksi |
| TR-5 | P1 | Tag dan pencarian catatan | Bisa digabung dengan filter lain |
| TR-6 | P2 | Catat cepat dan scan struk | Pembuatan transaksi menerima sumber input selain formulir |

### 7.4 Transaksi berulang

| ID | Prioritas | Persyaratan | Kriteria penerimaan |
|---|---|---|---|
| BR-1 | P0 | Jadwal harian, mingguan, bulanan, dan tahunan | Tanggal 31 memakai hari terakhir pada bulan yang lebih pendek, lalu kembali ke 31 |
| BR-2 | P0 | Buat transaksi otomatis saat jatuh tempo | Tidak ada duplikat bila proses diulang; jadwal yang terlewat saat server mati dikejar |
| BR-3 | P0 | Jeda, lanjutkan, dan hapus jadwal | Transaksi yang sudah dibuat tidak ikut berubah |
| BR-4 | P1 | Mode konfirmasi untuk tagihan yang nominalnya berubah | Transaksi baru dibuat setelah nominal dikonfirmasi |

### 7.5 Anggaran

| ID | Prioritas | Persyaratan | Kriteria penerimaan |
|---|---|---|---|
| AN-1 | P0 | Batas per kategori, bulanan atau tahunan | Tidak boleh ada dua anggaran untuk kategori dan periode yang sama |
| AN-2 | P0 | Tampilkan terpakai dan sisa | Dihitung menurut aturan 5.1; split bill hanya menghitung bagian pengguna |
| AN-3 | P1 | Peringatan pada 80% dan 100% | Setiap ambang memberi satu notifikasi per periode |

### 7.6 Utang-piutang

| ID | Prioritas | Persyaratan | Kriteria penerimaan |
|---|---|---|---|
| UP-1 | P0 | Kontak cukup dengan nama | Tidak memerlukan akun Kendali |
| UP-2 | P0 | Catat utang atau piutang dengan jatuh tempo opsional | Saldo akun berubah sesuai 5.1; pemasukan dan pengeluaran tidak berubah |
| UP-3 | P0 | Pelunasan penuh atau dicicil | Tidak bisa melebihi sisa; status menjadi lunas saat sisa = 0 |
| UP-4 | P0 | Ikhlaskan sisa utang atau piutang | Dicatat sesuai 5.1 tanpa mengubah saldo akun |
| UP-5 | P0 | Ringkasan per kontak | Menampilkan total piutang, total utang, dan selisihnya |
| UP-6 | P1 | Salin pesan penagihan | Berisi nama, keperluan, dan sisa; pengguna mengirimnya sendiri |

### 7.7 Split bill

| ID | Prioritas | Persyaratan | Kriteria penerimaan |
|---|---|---|---|
| SB-1 | P0 | Bagi rata atau dengan nominal per orang | Total bagian harus sama dengan total tagihan; sisa pembulatan ditanggung pembayar |
| SB-2 | P0 | Pembayar bisa saya atau satu teman | Kedua contoh di 5.2 menghasilkan angka yang sama persis |
| SB-3 | P0 | Setiap bagian teman menjadi piutang | Muncul di ringkasan kontak dan bisa dicicil |
| SB-4 | P0 | Ubah atau hapus split bill | Ditolak dengan penjelasan bila sudah ada pelunasan |
| SB-5 | P1 | Pajak dan servis proporsional | Total tetap sama dengan tagihan |
| SB-6 | P2 | Pembagian per item dan beberapa pembayar | Model data tidak mengunci satu tagihan pada pembagian rata |

### 7.8 Target tabungan

| ID | Prioritas | Persyaratan | Kriteria penerimaan |
|---|---|---|---|
| TG-1 | P0 | Buat target dengan nominal, tenggat opsional, dan akun penyimpanan | Tenggat harus di masa depan |
| TG-2 | P0 | Tambah atau tarik kontribusi | Kontribusi bisa berupa transfer ke akun penyimpanan atau alokasi di akun yang sama; dana terkumpul tidak boleh negatif |
| TG-3 | P0 | Rencana tabungan per periode | Dipakai oleh rumus 5.3 |
| TG-4 | P0 | Status tercapai otomatis | Berubah saat dana terkumpul ≥ target |
| TG-5 | P1 | Milestone | Nominalnya tidak melebihi target dan selesai otomatis saat tercapai |

### 7.9 Kebiasaan

| ID | Prioritas | Persyaratan | Kriteria penerimaan |
|---|---|---|---|
| HB-1 | P0 | Habit harian, hari tertentu, atau beberapa kali seminggu | Hari di luar jadwal tidak dihitung terlewat; perubahan jadwal berlaku mulai hari itu |
| HB-2 | P0 | Check-in selesai atau dilewati, dan bisa dibatalkan | Maksimal satu log per habit per hari menurut zona waktu pengguna |
| HB-3 | P0 | Streak dan konsistensi | Hari yang dilewati tidak menambah maupun memutus streak; hari terlewat memutusnya |
| HB-4 | P0 | Arsipkan habit | Riwayat tetap tersimpan |
| HB-5 | P1 | Isi log hari sebelumnya, maksimal 7 hari | Streak dihitung ulang |

### 7.10 Habit yang menabung

| ID | Prioritas | Persyaratan | Kriteria penerimaan |
|---|---|---|---|
| HM-1 | P0 | Hubungkan satu habit ke satu target dengan nominal per check-in | Perubahan nominal hanya berlaku untuk check-in berikutnya |
| HM-2 | P0 | Check-in selesai membuat janji menabung | Satu check-in menghasilkan maksimal satu janji; saldo dan dana target belum berubah |
| HM-3 | P0 | Pembatalan check-in membatalkan janji yang belum direalisasikan | Janji yang sudah direalisasikan tetap, dan pengguna diberi tahu |
| HM-4 | P0 | Realisasikan janji sekaligus | Pengguna memilih transfer atau alokasi; semua janji terpilih menjadi satu kontribusi |
| HM-5 | P0 | Batalkan janji tanpa menabung | Tidak menghapus log habit |
| HM-6 | P1 | Pengingat realisasi mingguan | Hanya dikirim bila ada janji tertunda |

Bila target tercapai atau dihentikan, hubungan dengan habit berhenti dan pengguna diminta memilih target lain.

### 7.11 Aman dibelanjakan hari ini

| ID | Prioritas | Persyaratan | Kriteria penerimaan |
|---|---|---|---|
| AM-1 | P0 | Pilih periode dan akun yang diikutkan | Akun kas, bank, dan e-wallet ikut secara bawaan |
| AM-2 | P0 | Tampilkan jatah dan sisa hari ini | Contoh di 5.3 menghasilkan Rp150.000, lalu Rp105.000 |
| AM-3 | P0 | Rincian perhitungan | Setiap komponen terlihat dan bisa dibuka |
| AM-4 | P0 | Kondisi khusus | Dana bebas negatif menampilkan kekurangannya; tanpa akun menampilkan ajakan membuat akun |
| AM-5 | P1 | Ajakan mencocokkan saldo | Muncul bila tidak ada transaksi atau penyesuaian selama 3 hari |

### 7.12 Dashboard dan analitik

| ID | Prioritas | Persyaratan | Kriteria penerimaan |
|---|---|---|---|
| DB-1 | P0 | Layar "Hari ini" | Memuat saldo, belanja hari ini, habit terjadwal, dan tombol catat; angka aman dibelanjakan serta janji menabung ditambahkan saat fiturnya siap |
| DB-2 | P1 | Ringkasan bulanan | Pemasukan, pengeluaran, rasio tabungan, dan kategori terbesar; rasio kosong bila pemasukan = 0 |
| DB-3 | P1 | Tren kategori, kekayaan bersih, dan konsistensi habit | Angkanya cocok dengan data sumber |
| DB-4 | P2 | Review mingguan dan hubungan habit dengan pengeluaran | Kejadian penting menyimpan waktu dan pengguna |

Mulai dengan menghitung langsung dari data sumber. Tabel snapshot baru dipakai bila kueri terbukti lambat.

### 7.13 Notifikasi

| ID | Prioritas | Persyaratan | Kriteria penerimaan |
|---|---|---|---|
| NT-1 | P1 | Kotak notifikasi di aplikasi | Bisa ditandai dibaca, satu per satu atau semuanya |
| NT-2 | P1 | Pemicu: anggaran, tenggat target, target tercapai, habit, utang jatuh tempo, janji menabung | Tidak ada notifikasi ganda untuk kejadian yang sama |
| NT-3 | P1 | Atur per jenis notifikasi | Jenis yang dimatikan tidak dibuat |
| NT-4 | P1 | Push notification | Izin diminta saat fitur pertama kali diperlukan; pembuatan notifikasi terpisah dari pengirimannya |
| NT-5 | P2 | Email | Memakai pemicu yang sama dengan push |

### 7.14 Persyaratan umum

- **Isolasi data:** setiap kueri dibatasi `user_id`. Mengakses data pengguna lain menghasilkan 404, dan ini diuji di setiap modul.
- **Ketepatan uang:** nominal disimpan sebagai `numeric` dan tidak dihitung dengan bilangan floating point.
- **Waktu:** batas hari mengikuti zona waktu pengguna, dengan nilai awal `Asia/Jakarta`.
- **Validasi:** memakai skema Zod bersama di `packages/shared-schema`; format error API seragam.
- **Kinerja:** p95 API ≤ 500 ms dengan 10.000 transaksi per pengguna.
- **Tampilan mobile:** bisa dipakai pada lebar 360 dp di iOS dan Android, dengan status memuat, kosong, dan gagal di setiap layar.
- **Penyimpanan sesi:** refresh token disimpan di Keychain/Keystore pada mobile dan cookie httpOnly pada web.
- **Privasi:** nominal, nama kontak, password, dan token tidak ditulis ke log.
- **Pengujian:** semua baris tabel 5.1 dan contoh di 5.2–5.3 memiliki tes otomatis.

## 8. Dampak pada database

| Perubahan | Alasan |
|---|---|
| Tambah jenis transaksi `debt_in`, `debt_out`, `adjustment_in`, `adjustment_out` | Mengubah saldo tanpa menjadi pemasukan atau pengeluaran |
| `transactions.account_id` boleh kosong, hanya untuk pengeluaran yang dibayarkan teman dan utang/piutang yang diikhlaskan | Kejadian itu tidak menyentuh akun mana pun |
| Tabel baru `contacts`, `debts`, `debt_payments`, `split_bills`, `split_participants` | Utang-piutang dan split bill |
| Tabel baru `habit_schedules` berisi jadwal habit dan masa berlakunya, menggantikan `frequency_type` dan `target_days` | Mengubah jadwal tidak mengubah penilaian hari yang sudah lewat |
| Tabel baru `habit_goal_links` dan `savings_pledges` | Habit yang menabung |
| Pengaturan periode, tanggal gajian, dan akun yang diikutkan; rencana tabungan per target | Aman dibelanjakan |
| Ekspor skema `recurring_transactions` dan tambahkan primary key | Saat ini tidak ikut migrasi |
| Primary key untuk `analytics_category_trends` dan `analytic_monthly_snapshots` | Saat ini belum ada |
| Foreign key dan unique index, misalnya log habit per hari dan anggaran per periode | Skema belum menjaga keterkaitan dan keunikan data |
| `email_at_provider` menjadi 255 karakter | Menyamai panjang email pengguna |
| Perbaiki nama `habid_id`, `frequecny_type`, `analytocs_habit_trends`, `ip_addres` | Paling murah dilakukan sebelum ada data nyata |
| Kekayaan bersih menyertakan piutang dan utang; biaya transfer masuk pengeluaran | Menggantikan definisi pada komentar skema snapshot |

## 9. Metrik keberhasilan

**Indikator awal** (ditinjau 1 dan 4 minggu setelah rilis)

| Metrik | Target | Target tinggi |
|---|---|---|
| Pengguna baru yang membuat akun dan transaksi pertama dalam 24 jam | 60% | 80% |
| Median waktu mencatat pengeluaran | ≤ 15 detik | ≤ 8 detik |
| Pengguna aktif yang membuka "Hari ini" ≥ 4 hari per minggu | 50% | 70% |
| Pengguna dengan habit aktif yang menghubungkannya ke target | 25% | 40% |

**Indikator lanjutan** (ditinjau setelah 3 bulan)

| Metrik | Target | Target tinggi |
|---|---|---|
| Pengguna yang masih aktif pada minggu ke-8 | 25% | 40% |
| Nilai janji menabung yang direalisasikan | 60% | 80% |
| Piutang selesai dalam 30 hari | 70% | 85% |

Sebagian besar metrik dihitung dengan SQL dari data aplikasi. Waktu pencatatan dan pembukaan layar perlu dicatat sebagai kejadian tersendiri. Selama penggunanya baru Anda sendiri, persentase belum bermakna. Pakai ukuran ini: **Kendali dipakai 14 hari berturut-turut tanpa kembali ke cara lama.**

## 10. Tahapan

Belum ada tenggat. Setiap tahap mencakup API, aplikasi mobile, dan tes, serta selesai bila seluruh P0-nya terpenuhi.

| Tahap | Isi | Bergantung pada |
|---|---|---|
| **0. Fondasi** | AU-1 sampai AU-7, penanganan error, validasi, perbaikan skema, kerangka aplikasi mobile | |
| **1. Keuangan inti** | Akun, kategori, transaksi, sesuaikan saldo | 0 |
| **2. Harian** | Habit dan layar "Hari ini" | 0, 1 |
| **Dashboard web** | Login web, laporan, tabel transaksi, ubah massal, ekspor CSV; memakai API yang sama | 2 |
| **3. Uang bersama** | Utang-piutang, lalu split bill | 1 |
| **4. Perencanaan** | Transaksi berulang, target, aman dibelanjakan | 1, 3 |
| **5. Pembeda** | Habit yang menabung | 2, 4 |
| **6. Wawasan** | Anggaran, analitik, notifikasi | 1–5 |
| **Rilis publik** | AU-8, AU-9, AU-10, dan tinjauan keamanan | Tahap yang dipilih |

**Titik uji pertama ada di akhir tahap 2.** Pakai sendiri selama 14 hari sebelum melanjutkan. Bila pencatatan terasa berat, dahulukan "catat cepat" daripada split bill.

## 11. Risiko

| Risiko | Dampak | Mitigasi |
|---|---|---|
| Transaksi lupa dicatat | Angka aman dibelanjakan salah dan tidak dipercaya | Sesuaikan saldo, rincian perhitungan, ajakan mencocokkan saldo |
| Saldo tidak cocok dengan riwayat transaksi | Kepercayaan hilang | Transaksi database dan tes pencocokan saldo |
| Cakupan terlalu luas | Tidak ada tahap yang selesai | Urutan tahap ketat; penambahan fitur harus menggeser fitur lain |
| Janji menabung menumpuk | Fitur terasa seperti beban | Pengingat, realisasi sekaligus, dan opsi membatalkan |
| Hadiah uang melemahkan motivasi asli habit | Habit berhenti saat hubungan dilepas | Fitur opsional; bandingkan konsistensi habit yang terhubung dan tidak |

## 12. Pertanyaan terbuka

| Pertanyaan | Penjawab | Menghambat? |
|---|---|---|
| Apakah periode bawaan "sampai akhir bulan" tepat, atau mayoritas pengguna punya tanggal gajian tetap? | Pemilik produk | Tidak; ketiga pilihan tetap didukung |
| Apakah Kendali untuk dipakai sendiri atau dirilis ke publik? | Pemilik produk | Ya, untuk tahap rilis publik |
| Adakah tenggat yang harus dikejar? | Pemilik produk | Ya, sebelum menetapkan jadwal |
| Di mana proses transaksi berulang dijalankan: di dalam API atau proses terpisah? | Engineering | Ya, untuk tahap 4 |
| Kewajiban apa yang berlaku menurut UU Pelindungan Data Pribadi, termasuk untuk nama kontak? | Hukum | Ya, untuk rilis publik |
| Apakah angka aman dibelanjakan mudah dipahami tanpa penjelasan? | Desain, lewat uji pengguna | Tidak |
