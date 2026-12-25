# Jadwalin FT — Sistem Penjadwalan WAR Ruangan Fakultas Teknik Unila

Platform web terpusat untuk penjadwalan dan pemesanan ruangan berbasis **WAR** (booking cepat-cepatan berbasis waktu) bagi 7 jurusan dan 19 program studi (18 peserta WAR + Program Profesi Insinyur/PPI) di Fakultas Teknik, Universitas Lampung.

Seluruh stack berjalan **fully containerized** (PostgreSQL, Redis, Mailpit, Laravel API + queue worker + nginx, serta React SPA via nginx) sehingga dapat dijalankan konsisten di macOS, Linux, maupun Windows dengan Docker.

---

## 1. Fitur Utama

- **Landing page publik** menampilkan jadwal ruangan terkonfirmasi (prodi, ruangan/gedung, tanggal, jam, nama kegiatan) tanpa login, dengan filter gedung/jurusan/prodi/ruangan dan info periode aktif.
- **Autentikasi aman:** access token Sanctum 15 menit di memori, refresh token 7 hari di cookie `HttpOnly; SameSite=Strict` dengan rotasi token, rate limit login + lockout, reset password one-time link via email.
- **Kalender & WAR booking atomik:** 4 sesi tetap per hari (tabel di bawah), satu booking = satu sesi, transaksi `SELECT FOR UPDATE` terurut, sehingga 20+ request paralel ke sesi yang sama menghasilkan tepat 1 booking sukses dan sisanya `409 SLOT_TAKEN`.
- **Ruangan terbuka untuk semua prodi:** tidak ada pemilik ruangan maupun kuota; siapa cepat dia dapat. Ruangan hanya memiliki lokasi (gedung dan lantai).
- **Kapasitas & batas minimal:** jumlah mahasiswa wajib diisi, tidak boleh melebihi kapasitas, dan Staff Prodi tidak dapat memesan di bawah batas minimal ruangan. Dekanat dapat menyesuaikan jumlah mahasiswa tiap kelas.
- **Kontrol penuh Dekanat:** CRUD master jurusan/prodi/gedung/ruangan, kelola pengguna Staff Prodi (1 akun aktif per prodi), buat/aktifkan/tutup periode WAR, kelola slot manual, override booking & pindah slot, pembatalan dengan alasan wajib, notifikasi in-app, laporan penggunaan (tabel + grafik + ekspor CSV/PDF), dan audit log permanen.
- **Staff Prodi:** dashboard, kalender & booking, daftar booking dengan pembatalan & pemindahan sesuai aturan (war aktif atau minimal 24 jam sebelum jadwal), masking privasi untuk booking prodi lain, notifikasi, ubah password.
- **Desain Solid Clean Dual-Theme:** Light & Dark mode, responsif desktop/mobile, slide-over drawer, logo & favicon kustom, tanpa emoji mentah — lihat `DESIGN.md`.

| Sesi | Jam | SKS (1 SKS = 50 menit) |
| :--- | :--- | :--- |
| Pagi | 07.30–10.00 | 3 |
| Pagi | 10.00–11.40 | 2 |
| Isoma | 12.00–13.00 | – |
| Siang | 13.00–15.30 | 3 |
| Siang | 15.30–17.10 | 2 |

Periode yang diaktifkan sebelum aturan ini memakai pola 14 slot lama dan tidak dikonversi; buat dan aktifkan periode baru.

---

## 2. Arsitektur & Port

| Layanan | Container | Port Host | Keterangan |
| :--- | :--- | :--- | :--- |
| Frontend SPA (React 18 + TypeScript + Vite, disajikan nginx) | `jadwalin-frontend` | `5173` → `80` | http://localhost:5173 |
| Backend API (Laravel 12, PHP 8.4 FPM + nginx + queue worker via Supervisor) | `jadwalin-backend` | `8000` → `80` | http://localhost:8000/api/v1 |
| PostgreSQL 16 | `jadwalin-postgres` | `5433` → `5432` (bind `127.0.0.1`) | Database utama, volume `pgdata` |
| Redis 7 | `jadwalin-redis` | `6380` → `6379` (bind `127.0.0.1`) | Cache, session, rate limiter, queue, volume `redisdata` |
| Mailpit | `jadwalin-mailpit` | `8025` (UI), `1025` (SMTP), bind `127.0.0.1` | Penangkap email dev: http://localhost:8025 |

- API base path: `/api/v1`.
- Format sukses: `{ "success": true, "data": ..., "message": ..., "meta": ... }`.
- Format error: `{ "success": false, "error": { "code": "...", "message": "...", "details": ... } }`.
- Zona waktu aplikasi & sesi database: `Asia/Jakarta` (WIB).

```text
Jadwalin FT/
├── backend/                  # Laravel 12 API (PHP 8.4), Dockerfile, docker/ (nginx, supervisor, entrypoint)
│   ├── app/                  # Controllers, Services, Models, Policies, Requests, Resources, Jobs, Mail, Notifications
│   ├── database/             # Migrations, seeders (master data Excel + Dekanat), factories
│   ├── resources/views/      # Template email & PDF laporan
│   ├── routes/api.php        # 59 route (publik, auth, staf, admin Dekanat)
│   └── tests/                # 46 PHPUnit test (719 assertion)
├── frontend/                 # React 18 + TS + Vite, Dockerfile, nginx.conf
│   └── src/                  # pages, components, stores, lib (api client), styles (tokens.css, global.css, public.css)
├── scripts/
│   ├── stress_booking.py     # Uji konkurensi WAR (≥ 20 request paralel)
│   └── backup_db.sh          # Backup PostgreSQL terkompresi + retensi 14 hari
├── docker-compose.yml        # Orkestrasi 5 layanan
├── .env.example              # Contoh konfigurasi root Compose
├── DESIGN.md                 # Standar desain UI/UX Jadwalin FT (terisi dari DESIGN-TEMPLATE.md)
├── PRD_Jadwalin_FT.md        # PRD v1.3
└── implementation.md         # Rencana implementasi & status eksekusi
```

---

## 3. Quick Start (Docker)

Prasyarat: Docker 24+ dengan Compose v2. Tidak perlu PHP, Node, PostgreSQL, atau Redis di host.

```bash
# 1. (Opsional) Salin konfigurasi root; default sudah bisa langsung dipakai
cp .env.example .env

# 2. Build & jalankan seluruh layanan
docker compose up -d --build

# 3. Tunggu semua container sehat
docker compose ps
```

Saat pertama kali start, container backend otomatis menunggu PostgreSQL, menjalankan migrasi, lalu menjalankan seeder idempotent yang mengisi:
- 7 jurusan, **19 prodi** (18 `is_war_eligible = true` + PPI `is_war_eligible = false`), 7 gedung, **55 ruangan**;
- 1 akun Staff Dekanat awal.

Data master hanya diisi saat tabelnya masih kosong, sehingga perubahan oleh Dekanat tidak tertimpa ketika container restart.

### URL & Kredensial Awal

| Tujuan | URL |
| :--- | :--- |
| Aplikasi | http://localhost:5173 |
| Landing publik | http://localhost:5173/ |
| Login staf | http://localhost:5173/login |
| API | http://localhost:8000/api/v1 |
| Mailpit (kotak masuk email) | http://localhost:8025 |

**Akun awal Staff Dekanat:**

- Email: `dekanat@ft.unila.ac.id`
- Password: `JadwalinFT2026!`

> Kredensial ini diatur lewat variabel `DEKANAT_EMAIL` / `DEKANAT_PASSWORD` di `.env` root (dan `backend/.env.example` untuk penggunaan non-Docker). **Ganti password/`DEKANAT_PASSWORD` untuk produksi.** Semua akun Staff Prodi dibuat oleh Dekanat melalui menu **Manajemen Pengguna**; password sementara dikirim ke email (terlihat di Mailpit saat dev).

### Alur Singkat Mulai Pakai

1. Login sebagai Dekanat.
2. Buat periode WAR di menu **Periode WAR** (status `draft`), lalu klik **Aktifkan** — sistem membuat 4 sesi per hari untuk seluruh ruangan aktif pada hari operasional Senin–Sabtu dalam rentang tanggal berlaku.
3. Buat akun Staff Prodi di **Manajemen Pengguna** (email + prodi); password sementara masuk ke Mailpit. Staff Prodi login pertama kali dan wajib mengganti password.
4. Staff Prodi memilih sesi di **Kalender Ruangan** dan mengajukan booking; Dekanat dapat memantau semua booking, melakukan override/pindah, membatalkan dengan alasan, serta mengunduh laporan CSV/PDF.

### Perintah Docker Berguna

```bash
docker compose logs -f backend        # log backend (nginx, php-fpm, queue worker)
docker compose exec backend php artisan migrate:status
docker compose exec backend php artisan db:seed --force
docker compose down                   # hentikan (data volume tetap)
docker compose down -v                # hentikan + hapus database/redis/foto profil (reset bersih)
```

---

## 4. Konfigurasi & Kustomisasi

Semua variabel root yang dapat diubah terdokumentasi di `.env.example`:

- Port host: `FRONTEND_PORT`, `BACKEND_PORT`, `POSTGRES_HOST_PORT`, `REDIS_HOST_PORT`, `MAILPIT_SMTP_PORT`, `MAILPIT_UI_PORT`.
- Koneksi & kredensial DB: `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`.
- URL & CORS: `APP_URL`, `FRONTEND_URL`, `FRONTEND_URL_ALT`, `VITE_API_BASE_URL`. CORS hanya mengizinkan origin `FRONTEND_URL` dan `FRONTEND_URL_ALT` dengan `supports_credentials = true`.
- Akun Dekanat awal: `DEKANAT_NAME`, `DEKANAT_EMAIL`, `DEKANAT_PASSWORD`.
- `APP_KEY`: default dev tersedia di Compose; **ganti dengan hasil `php artisan key:generate --show`** untuk produksi.

**Email & antrean:** Semua email (password sementara, tautan reset password, konfirmasi booking, pembatalan oleh Dekanat, pindah slot oleh Dekanat) dikirim melalui antrean Redis oleh queue worker yang berjalan di dalam container backend. Di lingkungan lokal, SMTP diarahkan ke Mailpit (`mailpit:1025`, UI di port `8025`).

**Produksi:** arahkan `MAIL_MAILER`/`MAIL_HOST`/`MAIL_PORT`/kredensial SMTP ke penyedia email resmi (mis. SMTP Unila), set `APP_ENV=production`, gunakan HTTPS di reverse proxy (cookie refresh otomatis `Secure` bila `APP_URL` berawalan `https://`), ganti `APP_KEY` dan password Dekanat, serta siapkan backup rutin volume `pgdata` dan `appstorage` (foto profil; tidak tercakup `scripts/backup_db.sh`).

**Backup PostgreSQL:** skrip `scripts/backup_db.sh` membuat dump terkompresi `.sql.gz` dari container `jadwalin-postgres` ke `./backups/` dan menghapus file lebih dari 14 hari:

```bash
scripts/backup_db.sh                     # backup manual ke ./backups
# Cron harian (mis. jam 02.00 WIB):
# 0 2 * * * cd "/path/ke/Jadwalin FT" && scripts/backup_db.sh >> /var/log/jadwalin-backup.log 2>&1
# Restore:
# gunzip -c backups/jadwalin_ft-YYYYMMDD-HHMMSS.sql.gz | docker compose exec -T postgres psql -U jadwalin -d jadwalin_ft
```

### Menjalankan Tanpa Docker (Pengembangan)

```bash
# Prasyarat host: PHP >= 8.4.1 + Composer, Node 20+, PostgreSQL & Redis
# (PostgreSQL/Redis/Mailpit boleh tetap dari Docker: port host 5433/6380/1025)

# Backend
cd backend && composer install && cp .env.example .env && php artisan key:generate
# Untuk di luar Docker, arahkan host di backend/.env ke 127.0.0.1:
#   DB_HOST=127.0.0.1 DB_PORT=5433 REDIS_HOST=127.0.0.1 REDIS_PORT=6380 MAIL_HOST=127.0.0.1
php artisan migrate --seed && php artisan serve --port=8000
php artisan queue:work redis

# Frontend
cd frontend && cp .env.example .env && npm install && npm run dev
```

---

## 5. Pengujian & Verifikasi

### Automated Backend Tests

```bash
cd backend && php artisan test
# Hasil: Tests: 46 passed (719 assertions)
```

Mencakup autentikasi/lockout, rotasi refresh token, reset password & audit log, RBAC/policies, CRUD master data, generator sesi, booking per sesi, kapasitas & batas minimal, pembatalan sesuai aturan, override/pindah Dekanat, laporan CSV/PDF, notifikasi, dan masking data.

### Typecheck & Build Frontend

```bash
cd frontend && npm run typecheck && npm run build
```

### Uji Konkurensi / War Stress Test

Skrip `scripts/stress_booking.py` (hanya pustaka standar Python 3) menguji booking atomik terhadap stack Docker yang berjalan: login Dekanat, menyiapkan periode WAR aktif bila belum ada, membuat 3 akun Staff Prodi sementara, mengambil password sementara dari Mailpit, lalu menembakkan 20 `POST /booking` paralel ke satu sesi kosong yang sama.

```bash
python3 scripts/stress_booking.py
# Opsi: --requests 20 --users 3 --keep-data
```

Hasil verifikasi terakhir:

- **20 request paralel → 1× `201 Created` + 19× `409 Conflict` (`SLOT_TAKEN`)**, exit code `0`.
- Latensi: min `31 ms`, median `111 ms`, max `170 ms` (target p95 < 300 ms terpenuhi).
- Skrip membersihkan booking pemenang (dibatalkan) dan menonaktifkan akun uji; periode uji tetap ada sehingga jalankan `docker compose down -v && docker compose up -d --build` untuk kembali ke kondisi seed bersih.

### Quality Gate Visual

Diverifikasi dengan Chrome headless (Playwright) pada stack Docker:

- 12 rute `/app/*` × viewport Desktop `1280×800` & Mobile `390×844`: **0 error console, 0 request gagal, 0 gambar rusak, 0 overflow horizontal**.
- Light & Dark mode diverifikasi pada landing, login, dashboard, kalender, laporan, dan drawer booking.
- Halaman login terpusat `100dvh`, tanpa shortcut login cepat.
- Detail lengkap di `DESIGN.md` bagian 7.

---

## 6. Catatan Data & Deviasi dari Rencana Awal

| Hal | Rencana (`implementation.md` / PRD) | Implementasi | Alasan |
| :--- | :--- | :--- | :--- |
| Framework backend | Laravel 11 | **Laravel 12** (`laravel/framework ^12.0`) | Composer advisory memblokir Laravel 11 pada 2026; Laravel 12 kompatibel dengan Sanctum 4, Spatie Permission 8, Query Builder 7. |
| Runtime PHP | PHP 8.3 | **PHP 8.4** (`php:8.4-fpm-alpine`) | Dependensi ter-resolve membutuhkan PHP `>= 8.4.1`. |
| Total ruangan | 56 ruangan (dari 59 baris Excel, buang H21–H23) | **55 ruangan** | Terdapat satu baris duplikat `TG.A.3.1` pada data Excel; dideduplikasi sehingga Geofisika = 10 ruangan. Distribusi: Kimia 7, Mesin 7, Arsitektur 6, Sipil 14, Elektro 5, Geodesi 6, Geofisika 10 = 55. |
| Total prodi | 17 prodi + PPI | **19 prodi** (18 eligible + PPI) | Mengikuti tabel prodi PRD v1.3 per jurusan; total baris tabel adalah 18 prodi peserta WAR + PPI tingkat fakultas. |
| Dependensi backend | `spatie/laravel-query-builder ^5`, `phpspreadsheet ^2` | Query Builder `^7.3`, PhpSpreadsheet `^5.13`, Predis `^3.8` | Versi yang kompatibel dengan Laravel 12/PHP 8.4. |
| Frontend | Dev server Vite | **Build statis disajikan nginx di port 5173** | Syarat portabilitas OS & menjalankan frontend penuh di Docker. |
| Sesi auth | — | Petunjuk sesi non-sensitif `localStorage['jadwalin-session']` | Mencegah panggilan `/auth/refresh` pada tamu pertama kali (nol noise 401 di console); token akses tetap di memori, refresh tetap HttpOnly cookie. |
| Distribusi lock | 50% merata | **Dihapus** | Ruangan terbuka untuk semua prodi. |
| Zona waktu | `Asia/Jakarta` | `APP_TIMEZONE=Asia/Jakarta` + session `timezone` PostgreSQL di `config/database.php` | Mencegah pergeseran `timestamptz` UTC vs WIB saat validasi rentang WAR. |

Data master ruangan di-seed dari `Pendataan_Kelas_7_Jurusan_Fakultas_Teknik.xlsm` (sheet `Pendataan Kelas`) melalui `GedungRuanganExcelSeeder` yang sudah membersihkan data (mengecualikan `H21`–`H23`, deduplikasi `TG.A.3.1`, memetakan fasilitas JSON, kondisi, dan catatan).

---

## 7. Keamanan & Operasional

- **Tanpa fitur impersonate** di seluruh codebase/endpoint.
- Password & token reset tidak pernah dikembalikan di response API maupun log; password sementara hanya dikirim via email.
- `refresh_tokens` di-hash SHA-256, rotasi saat refresh, dicabut saat logout/reset password.
- `activity_logs` bersifat append-only (tanpa endpoint `DELETE`/ubah).
- Rate limiter: login 5/menit (+ lockout 15 menit per IP & email), booking 10/menit, API umum 60/menit.
- Header keamanan nginx frontend: `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`.
- Log container backend dikirim ke `stderr` dengan level `warning` di produksi.

---

## 8. Referensi Dokumen

- `PRD_Jadwalin_FT.md` — kebutuhan produk & aturan bisnis v1.3.
- `DESIGN.md` — standar desain UI/UX dan hasil quality gate visual.
- `implementation.md` — rencana implementasi bertahap beserta status penyelesaian.
- `backend/.env.example` & `frontend/.env.example` — konfigurasi masing-masing layanan untuk pengembangan non-Docker.
