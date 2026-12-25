# Implementation Plan — Jadwalin FT

> **Catatan:** aturan kuota 50%, jurusan pemilik ruangan, dan grid 14 slot di dokumen ini sudah tidak berlaku. Aturan terkini ada di `README.md`.

## Sistem Penjadwalan WAR Ruangan — Fakultas Teknik, Universitas Lampung

**Dokumen Acuan:**
- `PRD_Jadwalin_FT.md` (v1.3 — dengan penyempurnaan logika WAR & UI hasil review arsitektur di Bagian 2)
- `DESIGN-TEMPLATE.md` (standar UI/UX & Frontend)
- `Pendataan_Kelas_7_Jurusan_Fakultas_Teknik.xlsm` (sumber data master ruangan)

**Status:** Rencana Implementasi Final — Revisi v2 (Belum Dieksekusi)

---

## 1. Ringkasan Proyek & Tujuan

**Jadwalin FT** adalah platform web terpusat untuk penjadwalan dan pemesanan ruangan berbasis mekanisme **WAR (booking cepat-cepatan berbasis waktu)** bagi 7 Jurusan (total 56 ruangan valid) dan 17 Program Studi (lintas jenjang D3, D4, S1, S2, S3) di Fakultas Teknik Universitas Lampung.

Target utama implementasi MVP:
1. **Landing Page Publik (tanpa login)** yang transparan menampilkan jadwal terkonfirmasi (prodi, hari/jam, ruangan).
2. **Mekanisme WAR Booking Atomik** dengan proteksi *race condition* (`SELECT FOR UPDATE` di PostgreSQL) untuk menjamin nol *double booking* bahkan saat ≥ 20 pengguna submit bersamaan.
3. **Sistem Validator Kuota Dinamis 50% per Ruangan per Hari** (*Kombo Opsi A + Auto-Release / Override Sisa*): tanpa penguncian jam kaku ("Khusus Jurusan X"), semua slot belum terpakai tampil bersih sebagai **`Kosong`**, namun validator secara atomik menjaga minimal 50% jatah ruangan untuk jurusan pemilik serta membuka sisa slot jika melewati batas prioritas atau dibuka Dekanat.
4. **Tampilan Kalender Ringkas & Mode Cari Cepat (Quick War):** menghilangkan tabel panjang yang memusingkan lewat filter Hari, Jurusan/Gedung, Sesi Waktu (`Pagi`/`Siang`/`Sore`), dan fitur *Quick War Finder*.
5. **Kontrol Penuh Dekanat** atas master data, manajemen akun Staff Prodi, konfigurasi periode war, override booking, laporan penggunaan (CSV/PDF), dan audit log permanen.
6. **Keamanan Ketat** untuk autentikasi, rate limiting, serta reset password one-time link langsung ke email Staff Prodi (tanpa fitur impersonate).
7. **Antarmuka Modern & Konsisten** mengikuti standar `DESIGN-TEMPLATE.md`.

---

## 2. Penyempurnaan Logika WAR & Penyelarasan Arsitektur

Bagian ini mendokumentasikan keputusan arsitektur final hasil penyelarasan `PRD_Jadwalin_FT.md`, data `Pendataan_Kelas_7_Jurusan_Fakultas_Teknik.xlsm`, dan evaluasi UX WAR:

### 2.1 Penggantian "Pre-Marked Lock per Jam" → **Dynamic Quota Validator (Per Ruangan per Hari)**
- **Masalah Desain Lama:** Menandai jam-jam tertentu secara kaku (`reserved_for_jurusan_id` dengan pola checkerboard) membatasi jurusan pemilik mengambil jam berurutan (2–3 SKS) dan memenuhi tabel dengan label *"Khusus Jurusan X"* padahal ruangan masih kosong.
- **Desain Final (Kombo Opsi A + Katup Pembuka Sisa):**
  - **Tanpa pre-marking jam:** Seluruh slot yang belum dibooking berstatus **`Kosong`**.
  - **Hitungan per Ruangan per Hari:** Setiap ruangan memiliki `N` slot/hari (default 14 slot × 50 menit, `07.30–19.10`). Dengan `persentase_lock = 50%`, batas maksimal prodi luar jurusan di ruangan tersebut pada hari tersebut adalah `floor(14 * 50 / 100) = 7 slot` (sehingga ruang besar favorit seperti `H5` kap. 120, `E.21` kap. 168, atau `Aula Tekim` kap. 200 tidak bisa diborong 100% oleh jurusan lain).
  - **Aturan Validator Real-Time (`BookingQuotaValidator`):**
    1. **Prodi Pemilik (`prodi.jurusan_id === ruangan.jurusan_id`):** Selalu bebas booking slot `Kosong` mana saja (termasuk multi-slot 2–3 SKS berurutan) sejak detik pertama WAR, bahkan hingga 100% ruangan selama slot masih `Kosong`.
    2. **Prodi Luar Jurusan (`prodi.jurusan_id !== ruangan.jurusan_id`):**
       - **Sejak awal WAR (Opsi A):** Boleh langsung ikut WAR memilih slot `Kosong` di jam mana saja, **maksimal 50% (7 slot/hari) per ruangan**.
       - Jika `slot_terpakai_luar + jumlah_slot_baru > batas_kuota_luar`: **Validator langsung menolak / meng-cancel** (`HTTP 403`, code `QUOTA_EXTERNAL_EXCEEDED`) dengan pesan jelas: *"Batas kuota 50% prodi luar untuk ruangan [Nama] pada hari tersebut sudah penuh. Sisa slot dicadangkan untuk Jurusan [Pemilik]."*
       - **Jika Jurusan Pemilik sudah terpenuhi ≥ 50% (≥ 7 slot):** Seluruh sisa slot `Kosong` yang tersisa (≤ 7 slot) otomatis bisa langsung diambil oleh prodi luar siapa cepat dia dapat.
    3. **Katup Pengaman Pembuka Sisa (Agar Ruangan Jarang Dipakai Tidak Nganggur):**
       - **Auto-Release Berbasis Waktu *(Opsional per Periode War)*:** Dekanat dapat menyetel `batas_prioritas_pemilik_at` (misal 24 jam setelah WAR dimulai). Jika waktu tersebut sudah lewat, batas rem 50% otomatis terangkat sehingga sisa slot `Kosong` di ruangan mana pun boleh diambil prodi luar.
       - **Override Manual Dekanat:** Dekanat dapat menandai ruangan/tanggal tertentu sebagai **"Terbuka Penuh untuk Umum"** (`is_open_overflow = true` di `room_quota_overrides`, dicatat di `activity_logs`) kapan saja jika jurusan pemilik sudah menyatakan cukup.
    4. **Keamanan Pembatalan:** Jika prodi luar sudah berhasil booking (terkonfirmasi) lalu jurusan pemilik membatalkan salah satu booking-nya, booking prodi luar yang sudah terkonfirmasi **tetap aman** (tidak dibatalkan sepihak); validator hanya menerapkan pengecekan kuota pada request booking baru berikutnya.

### 2.2 Penyederhanaan Tampilan Jadwal & Mode "Quick War"
- **Status Visual di Kalender Hanya 2 Utama:** **`Kosong`** (bisa diklik) dan **`Terisi`** (sudah dibooking; Staff Prodi hanya melihat `"Terisi"`, Dekanat melihat detail prodi & kegiatan). Status **`Tutup`** hanya muncul jika ruangan dinonaktifkan/maintenance.
- **Indikator Kuota 50% Pindah ke Header Ruangan:** Tidak menumpuk di tiap sel jam. Header ruangan cukup menampilkan 1 pill ringkas, misal `Kuota Luar: 3/7` atau `Kuota Luar Penuh` / `Terbuka Penuh`.
- **Anti Tabel Panjang (Drill-Down Bertingkat):**
  - Tab **Hari** (`Senin`–`Sabtu`, 1 hari aktif per layar).
  - Filter **Jurusan / Gedung** (menampilkan 5–14 ruangan per layar, bukan 56 sekaligus).
  - Filter **Sesi Waktu**: `Pagi (07.30–12.30)` | `Siang (12.30–16.40)` | `Sore (16.40–19.10)` | `Semua`.
- **Mode "Cari Cepat (Quick War)":** Staff Prodi cukup memilih `Hari/Tanggal` + `Jam Mulai` + `Jumlah SKS (1–4)` + `Kapasitas Minimum` → sistem langsung menampilkan daftar pendek ruangan yang **`Kosong` & lolos Validator Kuota** untuk langsung diklik *"Booking"* dalam 1 langkah.

### 2.3 Penyelarasan Teknis Lainnya
1. **Kepemilikan Ruangan Langsung di `ruangan.jurusan_id`:** Karena Gedung H dipakai bersama oleh Teknik Mesin & Teknik Elektro, dan Gedung G dipakai bersama oleh Teknik Geodesi & Teknik Geofisika, kepemilikan ruangan wajib disimpan eksplisit di `ruangan.jurusan_id`.
2. **Multi-Slot Booking Berurutan (Satu Entri Booking):** Menggunakan tabel pivot `booking_slots (booking_id, room_slot_id, is_active)` dengan partial unique index pada `(room_slot_id) WHERE is_active = true`, serta locking terurut (`ORDER BY id ASC` + `lockForUpdate()`) untuk mencegah *deadlock*.
3. **Autentikasi Sanctum + Refresh Token Cookie:** Access token Sanctum berumur 15 menit + refresh token opaque 7 hari disimpan sebagai SHA-256 hash di `refresh_tokens` dan dikirim via `HttpOnly; SameSite=Strict; Secure` cookie dengan rotasi token saat `/auth/refresh`. Role selalu di-resolve dari DB.
4. **Pembersihan Data Seed Excel (59 → 56 Ruangan):** Sheet `Pendataan Kelas` (header baris 7, data mulai baris 8) dikecualikan untuk `H21`, `H22`, `H23` sehingga total tepat **56 ruangan**. `TG.A.3.2` & `TG.A.3.3` tetap milik Teknik Geofisika dengan `catatan = "Khusus Teknik Lingkungan"`.
5. **PPI (Program Profesi Insinyur):** Tidak ikut war & tidak punya akun Staff Prodi di v1 (`is_war_eligible = false`); dijadwalkan langsung oleh Dekanat via override.

---

## 3. Kebutuhan & Prasyarat (Prerequisites)

### 3.1 Lingkungan Pengembangan (Local / Server)

| Komponen | Versi Minimum | Keterangan |
|----------|---------------|------------|
| **PHP** | 8.3+ | Ekstensi wajib: `pdo_pgsql`, `pgsql`, `mbstring`, `xml`, `bcmath`, `curl`, `zip`, `gd` |
| **Composer** | 2.7+ | Package manager PHP / Laravel |
| **Node.js & npm** | Node 20 LTS+ / npm 10+ | Runtime & package manager frontend |
| **PostgreSQL** | 16 | Database utama (`SELECT FOR UPDATE`, `JSONB`, `TIMESTAMPTZ`, partial unique index) |
| **Redis** | 7+ | Cache, rate limiter (`throttle`), dan Laravel Queue |
| **Docker & Docker Compose** | Docker 24+ / Compose v2 | Menjalankan PostgreSQL, Redis, Mailpit, dan container produksi |
| **Mailpit (Dev)** / **SMTP (Prod)** | Mailpit latest | Pengujian email lokal (temp password, reset password, konfirmasi booking) |

### 3.2 Dependencies Backend (Laravel 11)

| Package | Versi | Fungsi |
|---------|-------|--------|
| `laravel/framework` | `^11.0` | Core backend API |
| `laravel/sanctum` | `^4.0` | API token authentication |
| `spatie/laravel-permission` | `^6.0` | Manajemen role (`staff_prodi`, `staff_dekanat`) |
| `spatie/laravel-query-builder` | `^5.0` | Filter & sort API |
| `barryvdh/laravel-dompdf` | `^3.0` | Ekspor laporan PDF |
| `league/csv` | `^9.0` | Ekspor laporan CSV |
| `predis/predis` | `^2.0` | Koneksi Redis (cache, queue, throttle) |
| `phpoffice/phpspreadsheet` *(seed)* | `^2.0` | Parsing `Pendataan_Kelas_7_Jurusan_Fakultas_Teknik.xlsm` |

*Dev/Testing Backend:* `phpunit/phpunit` (atau `pestphp/pest`), `laravel/pint`.

### 3.3 Dependencies Frontend (React 18 + TypeScript + Vite)

| Package | Versi | Fungsi |
|---------|-------|--------|
| `react`, `react-dom` | `^18.3` | UI library |
| `typescript`, `vite` | `^5.4` | Static typing & bundler |
| `@tanstack/react-query` | `^5.0` | Server state, caching, auto-refetch |
| `axios` | `^1.7` | HTTP client + silent refresh interceptor |
| `zustand` | `^4.5` | Client state (auth, theme, toast, filter UI) |
| `react-hook-form`, `zod`, `@hookform/resolvers` | latest | Form handling & validasi skema |
| `react-router-dom` | `^6.26` | Routing SPA + role guard |
| `date-fns` | `^3.6` | Manipulasi tanggal lokal Indonesia |
| `lucide-react` | `^0.440` | Ikon vektor SVG seragam (tanpa emoji) |
| `recharts` | `^2.12` | Chart bar/pie untuk Dashboard Dekanat & Laporan |

### 3.4 Variabel Lingkungan (`.env`)

**Backend (`backend/.env`):**
- `APP_NAME="Jadwalin FT"`, `APP_URL`, `FRONTEND_URL`
- `DB_CONNECTION=pgsql`, `DB_HOST`, `DB_PORT=5432`, `DB_DATABASE=jadwalin_ft`, `DB_USERNAME`, `DB_PASSWORD`
- `REDIS_CLIENT=predis`, `REDIS_HOST`, `REDIS_PORT=6379`
- `CACHE_STORE=redis`, `QUEUE_CONNECTION=redis`, `SESSION_DRIVER=redis`
- `MAIL_MAILER=smtp`, `MAIL_HOST`, `MAIL_PORT`, `MAIL_FROM_ADDRESS`, `MAIL_FROM_NAME="Jadwalin FT Unila"`
- `SANCTUM_ACCESS_TOKEN_TTL=15`, `REFRESH_TOKEN_TTL_DAYS=7`, `BOOKING_CANCEL_MIN_HOURS=24`

**Frontend (`frontend/.env`):**
- `VITE_API_BASE_URL=http://localhost:8000/api/v1`
- `VITE_APP_NAME="Jadwalin FT"`

---

## 4. Struktur Direktori Proyek (Monorepo)

```text
Jadwalin FT/
├── DESIGN-TEMPLATE.md
├── DESIGN.md                                 # Standar desain khusus Jadwalin FT (dibuat di Fase 0)
├── PRD_Jadwalin_FT.md
├── implementation.md
├── Pendataan_Kelas_7_Jurusan_Fakultas_Teknik.xlsm
├── docker-compose.yml                        # PostgreSQL 16, Redis 7, Mailpit
├── backend/                                  # Laravel 11 API
│   ├── app/
│   │   ├── Exceptions/                       # SlotNotAvailableException, QuotaExternalExceededException, dll.
│   │   ├── Http/
│   │   │   ├── Controllers/Api/V1/
│   │   │   │   ├── PublicJadwalController.php
│   │   │   │   ├── AuthController.php
│   │   │   │   ├── JurusanController.php
│   │   │   │   ├── ProdiController.php
│   │   │   │   ├── GedungController.php
│   │   │   │   ├── RuanganController.php
│   │   │   │   ├── PeriodeWarController.php
│   │   │   │   ├── KalenderController.php    # Grid ringkas + Quick War Search
│   │   │   │   ├── BookingController.php
│   │   │   │   ├── UserController.php
│   │   │   │   ├── NotificationController.php
│   │   │   │   ├── DashboardController.php
│   │   │   │   └── LaporanController.php
│   │   │   ├── Middleware/                   # RoleMiddleware, EnsureWarIsActive
│   │   │   ├── Requests/
│   │   │   └── Resources/
│   │   ├── Jobs/                             # Email jobs via Redis queue
│   │   ├── Mail/
│   │   ├── Models/                           # User, RefreshToken, Jurusan, Prodi, Gedung, Ruangan, PeriodeWar, RoomSlot, RoomQuotaOverride, Booking, BookingSlot, ActivityLog
│   │   ├── Notifications/
│   │   ├── Policies/                         # BookingPolicy, RuanganPolicy, UserPolicy
│   │   └── Services/
│   │       ├── AuthTokenService.php
│   │       ├── PasswordResetService.php
│   │       ├── SlotGeneratorService.php      # Generate slot bersih (status: kosong)
│   │       ├── BookingQuotaValidator.php     # Validator 50% per ruangan/hari + auto-release/override
│   │       ├── BookingService.php            # Atomic multi-slot booking, cancel, override pindah
│   │       ├── ActivityLogService.php
│   │       └── ReportExportService.php
│   ├── database/
│   │   ├── migrations/
│   │   └── seeders/                          # RoleSeeder, JurusanProdiSeeder, GedungRuanganExcelSeeder, DekanatUserSeeder
│   ├── resources/views/                      # Blade email & laporan PDF
│   └── tests/                                # Unit & Feature tests (+ concurrency test)
└── frontend/                                 # React 18 + TypeScript + Vite
    ├── public/                               # Favicon & logo SVG custom Jadwalin FT
    └── src/
        ├── styles/                           # tokens.css, global.css, public.css
        ├── api/
        ├── components/
        │   ├── ui/                           # Button, Input, Select, Badge, Card, SlideOverDrawer, Toast, EmptyState, Skeleton
        │   ├── layout/                       # AppShell, Sidebar, Topbar, MobileBottomNav, NotificationBell
        │   ├── calendar/                     # CompactScheduleBoard, QuickWarFinder, RoomQuotaHeader, SlotPill
        │   └── booking/                      # WarBookingDrawer, BookingCard, OverrideModal
        ├── pages/
        │   ├── public/                       # PublicLandingPage
        │   ├── auth/                         # LoginPage, ResetPasswordPage
        │   ├── dashboard/                    # StaffProdiDashboard, DekanatDashboard
        │   ├── kalender/                     # KalenderRuanganPage (Tab Grid Ringkas & Tab Cari Cepat)
        │   ├── booking/                      # DaftarBookingPage
        │   └── admin/                        # MasterData, PeriodeWarPage, UserManagementPage, LaporanPage, ActivityLogPage
        ├── stores/
        ├── hooks/
        ├── types/
        └── utils/
```

---

## 5. Rancangan Database Lengkap (PostgreSQL 16)

### 5.1 Daftar Tabel & Relasi Utama

1. **`jurusan`**
   - `id`, `nama` (unique), `nama_singkat` (mis. `"Teknik Geodesi"`), `kode` (unique), `gedung_utama`, `timestamps`
2. **`prodi`**
   - `id`, `nama`, `jenjang` (enum: `D3`, `D4`, `S1`, `S2`, `S3`, `Profesi`), `kode` (unique), `jurusan_id` (nullable FK → `jurusan`; `NULL` khusus PPI), `is_war_eligible` (boolean, default `true`; `false` untuk PPI), `timestamps`
3. **`gedung`**
   - `id`, `nama`, `kode` (unique), `jurusan_id` (nullable FK → `jurusan`), `timestamps`
4. **`ruangan`**
   - `id`, `nama`, `kode` (unique), `gedung_id` (FK → `gedung`), `jurusan_id` (FK → `jurusan`, pemilik ruangan untuk perhitungan kuota 50%), `lantai`, `kapasitas`, `fasilitas` (`jsonb`), `kondisi` (enum: `baik`, `rusak_ringan`, `rusak_berat`), `is_active` (boolean, default `true`), `catatan` (text, nullable), `timestamps`
5. **`users`**
   - `id`, `name`, `email` (unique, NOT NULL), `password` (bcrypt), `role` (enum: `staff_prodi`, `staff_dekanat`), `prodi_id` (nullable FK → `prodi`), `is_active` (boolean, default `true`), `must_change_password` (boolean, default `false`), `timestamps`
   - **Partial Unique Index:** `(prodi_id) WHERE prodi_id IS NOT NULL AND is_active = true` (1 prodi maksimal 1 akun aktif di v1).
6. **`refresh_tokens`**
   - `id`, `user_id` (FK → `users`), `token_hash` (unique, SHA-256), `expires_at` (`timestamptz`), `revoked_at` (`timestamptz`, nullable), `ip_address`, `user_agent`, `created_at`
7. **`password_reset_tokens`** (bawaan Laravel)
   - `email` (PK), `token` (hashed), `created_at` (expire 60 menit, one-time use)
8. **`periode_war`**
   - `id`, `nama`, `semester` (`Ganjil`/`Genap`/`Pendek`), `tahun_akademik`, `tanggal_mulai_war` (`timestamptz`), `tanggal_akhir_war` (`timestamptz`), `persentase_lock` (int, default `50`, range `0..100`), `batas_prioritas_pemilik_at` (`timestamptz`, nullable — jika diisi & sudah lewat, sisa slot `Kosong` terbuka penuh untuk prodi luar), `jam_mulai_operasional` (time, default `'07:30:00'`), `jam_akhir_operasional` (time, default `'19:10:00'`), `durasi_slot_menit` (int, default `50`), `hari_operasional` (`jsonb`, default `[1,2,3,4,5,6]`), `batas_batal_jam` (int, default `24`), `tanggal_berlaku_mulai` (`date`), `tanggal_berlaku_akhir` (`date`), `status` (enum: `draft`, `aktif`, `tutup`, `arsip`), `created_by` (FK → `users`), `timestamps`
9. **`room_slots`** *(Bersih — tanpa `reserved_for_jurusan_id`)*
   - `id`, `ruangan_id` (FK → `ruangan`), `periode_war_id` (FK → `periode_war`), `tanggal` (`date`), `jam_mulai` (`time`), `jam_selesai` (`time`), `status` (enum: `kosong`, `terisi`, `ditutup`), `timestamps`
   - **Unique Index:** `(ruangan_id, tanggal, jam_mulai)`
   - **Query Index:** `(periode_war_id, tanggal, ruangan_id, status)`
10. **`room_quota_overrides`** *(Katup pembuka manual oleh Dekanat per ruangan & tanggal)*
    - `id`, `periode_war_id` (FK → `periode_war`), `ruangan_id` (FK → `ruangan`), `tanggal` (`date`, nullable — jika `NULL` berlaku seluruh tanggal periode), `is_open_overflow` (boolean, default `false`), `alasan` (text), `created_by` (FK → `users`), `timestamps`
    - **Unique Index:** `(periode_war_id, ruangan_id, tanggal)`
11. **`bookings`**
    - `id`, `periode_war_id` (FK → `periode_war`), `ruangan_id` (FK → `ruangan`), `prodi_id` (FK → `prodi`), `user_id` (FK → `users`), `tanggal` (`date`), `jam_mulai` (`time`), `jam_selesai` (`time`), `jumlah_slot` (int), `is_external_jurusan` (boolean — `true` jika `prodi.jurusan_id !== ruangan.jurusan_id`, mempercepat kalkulasi validator & laporan), `nama_kegiatan` (string), `keterangan` (text, nullable), `status` (enum: `confirmed`, `cancelled_by_prodi`, `cancelled_by_dekanat`), `cancelled_by` (nullable FK → `users`), `cancelled_at` (`timestamptz`, nullable), `alasan_pembatalan` (text, nullable), `is_dekanat_override` (boolean, default `false`), `timestamps`
    - **Query Index:** `(periode_war_id, ruangan_id, tanggal, status, is_external_jurusan)`, `(prodi_id, status)`
12. **`booking_slots`**
    - `id`, `booking_id` (FK → `bookings` ON DELETE CASCADE), `room_slot_id` (FK → `room_slots`), `is_active` (boolean, default `true`), `created_at`
    - **Partial Unique Index:** `(room_slot_id) WHERE is_active = true`
13. **`activity_logs`** (Append-Only — Tanpa DELETE, Tanpa Soft Delete)
    - `id`, `user_id` (nullable FK → `users`), `role`, `action`, `entity_type`, `entity_id`, `metadata` (`jsonb`), `ip_address`, `user_agent`, `created_at`
14. **`notifications`** (Laravel UUID database notifications)
    - `id`, `type`, `notifiable_type`, `notifiable_id`, `data` (`jsonb`), `read_at`, `timestamps`

### 5.2 Algoritma Atomik `BookingQuotaValidator` + `BookingService`

Saat `POST /api/v1/booking` masuk dengan `room_slot_ids` (1 atau beberapa slot berurutan di ruangan `R` dan tanggal `T`):
1. Jalankan `DB::transaction()`:
   - **Lock ruangan target** (`Ruangan::lockForUpdate()->findOrFail($ruanganId)`) → menserialisasi pengecekan kuota 50% untuk ruangan `R` agar 20+ request prodi luar yang datang bersamaan **tidak bisa menembus kuota secara paralel**.
   - **Lock seluruh slot yang diminta** secara terurut (`RoomSlot::whereIn('id', $sortedIds)->orderBy('id')->lockForUpdate()->get()`).
   - Validasi seluruh slot berasal dari `(ruangan_id, tanggal, periode_war_id)` yang sama, berurutan tanpa jeda, dan seluruhnya berstatus `kosong`. Jika ada yang sudah `terisi`/`ditutup` → throw `SlotNotAvailableException` (`409 SLOT_TAKEN`).
   - Cek apakah pemohon adalah **Prodi Luar Jurusan** (`$isExternal = $prodi->jurusan_id !== $ruangan->jurusan_id`) dan bukan override Dekanat:
     - Jika `$isExternal`:
       - Cek apakah **katup pembuka sisa aktif**:
         - `periode_war.batas_prioritas_pemilik_at !== null && now()->gte(batas_prioritas_pemilik_at)`, **ATAU**
         - Terdapat `room_quota_overrides` aktif (`is_open_overflow = true`) untuk `(periode_war_id, ruangan_id, tanggal)` atau `(periode_war_id, ruangan_id, NULL)`.
       - Jika katup pembuka **belum aktif**:
         - Hitung `total_slot_operasional` di `(R, T)` (slot dengan status ≠ `ditutup`, misal 14).
         - Hitung `batas_kuota_luar = floor(total_slot_operasional * (100 - persentase_lock) / 100)` (untuk 50% & 14 slot → `7`).
         - Hitung `terpakai_luar = SUM(jumlah_slot)` dari `bookings` berstatus `confirmed` dan `is_external_jurusan = true` di `(R, T)`.
         - Jika `terpakai_luar + count($slotIds) > batas_kuota_luar` → throw `QuotaExternalExceededException` (`403 QUOTA_EXTERNAL_EXCEEDED`).
   - Update semua `room_slots` → `status = 'terisi'`, insert 1 record `bookings` + record `booking_slots`, tulis `activity_logs`.
2. Setelah transaksi commit: kirim In-App Notification + dispatch `SendBookingConfirmationEmail` via Redis queue.

---

## 6. Spesifikasi API Lengkap (`/api/v1`)

### 6.1 Public Endpoints (Tanpa Login — Landing Page)
| Method | Endpoint | Deskripsi |
|--------|----------|-----------|
| `GET` | `/public/periode-aktif` | Info periode jadwal aktif |
| `GET` | `/public/jadwal` | Jadwal terkonfirmasi (filter: `tanggal`, `sesi`, `gedung_id`, `jurusan_id`, `prodi_id`, `ruangan_id`) |
| `GET` | `/public/filter-options` | Daftar gedung, jurusan, prodi, ruangan aktif untuk filter publik |

### 6.2 Autentikasi & Reset Password
| Method | Endpoint | Role | Rate Limit | Deskripsi |
|--------|----------|------|------------|-----------|
| `POST` | `/auth/login` | Public | 5/menit/IP & akun (lockout 15m) | Login, return access token + set HttpOnly refresh cookie |
| `POST` | `/auth/refresh` | Public (Cookie) | 30/menit | Rotasi refresh token & terbitkan access token baru |
| `POST` | `/auth/logout` | Auth | 60/menit | Revoke token & hapus cookie |
| `GET` | `/auth/me` | Auth | 60/menit | Profil user login (role, prodi, jurusan) |
| `POST` | `/auth/reset-password` | Public | 5/menit/IP | Submit password baru via token one-time dari email |
| `POST` | `/auth/change-password` | Auth | 10/menit | Ganti password mandiri |

### 6.3 Master Data
| Method | Endpoint | Role | Deskripsi |
|--------|----------|------|-----------|
| `GET` / `POST/PUT/DELETE` | `/jurusan`, `/jurusan/{id}` | Auth (GET) / Dekanat (CRUD) | Manajemen 7 Jurusan |
| `GET` / `POST/PUT/DELETE` | `/prodi`, `/prodi/{id}` | Auth (GET) / Dekanat (CRUD) | Manajemen Prodi lintas jenjang |
| `GET` / `POST/PUT/DELETE` | `/gedung`, `/gedung/{id}` | Auth (GET) / Dekanat (CRUD) | Manajemen Gedung |
| `GET` / `POST/PUT/DELETE` | `/ruangan`, `/ruangan/{id}` | Auth (GET) / Dekanat (CRUD) | Manajemen 56 Ruangan + filter kapasitas/fasilitas |

### 6.4 Periode War, Kalender Ringkas & Quick War
| Method | Endpoint | Role | Deskripsi |
|--------|----------|------|-----------|
| `GET` / `POST` / `PUT` | `/periode-war`, `/periode-war/{id}` | Auth (GET) / Dekanat | Kelola periode war, `persentase_lock`, `batas_prioritas_pemilik_at` |
| `POST` | `/periode-war/{id}/aktifkan` | Dekanat | Aktifkan periode & generate seluruh slot `kosong` |
| `POST` | `/periode-war/{id}/tutup` | Dekanat | Tutup periode war |
| `GET` | `/kalender` | Auth | Jadwal ringkas per hari + jurusan/gedung + sesi (`pagi`/`siang`/`sore`/`semua`) + ringkasan kuota luar per ruangan (`used_external`, `max_external`, `is_open_overflow`) |
| `GET` | `/kalender/quick-search` | Auth | **Quick War Finder:** input `tanggal`, `jam_mulai`, `jumlah_slot` (1–4), `kapasitas_min`, opsional `jurusan_id`/`gedung_id` → return daftar ruangan yang `kosong` & **lolos validator** untuk user login |
| `PATCH` | `/room-slots/{id}` | Dekanat | Tutup/buka manual slot tertentu (misal maintenance) + log |
| `POST` | `/ruangan/{id}/open-overflow` | Dekanat | Buka penuh sisa slot ruangan (per tanggal atau seluruh periode) untuk prodi luar + alasan + log |

### 6.5 War Booking, Pembatalan & Override
| Method | Endpoint | Role | Rate Limit | Deskripsi |
|--------|----------|------|------------|-----------|
| `POST` | `/booking` | Staff Prodi & Dekanat | 10/menit/user | Submit war booking (mendukung 1 atau multi-slot berurutan) dengan `BookingQuotaValidator` |
| `GET` | `/booking`, `/booking/{id}` | Auth | 60/menit | List & detail booking (Prodi: miliknya; Dekanat: semua) |
| `DELETE` | `/booking/{id}` | Auth | 30/menit | Batalkan booking (Prodi: sesuai batas waktu; Dekanat: kapanpun + wajib `alasan_pembatalan`) |
| `POST` | `/booking/{id}/override-pindah` | Dekanat | 30/menit | Pindahkan booking ke ruangan/slot lain secara atomik + wajib `alasan` + notifikasi + log |

### 6.6 Manajemen User, Notifikasi, Dashboard & Laporan
| Method | Endpoint | Role | Deskripsi |
|--------|----------|------|-----------|
| `GET/POST/PUT` | `/users`, `/users/{id}` | Dekanat | Kelola akun Staff Prodi (email wajib, kirim temp password via queue) |
| `POST` | `/users/{id}/reset-password` | Dekanat | Trigger reset password → kirim one-time link ke email target + log permanen |
| `GET` / `POST` | `/notifications`, `/notifications/{id}/read`, `/notifications/read-all` | Auth | Notifikasi in-app + badge counter |
| `GET` | `/dashboard/prodi`, `/dashboard/dekanat` | Sesuai Role | Statistik & ringkasan operasional |
| `GET` | `/laporan/penggunaan`, `/laporan/penggunaan/export` | Dekanat | Laporan tabel + chart & ekspor CSV/PDF |
| `GET` | `/laporan/log-aktivitas` | Dekanat | Audit log permanen (read-only) |

---

## 7. Standar Desain UI/UX (Berbasis `DESIGN-TEMPLATE.md`)

Pada Fase 0, `DESIGN-TEMPLATE.md` disalin menjadi `DESIGN.md` dengan konfigurasi **Jadwalin FT**:
- **Preset Gaya Visual:** **A. Solid Clean Dual-Theme** (permukaan solid bersih tanpa gradien ramai, kontras ≥ 4.5:1 di Light & Dark Mode).
- **Warna Aksen:** Navy Akademik `#1A2D54` (Light) / Emas Hangat `#E7C983` (Dark), Highlight Gold `#D4AF37`.
- **Status Slot Minimalis:**
  - `Kosong`: Permukaan bersih / hijau lembut (interaktif, klik langsung buka drawer booking)
  - `Terisi`: Merah/rose lembut atau abu solid terukur (non-interaktif untuk Staff Prodi, klik untuk detail bagi Dekanat)
  - `Tutup`: Abu netral bergaris tipis (ruangan maintenance)
- **Pairing Tipografi:** `Plus Jakarta Sans` (base desktop `14px–15px`) + `JetBrains Mono` (jam slot, kode ruangan, kuota `3/7`).
- **Aturan Wajib Non-Negotiable:**
  - Tanpa emoji Unicode mentah (`lucide-react` stroke `1.75px`).
  - Logo & Favicon SVG kustom Jadwalin FT.
  - Halaman Login terpusat penuh (`100dvh`), **tanpa tombol shortcut "Login Cepat Akun Test"**.
  - CRUD daftar panjang menggunakan **Slide-Over Side Drawer** (`min(540px, 100vw)`, Bottom Sheet di mobile `<= 640px`).
  - Grid statistik deterministik (`1 → 2 → 4` kolom, anti formasi `3 + 1`), `scrollbar-gutter: stable`, `grid > * { min-width: 0 }`.
  - Bahasa manusiawi tanpa jargon teknis.

---

## 8. Tahapan Implementasi (Roadmap Detail)

### Fase 0: Persiapan Lingkungan, Repositori & Standar Desain
- [ ] Salin `DESIGN-TEMPLATE.md` → `DESIGN.md` dan isi seluruh konfigurasi Proyek Jadwalin FT.
- [ ] Buat `docker-compose.yml` (`postgres:16-alpine`, `redis:7-alpine`, `axllent/mailpit`).
- [ ] Inisialisasi `backend/` (Laravel 11) + install seluruh packages backend.
- [ ] Inisialisasi `frontend/` (Vite + React 18 + TypeScript) + install seluruh packages frontend.
- [ ] Konfigurasi `.env.example`, `.gitignore`, dan CORS (`supports_credentials => true`).

**DoD:** Container Postgres, Redis, Mailpit sehat; `php artisan about` dan `npm run dev` berjalan tanpa error.

---

### Fase 1: Skema Database, Model & Seeding Data Master Excel
- [ ] Buat seluruh migration PostgreSQL (termasuk `room_slots` bersih, `room_quota_overrides`, `bookings` + `is_external_jurusan`, `booking_slots` dengan partial unique index, `users` dengan partial unique index 1 akun aktif/prodi, `activity_logs`, `notifications`).
- [ ] Buat Eloquent Models lengkap dengan `$fillable`, `$casts`, dan relasi.
- [ ] Buat `RoleSeeder`, `JurusanProdiSeeder` (7 Jurusan, 17 Prodi war-eligible + 1 PPI), `DekanatUserSeeder`.
- [ ] Buat `GedungRuanganExcelSeeder` parsing `Pendataan_Kelas_7_Jurusan_Fakultas_Teknik.xlsm` (sheet `Pendataan Kelas`, baris 8+, exclude `H21`, `H22`, `H23` → tepat **56 ruangan** dengan `jurusan_id` & fasilitas JSON akurat).

**DoD:** `php artisan migrate:fresh --seed` sukses 100% dengan verifikasi jumlah tepat 7 jurusan, 17 prodi + PPI, dan 56 ruangan.

---

### Fase 2: Autentikasi, Keamanan, Manajemen User & Audit Log
- [ ] Implementasikan `ActivityLogService` (append-only, permanen).
- [ ] Implementasikan `AuthTokenService` & `AuthController` (login + lockout 5x/15m, Sanctum 15m + HttpOnly `SameSite=Strict` refresh cookie 7 hari dengan rotasi, logout, `/auth/me`, ganti password).
- [ ] Implementasikan `RoleMiddleware` (resolve role dari DB) & Redis rate limiters (`login`, `booking`, `api`).
- [ ] Implementasikan `UserController` & `PasswordResetService`:
  - Buat akun Staff Prodi → kirim temp password via Redis queue (tidak pernah tampil ke Dekanat).
  - Trigger reset password → kirim one-time link 1 jam ke email target (memuat nama Dekanat + waktu) + catat `activity_logs`.
  - Nol fitur/kode impersonate.

**DoD:** Seluruh Feature Test auth, lockout, refresh rotation, reset password, dan email Mailpit lulus.

---

### Fase 3: Manajemen Master Data (CRUD & Policies)
- [ ] Implementasikan Controller, Form Request, API Resource, dan Policy untuk `Jurusan`, `Prodi`, `Gedung`, dan `Ruangan` (filter `spatie/laravel-query-builder`).
- [ ] Catat seluruh mutasi master data di `activity_logs`.
- [ ] Proteksi integritas (blokir hapus entitas yang memiliki booking aktif, arahkan ke nonaktifkan).

**DoD:** Feature Test CRUD & otorisasi (403 untuk Staff Prodi pada mutasi) lulus.

---

### Fase 4: Engine Periode War, Slot Generator & Kalender Ringkas
- [ ] Implementasikan `PeriodeWarController` (termasuk konfigurasi `persentase_lock` & opsional `batas_prioritas_pemilik_at`).
- [ ] Implementasikan `SlotGeneratorService`: generate 14 slot/hari (`07.30–19.10`, 50 menit) untuk hari operasional (Senin–Sabtu) dengan status awal bersih `kosong` menggunakan batch insert dalam transaksi.
- [ ] Implementasikan `KalenderController`:
  - `GET /kalender`: data terfilter per hari, jurusan/gedung, dan sesi waktu (`pagi`/`siang`/`sore`/`semua`), lengkap dengan metadata kuota luar per ruangan (`used_external`, `max_external`, `is_open_overflow`) dan masking privasi untuk Staff Prodi.
  - `GET /kalender/quick-search`: filter cepat ruangan `kosong` yang langsung lolos `BookingQuotaValidator` untuk durasi 1–4 SKS.
- [ ] Implementasikan `PATCH /room-slots/{id}` & `POST /ruangan/{id}/open-overflow` khusus Dekanat + audit log.

**DoD:** Unit & Feature Test memverifikasi jumlah slot tepat (14 slot/hari × hari operasional × 56 ruangan), filter sesi & quick-search akurat, serta masking data Staff Prodi berjalan benar.

---

### Fase 5: Core War Booking Engine, `BookingQuotaValidator`, Override & Notifikasi
- [ ] Implementasikan `EnsureWarIsActive` middleware.
- [ ] Implementasikan `BookingQuotaValidator` & `BookingService`:
  - Atomic lock pada `ruangan` + `room_slots` terurut (`ORDER BY id ASC` + `lockForUpdate()`).
  - Validasi ketersediaan slot (`409 SLOT_TAKEN`) & validasi kuota 50% per ruangan/hari (`403 QUOTA_EXTERNAL_EXCEEDED`), termasuk pengecekan `batas_prioritas_pemilik_at` dan `room_quota_overrides`.
  - Pembatalan Staff Prodi (sesuai batas waktu) & Pembatalan/Override Pindah oleh Dekanat (wajib alasan + audit log).
  - In-App Notification + Redis Queue Email (`SendBookingConfirmationEmail`, `SendBookingCancelledByDekanatEmail`).
- [ ] Implementasikan `NotificationController`.

**DoD:**
- Uji skenario **Kombo Opsi A + Pembuka Sisa**: prodi luar ditolak di slot ke-8 pada ruangan 14 slot sebelum cutoff; diterima setelah cutoff/override Dekanat; pemilik selalu bebas mengambil hingga 100%; ruangan besar (`H5`, `E.21`) tidak bisa diborong 100% oleh prodi luar.
- **Uji konkurensi ≥ 20 request paralel** ke slot yang sama → tepat 1 berhasil (`201`), 19 ditolak (`409 SLOT_TAKEN`), dan **uji konkurensi kuota 50%** (misal 10 prodi luar menembak slot berbeda di ruangan `H5` saat kuota tersisa 1) → tepat 1 berhasil, 9 ditolak (`403 QUOTA_EXTERNAL_EXCEEDED`).

---

### Fase 6: API Landing Page Publik, Dashboard, Laporan & Ekspor (CSV/PDF)
- [ ] Implementasikan `PublicJadwalController` dengan cache Redis singkat (30–60 detik, auto-invalidate saat booking/cancel).
- [ ] Implementasikan `DashboardController` (Prodi & Dekanat).
- [ ] Implementasikan `LaporanController` & `ReportExportService` (tabel + dataset chart, ekspor CSV via `league/csv` & PDF via `barryvdh/laravel-dompdf`, serta paginasi `activity_logs`).

**DoD:** Endpoint publik aman tanpa data sensitif, ekspor CSV & PDF valid, latency p95 API non-PDF < 300ms.

---

### Fase 7: Implementasi Frontend (React 18 + TypeScript + `DESIGN.md`)
#### 7A. Design System, Layout Shell & Auth
- [ ] `tokens.css`, `global.css`, `public.css` (Light + Dark theme), logo & favicon SVG Jadwalin FT.
- [ ] Komponen UI dasar (`Button`, `Input`, `Select`, `Badge`, `Card`, `SlideOverDrawer`, `Toast`, `EmptyState`, `Skeleton`, `ConfirmDialog`).
- [ ] Axios silent-refresh queue + Zustand auth store + route guard + `LoginPage` (terpusat `100dvh`, tanpa login cepat test) & `ResetPasswordPage`.
- [ ] `AppShell` (Desktop Sidebar + Topbar + Notification Bell; Mobile Bottom Nav ≤ 5 menu).

#### 7B. Landing Page Publik
- [ ] `PublicLandingPage` (`/`): status periode aktif, filter hari/sesi/gedung/jurusan/prodi/ruangan, daftar jadwal terkonfirmasi yang bersih & mudah dibaca.

#### 7C. Kalender Ringkas & Mode Quick War
- [ ] `KalenderRuanganPage` dengan **2 tab tampilan**:
  - **Tab "Cari Cepat (Quick War)":** pilih Hari + Jam Mulai + Durasi SKS (1–4) + Kapasitas Min → tampil kartu ruangan `Kosong` yang lolos validator → klik *"Booking Sekarang"*.
  - **Tab "Jadwal Ruangan":** Tab Hari (`Senin`–`Sabtu`), Filter Jurusan/Gedung, Filter Sesi (`Pagi` / `Siang` / `Sore` / `Semua`). Tiap ruangan hanya menampilkan slot `Kosong` / `Terisi` + 1 pill kuota ringkas di header ruangan.
- [ ] **Slide-Over Drawer Booking:** ringkasan ruangan, jam, jumlah SKS, input Nama Kegiatan & Keterangan, penanganan real-time `SLOT_TAKEN` & `QUOTA_EXTERNAL_EXCEEDED` dengan auto-refetch.

#### 7D. Dashboard & Daftar Booking
- [ ] `StaffProdiDashboard` & `DekanatDashboard` (grid 4 kartu deterministik, grafik `recharts`, countdown war).
- [ ] `DaftarBookingPage` (pembatalan Prodi, pembatalan/override pindah Dekanat, tombol *"Buka Sisa untuk Umum"* bagi Dekanat).

#### 7E. Modul Admin Dekanat
- [ ] Master Data (`Jurusan`, `Prodi`, `Gedung`, `Ruangan`) menggunakan **Slide-Over Side Drawer**.
- [ ] `PeriodeWarPage` (termasuk setting `persentase_lock` & `batas_prioritas_pemilik_at`), `UserManagementPage` (buat akun & reset password), `LaporanPage` (chart + ekspor CSV/PDF), `ActivityLogPage`.

**DoD:** Semua halaman terhubung API nyata, nol error runtime, lolos uji Dual-Theme & responsif.

---

### Fase 8: Pengujian Menyeluruh, Quality Gate & Persiapan Deployment
- [ ] Lulus seluruh Unit & Feature Tests backend.
- [ ] Lulus **War Concurrency Stress Test** (≥ 20–50 user paralel untuk slot contention & batas kuota 50% per ruangan).
- [ ] Verifikasi Security Checklist (no impersonate, no token/password leak, immutable `activity_logs`, rate limit aktif).
- [ ] Lolos **Visual Quality Gate `DESIGN.md`** (Desktop `1280×800`, Mobile `390×844`, Zoom `90%–125%`, Light & Dark Mode, 0 console/network error).
- [ ] Siapkan konfigurasi produksi (Dockerfile PHP-FPM + Nginx + Queue Worker, build statis frontend, panduan SMTP & backup PostgreSQL).

---

## 9. Risiko Teknis & Mitigasi

| Risiko | Dampak | Mitigasi |
|--------|--------|----------|
| **Race condition menembus batas kuota 50% ruangan** | 2 prodi luar booking slot berbeda di ruangan sama di detik yang sama sehingga total luar jadi 8/14 | Lock baris `ruangan` (`Ruangan::lockForUpdate()`) di awal transaksi sebelum menghitung `terpakai_luar` dan mengunci `room_slots`. |
| **Deadlock pada multi-slot booking bersamaan** | Request war gagal error 500 | Urutkan `room_slot_ids` (`sort($ids)`) secara konsisten sebelum `SELECT ... FOR UPDATE`. |
| **Salah pemilik ruangan pada Gedung H & G** | Perhitungan kuota 50% salah jurusan | Simpan `jurusan_id` eksplisit pada tabel `ruangan` dan verifikasi lewat automated test seeder Excel. |
| **Ruangan jarang dipakai menganggur** | Sisa 50% tidak pernah terpakai | Sediakan `batas_prioritas_pemilik_at` (auto-release) dan tombol manual *"Buka Sisa untuk Umum"* oleh Dekanat. |
| **Email memblokir response saat WAR** | Latency > 300ms | Semua email dikirim asynchronous via **Laravel Queue + Redis**. |
| **Refresh token race saat banyak request 401 paralel** | User ter-logout mendadak | Terapkan *single-flight refresh queue* di Axios interceptor. |

---

*Dokumen ini sudah diselaraskan dengan mekanisme Dynamic Quota Validator 50% per Ruangan (Kombo Opsi A + Katup Pembuka Sisa) serta tampilan Kalender Ringkas + Quick War. Siap dieksekusi mulai Fase 0 kapan pun Anda setujui.*
