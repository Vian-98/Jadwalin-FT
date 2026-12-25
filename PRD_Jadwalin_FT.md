# Product Requirements Document (PRD)

> **Catatan:** aturan kuota 50%, jurusan pemilik ruangan, dan grid 14 slot di dokumen ini sudah tidak berlaku. Aturan terkini ada di `README.md`.

## Jadwalin FT — Sistem Penjadwalan WAR Ruangan
### Fakultas Teknik, Universitas Lampung

**Versi:** 1.3  
**Tanggal:** Desember 2024  
**Status:** Draft  
**Changelog v1.1:** Tambah mekanisme keamanan reset password (F-AUTH-04 direvisi, F-AUTH-05 baru, seksi 8.4 diperbarui).  
**Changelog v1.2:** Koreksi data prodi per jurusan (lengkap dengan jenjang), koreksi data ruangan Teknik Elektro (H21–H23 dihapus), klarifikasi mekanisme lock 50% (permanen selama periode, bukan berbasis durasi), slot waktu 50 menit mulai 07.30, aula masuk war biasa, email provider ditangguhkan ke fase berikutnya.  
**Changelog v1.3:** Perbaikan inkonsistensi — total ruangan 56 (bukan 59), perbaiki contoh relasi prodi di F-MASTER-02, hapus referensi "fase lock berakhir" di dashboard dan pembatalan booking, hapus "durasi periode lock" dari capability Dekanat.

---

## 1. Latar Belakang & Konteks

Fakultas Teknik Universitas Lampung memiliki 7 jurusan dengan total 56 ruangan yang tersebar di beberapa gedung. Setiap jurusan menaungi satu atau lebih program studi (prodi). Saat ini proses pemesanan ruangan dilakukan secara manual atau tidak terstruktur, yang mengakibatkan konflik pemesanan antar-prodi karena semua prodi di bawah satu jurusan bersaing memperebutkan slot ruangan yang sama tanpa mekanisme yang adil dan transparan.

Sistem ini dibangun untuk menggantikan proses tersebut dengan mekanisme **war (booking cepat-cepatan berbasis waktu)** yang terkontrol, dilengkapi kebijakan proteksi alokasi 50% per jurusan di tahap awal periode penjadwalan.

---

## 2. Hierarki Organisasi (Kritis — Jangan Salah Tafsir)

```
Fakultas Teknik
└── Jurusan (7 jurusan) ← pemilik gedung/ruangan
    └── Program Studi (Prodi) ← yang melakukan pemesanan ruangan
```

**Relasi penting:**
- Ruangan adalah milik **Jurusan**, bukan milik Prodi.
- Prodi berada **di bawah** Jurusan. Satu jurusan bisa punya lebih dari satu prodi, lintas jenjang (D3, D4, S1, S2, S3).
- Prodi-prodi dalam satu jurusan yang sama akan saling bersaing memperebutkan slot reserved jurusan mereka, plus bisa booking ruangan jurusan lain di slot yang open.
- Prodi dari jurusan lain **tidak bisa mengambil slot reserved** milik jurusan tersebut selama periode war berlangsung.
- Contoh: Prodi Teknik Sipil S1 dan Prodi Teknik Lingkungan S1 sama-sama berada di bawah Jurusan Teknik Sipil. Keduanya bisa mengambil slot reserved Jurusan Teknik Sipil, tapi tidak bisa mengambil slot reserved Jurusan Teknik Elektro.

**Data Jurusan, Prodi, & Gedung:**

| No | Jurusan | Prodi di Bawahnya | Jenjang | Gedung Utama |
|----|---------|-------------------|---------|--------------|
| 1 | Teknik Elektro | Teknik Elektro | S1 | Gedung H |
| | | Teknik Informatika | S1 | |
| | | Teknik Elektro | S2 | |
| 2 | Teknik Sipil | Teknik Sipil | D3 | Gedung E + Ruang Baja |
| | | Teknik Sipil | S1 | |
| | | Teknik Lingkungan | S1 | |
| | | Teknik Sipil | S2 | |
| | | Teknik Sipil (Ilmu Teknik) | S3 | |
| 3 | Teknik Mesin | Teknik Mesin | D3 | Gedung H |
| | | Teknologi Rekayasa Otomotif | D4 | |
| | | Teknik Mesin | S1 | |
| | | Teknik Mesin | S2 | |
| 4 | Teknik Geodesi dan Geomatika | Teknik Survey dan Pemetaan | D3 | Gedung G |
| | | Teknik Geodesi | S1 | |
| 5 | Teknik Geofisika | Teknik Geofisika | S1 | Gedung TG + G |
| | | Teknik Geologi | S1 | |
| 6 | Teknik Kimia | Teknik Kimia | S1 | Gedung L |
| 7 | Arsitektur | Arsitektur | S1 | Gedung B |
| — | Program Profesi (Tingkat Fakultas) | Program Profesi Insinyur (PPI) | Profesi | — |

> Program Profesi Insinyur (PPI) berada di tingkat fakultas, bukan di bawah jurusan manapun. Kebutuhan ruangnya dikelola langsung oleh Dekanat — tidak ikut war, tidak punya akun Staff Prodi sendiri di v1.

> Jurusan Teknik Geodesi dan Geomatika adalah nama resmi jurusan; nama singkat "Teknik Geodesi" tetap dipakai sebagai label tampilan di sistem.

**Data Jurusan & Gedung (ringkasan):**

| No | Jurusan | Gedung Utama | Jumlah Ruangan |
|----|---------|--------------|----------------|
| 1 | Teknik Kimia | Gedung L | 7 |
| 2 | Teknik Mesin | Gedung H (Lantai 1, 3) | 7 |
| 3 | Arsitektur | Gedung B | 6 |
| 4 | Teknik Sipil | Gedung E + Ruang Baja | 14 |
| 5 | Teknik Elektro | Gedung H (Lantai 1–3) | 5 |
| 6 | Teknik Geodesi dan Geomatika | Gedung G | 6 |
| 7 | Teknik Geofisika | Gedung TG + Gedung G | 11 |

> Teknik Mesin dan Teknik Elektro berbagi Gedung H di kelompok ruangan yang berbeda. Lock 50% berlaku per kelompok ruangan masing-masing jurusan, bukan per gedung keseluruhan. Teknik Geofisika sebagian ruangannya secara fisik berada di Gedung G namun tetap tercatat sebagai ruangan milik Jurusan Teknik Geofisika.

---

## 3. Tujuan Produk

1. Menyediakan platform terpusat untuk pemesanan ruangan kuliah/kegiatan berbasis slot waktu.
2. Mencegah konflik jadwal melalui mekanisme real-time booking (war).
3. Memberikan jaminan ketersediaan ruangan untuk jurusan pemilik gedung melalui kebijakan lock 50%.
4. Memberikan transparansi penuh kepada semua prodi tentang status ketersediaan ruangan.
5. Memberikan dekanat kontrol penuh atas konfigurasi sistem, override, dan pengawasan.

---

## 4. Ruang Lingkup (Scope)

### 4.1 Dalam Scope (MVP)
- **Landing page publik (tanpa login):** menampilkan jadwal terkonfirmasi — siapa (prodi), kapan (hari/jam), di ruangan mana
- Autentikasi dan manajemen user (2 role)
- Master data: jurusan, prodi, gedung, ruangan
- Mekanisme war booking dengan race condition protection
- Kebijakan lock 50% kapasitas per jurusan di periode awal
- Jadwal mingguan / periodik
- Dashboard per role
- Notifikasi status booking (berhasil/gagal/konflik)
- Riwayat dan laporan pemesanan

### 4.2 Di Luar Scope (fase berikutnya)
- Integrasi dengan SIAKAD / sistem akademik eksternal
- Pemesanan ruangan untuk ujian (workflow berbeda)
- Mobile app native
- Automated scheduling / AI suggestion

---

## 5. Pengguna & Role

Sistem hanya memiliki **2 role utama**. Tidak ada role tambahan, tidak ada superadmin terpisah — dekanat mengambil fungsi admin.

### 5.1 Staff Prodi
**Siapa:** Staf administrasi atau operator yang ditunjuk oleh masing-masing program studi.

**Kemampuan:**
- Login ke sistem
- Melihat kalender ketersediaan ruangan (semua ruangan, semua jurusan)
- Melakukan war booking: memilih ruangan, hari, jam, durasi, lalu submit
- Melihat status booking milik prodinya (pending/confirmed/rejected/expired)
- Membatalkan booking milik prodinya (sebelum jadwal berlangsung, dalam batas waktu tertentu)
- Melihat riwayat booking prodinya

**Tidak bisa:**
- Mengubah data master (ruangan, jurusan, prodi)
- Melihat data booking prodi lain secara detail (hanya status ketersediaan ruangan)
- Mengakses ruangan yang masih dalam masa lock jurusan lain
- Override konflik

### 5.2 Staff Dekanat
**Siapa:** Staf administrasi di tingkat fakultas/dekanat.

**Kemampuan:**
- Semua yang bisa dilakukan Staff Prodi
- Manajemen master data: jurusan, prodi, ruangan, gedung
- Manajemen user: membuat akun Staff Prodi, assign ke prodi yang tepat, reset password
- Konfigurasi periode war: membuka/menutup periode penjadwalan, mengatur tanggal mulai war
- Konfigurasi kebijakan lock: mengatur persentase lock per jurusan (default 50%)
- Override booking: memaksa batalkan atau pindah booking apapun (dengan log alasan)
- Melihat seluruh data booking semua prodi
- Melihat laporan konflik dan log aktivitas sistem
- Ekspor laporan (CSV/PDF)

---

## 6. Fitur Utama & Spesifikasi Fungsional

### 6.1 Autentikasi

**F-AUTH-01: Login**
- Endpoint: `POST /api/auth/login`
- Input: `email`, `password`
- Output: JWT access token + refresh token
- Token access: expire 15 menit
- Token refresh: expire 7 hari, disimpan di HttpOnly cookie
- Brute-force protection: rate limit 5 kali gagal → lockout 15 menit per IP dan per akun

**F-AUTH-02: Logout**
- Invalidate refresh token di sisi server (token denylist / revocation)
- Hapus HttpOnly cookie

**F-AUTH-03: Refresh Token**
- Endpoint: `POST /api/auth/refresh`
- Menggunakan refresh token dari cookie, terbitkan access token baru

**F-AUTH-04: Pembuatan Akun Staff Prodi (hanya Dekanat)**
- Dekanat mengisi: `nama`, `email`, `prodi` (assign ke satu prodi spesifik)
- Field `email` **wajib diisi** dan harus valid — ini adalah alamat email resmi Staff Prodi yang bersangkutan
- Email digunakan untuk: login, semua notifikasi sistem, dan **satu-satunya tujuan pengiriman reset password**
- Sistem generate password sementara acak dan kirim ke email Staff Prodi via queue job
- Dekanat tidak pernah melihat password ini — UI hanya menampilkan: *"Akun berhasil dibuat. Password sementara telah dikirim ke email terdaftar."*
- Satu prodi hanya boleh punya satu akun aktif di v1

**F-AUTH-05: Reset Password oleh Dekanat**
- Dekanat bisa trigger reset password untuk akun Staff Prodi manapun
- Flow:
  1. Dekanat klik "Reset Password" pada akun target
  2. Sistem generate one-time reset link (token acak, expire 1 jam, disimpan sebagai hash di DB)
  3. Link dikirim ke **email terdaftar akun Staff Prodi tersebut** — bukan ditampilkan ke Dekanat
  4. UI Dekanat hanya menampilkan: *"Link reset telah dikirim ke email terdaftar akun ini."*
  5. Staff Prodi membuka email, klik link, set password baru sendiri
- Aksi reset dicatat di `activity_logs`: siapa yang trigger, akun siapa yang direset, waktu, IP address
- Log ini tidak bisa dihapus oleh siapapun termasuk Dekanat
- **Tidak ada fitur impersonate** — Dekanat tidak bisa login sebagai user lain dalam kondisi apapun; fitur ini tidak dibuat sama sekali

---

### 6.2 Master Data

**F-MASTER-01: Jurusan**
- Atribut: `id`, `nama`, `kode`, `gedung_utama`, `created_at`, `updated_at`
- 7 jurusan sesuai data existing
- Hanya Dekanat yang bisa CRUD

**F-MASTER-02: Program Studi (Prodi)**
- Atribut: `id`, `nama`, `kode`, `jurusan_id` (FK ke Jurusan), `created_at`, `updated_at`
- Relasi: banyak prodi → satu jurusan (many-to-one)
- Hanya Dekanat yang bisa CRUD

> Contoh relasi: Prodi Teknik Lingkungan S1 memiliki `jurusan_id` yang menunjuk ke Jurusan Teknik Sipil. Prodi Teknik Informatika S1 memiliki `jurusan_id` yang menunjuk ke Jurusan Teknik Elektro.

**F-MASTER-03: Gedung**
- Atribut: `id`, `nama`, `kode`, `jurusan_id` (FK — gedung utama milik jurusan mana), `created_at`, `updated_at`
- Hanya Dekanat yang bisa CRUD

**F-MASTER-04: Ruangan**
- Atribut: `id`, `nama`, `kode`, `gedung_id` (FK), `lantai`, `kapasitas`, `fasilitas` (JSON: tv, ac, proyektor, papan_tulis, kursi_mahasiswa, meja_dosen, kipas_angin, jaringan_internet, gorden_layar), `kondisi` (enum: baik, rusak_ringan, rusak_berat), `is_active` (boolean), `catatan`, `created_at`, `updated_at`
- 56 ruangan sesuai data existing (di-seed dari file Excel)
- Hanya Dekanat yang bisa CRUD; Staff Prodi hanya READ

**Data seed ruangan berdasarkan Excel:**

```
Teknik Kimia (Gedung L):
  L1.1, L1.2, L1.3, L1.4 (Lantai 1, kapasitas 50)
  Unit Layanan Komputer (Lantai 1, kapasitas 60)
  Aula Tekim (Lantai 2, kapasitas 200)
  L3.1 (Lantai 3, kapasitas 50)

Teknik Mesin (Gedung H):
  H.1.1 (Lantai 1, kapasitas 60), H.1.2 (35), H.1.3 (35), H.1.4 (45)
  H.3.1 (Lantai 3, kapasitas 25), H.3.2 (25)
  Ruang Aula (Lantai 3, kapasitas 100)

Arsitektur (Gedung B):
  SG.2.1 (Lantai 2, kapasitas 50), SG.2.2 (32), B.2.1 (100)
  Ruang Studio 3 (Lantai 1, kapasitas 90)
  B.1.1 (60), B.1.2 (40)

Teknik Sipil (Gedung E + Ruang Baja):
  E.1.2 (Lantai 1, kapasitas 45), E.1.3 (40)
  E.24.A (Lantai 2, 32), E.24.B (45), E.23 (36), E.22 (32), E.21 (168)
  Baja 1–3, Mektan 2.1–2.3, Baja 7 (masing-masing kapasitas 15)

Teknik Elektro (Gedung H):
  H5 (Lantai 3, kapasitas 120), H17 (Lantai 3, kapasitas 40)
  H18 (Lantai 1, kapasitas 40), H19 (Lantai 2, kapasitas 40), H20 (Lantai 3, kapasitas 40)
  [H21, H22, H23 — tidak valid, dihapus dari data]

Teknik Geodesi (Gedung G):
  G.1.1 (Lantai 1, kapasitas 40)
  G.2.2 (Lantai 2, 100), G.2.3 (100), G.2.4 (40), G.2.5 (35)
  G.3.1 (Lantai 3, kapasitas 80)

Teknik Geofisika (Gedung TG + G):
  TG.B.1.11 (TG/Lantai 1, kapasitas 40), TG.B.1.12 (30)
  TG.B.1.5 (G/Lantai 3, 40), TG.B.1.6 (44)
  TG.A.1.7 (TG/Lantai 1, 30), TG.A.1.5 (TG/Lantai 3, 40)
  TG.A.1.3 (G/Lantai 3, 40)
  TG.A.3.1 (G/Lantai 3, 30)
  TG.A.3.2 (G/Lantai 3, 30), TG.A.3.3 (G/Lantai 3, 30)
  [TG.A.3.2 & TG.A.3.3 tercatat dengan catatan "Khusus Teknik Lingkungan" di data Excel —
   keduanya tetap milik Jurusan Teknik Geofisika; penugasan prioritas ke Prodi Teknik Lingkungan
   dikonfigurasi Dekanat via master data, bukan lock terpisah]
```

---

### 6.3 Mekanisme War Booking

Ini adalah fitur inti sistem. "War" berarti semua prodi yang eligible bisa submit booking pada waktu yang sama, dan sistem menjamin hanya satu pemenang per slot dengan perlindungan race condition.

**F-WAR-01: Periode War**
- Dekanat mengkonfigurasi satu atau lebih **Periode Penjadwalan** (misalnya: "Semester Genap 2024/2025")
- Setiap periode memiliki:
  - `nama`, `semester`, `tahun_akademik`
  - `tanggal_mulai_war`: tanggal & jam war dibuka untuk semua prodi
  - `tanggal_akhir_war`: war ditutup
  - `tanggal_berlaku_mulai`: mulai tanggal berapa jadwal yang dipesan berlaku
  - `tanggal_berlaku_akhir`: sampai tanggal berapa jadwal berlaku
  - `status` (enum: draft, aktif, tutup, arsip)

**F-WAR-02: Kebijakan Lock 50%**

Ini adalah mekanisme proteksi inti. Selama periode war berlangsung, 50% slot di setiap kelompok ruangan jurusan **hanya bisa diakses oleh prodi-prodi yang berada di bawah jurusan pemilik ruangan tersebut**.

- Tidak ada "fase lock yang berakhir". Lock 50% berlaku **sepanjang periode war aktif**.
- Prodi dari jurusan lain tidak bisa booking slot yang masuk kuota reserved, titik.
- Sisa 50% slot lainnya bersifat open — bisa direbut siapapun lintas jurusan dengan sistem cepat-cepatan.
- Contoh: Jurusan Teknik Elektro punya 5 ruangan. Jika setiap hari ada 14 slot (07.30–19.10), total = 70 slot/hari. 35 slot/hari di-reserved untuk prodi di bawah Teknik Elektro (Teknik Elektro S1, Teknik Informatika, Teknik Elektro S2). 35 slot/hari sisanya open untuk semua prodi.
- Lock per-slot: sistem menandai setiap slot individu sebagai `reserved_for_jurusan_id` atau `open` saat periode dibuat. Tidak ada job scheduler untuk membuka lock — slot open sejak awal tetap open, slot reserved tetap reserved sampai periode berakhir.

**Implementasi lock:**
Saat Dekanat mengaktifkan periode war, `SlotGeneratorService` generate semua `room_slots` untuk rentang tanggal periode. Dari total slot per ruangan, 50% (dibulatkan ke bawah) di-mark `reserved_for_jurusan_id = [jurusan pemilik ruangan]`, sisanya `reserved_for_jurusan_id = NULL` (open). Distribusi slot reserved vs open **merata antar hari** agar tidak semua slot reserved menumpuk di awal minggu.

**F-WAR-03: Proses Booking (War Submission)**

Flow:
1. Staff Prodi membuka kalender ketersediaan ruangan.
2. Memilih: ruangan + tanggal + jam mulai + durasi.
3. Sistem menampilkan status slot: `tersedia`, `terbooking`, `reserved_jurusan_lain`, `ditutup`.
4. Staff Prodi klik "Booking Sekarang".
5. Sistem melakukan **atomic check-and-lock** (menggunakan database transaction + pessimistic locking / SELECT FOR UPDATE):
   - Cek apakah slot masih tersedia.
   - Cek apakah slot reserved: jika ya, apakah prodi pemohon termasuk jurusan pemilik.
   - Jika lolos semua pengecekan → insert booking dengan status `confirmed`, slot ditandai terbooking.
   - Jika gagal (slot baru saja diambil orang lain) → kembalikan error `SLOT_TAKEN` dengan pesan yang jelas.
6. Notifikasi hasil dikirim ke Staff Prodi.

**Race condition handling:**
- Semua pengecekan dan insert dilakukan dalam satu database transaction dengan row-level lock (`SELECT FOR UPDATE` pada tabel `room_slots`).
- Tidak boleh ada dua booking berhasil untuk slot yang sama.
- Jika dua request datang bersamaan, yang pertama commit menang; yang kedua mendapat `SLOT_TAKEN`.

**F-WAR-04: Pembatalan Booking**
- Staff Prodi bisa membatalkan booking miliknya selama: war masih aktif ATAU minimal X jam sebelum jadwal berlangsung (dikonfigurasi Dekanat, default: 24 jam sebelumnya).
- Pembatalan akan membebaskan slot kembali. Jika slot tadinya open (`reserved_for_jurusan_id = NULL`), maka kembali ke `tersedia` dan tetap open. Jika slot tadinya reserved untuk jurusan tertentu, maka kembali ke `tersedia` dengan `reserved_for_jurusan_id` dikembalikan ke nilai semula.
- Dekanat bisa membatalkan booking siapapun, kapanpun, dengan wajib mengisi alasan.

---

### 6.4 Kalender & Tampilan Ketersediaan

**F-CAL-01: Kalender Ruangan**
- Tampilan grid: baris = slot waktu (misalnya per jam: 07.00–08.00, dst.), kolom = hari/tanggal.
- Filter: per gedung, per jurusan, per ruangan, per kapasitas minimum.
- Warna status slot:
  - Hijau: tersedia & open
  - Kuning: tersedia tapi reserved untuk jurusan lain (tidak bisa dibooking oleh prodi luar)
  - Merah: sudah terbooking
  - Abu-abu: di luar jam operasional / periode tutup
- Tooltip/klik: menampilkan detail (jurusan pemesan, nama prodi — hanya untuk Dekanat; untuk Staff Prodi hanya tampil "Sudah Terbooking")

**F-CAL-02: Slot Waktu**
- Jam operasional mulai **07.30**, berakhir mengikuti slot terakhir yang masih dalam batas jam yang dikonfigurasi Dekanat.
- Granularitas: **50 menit per slot (1 SKS)**, langsung sambung tanpa jeda.
- Urutan slot: 07.30–08.20, 08.20–09.10, 09.10–10.00, 10.00–10.50, 10.50–11.40, 11.40–12.30, 12.30–13.20, 13.20–14.10, 14.10–15.00, 15.00–15.50, 15.50–16.40, 16.40–17.30, 17.30–18.20, 18.20–19.10 (14 slot/hari).
- Slot bisa dipesan satuan (1 SKS = 50 menit) atau berurutan beberapa slot sekaligus (misalnya 2 slot berturut = 100 menit / 2 SKS) — booking multi-slot harus berurutan di ruangan dan hari yang sama, dianggap sebagai satu booking.
- Hari operasional: Senin–Sabtu (Minggu libur, bisa dikonfigurasi Dekanat).
- Aula (Aula Tekim, Ruang Aula Mesin) mengikuti sistem slot yang sama — masuk war biasa, tidak ada perlakuan khusus.

---

### 6.5 Notifikasi

**F-NOTIF-01: In-App Notification**
- Notifikasi muncul di dashboard saat booking berhasil, gagal, atau dibatalkan pihak Dekanat.
- Badge counter di navbar.

**F-NOTIF-02: Email Notification**
- Konfirmasi booking berhasil (dengan detail jadwal)
- Notifikasi pembatalan oleh Dekanat (dengan alasan)
- **Notifikasi reset password:** setiap kali Dekanat trigger reset, email otomatis terkirim ke akun yang direset berisi link one-time dan informasi siapa yang melakukan reset (nama Staff Dekanat + waktu) — ini berjalan bahkan jika Staff Prodi tidak sedang online
- Pengiriman via queue (Laravel Queue + job) agar tidak memblokir response

---

### 6.6 Dashboard

**F-DASH-01: Dashboard Staff Prodi**
- Ringkasan: jumlah booking aktif, jadwal hari ini, slot yang akan expired/berakhir
- Quick booking shortcut
- Kalender mini menampilkan booking milik prodinya
- Status war: apakah war sedang aktif, berapa hari tersisa sampai periode ditutup

**F-DASH-02: Dashboard Staff Dekanat**
- Statistik global: total booking per jurusan, ruangan paling banyak digunakan, tingkat utilisasi per gedung
- Konflik atau anomali (booking yang di-override, pembatalan massal)
- Manajemen periode war (buka/tutup)
- Quick access ke manajemen user dan master data

---

### 6.7 Laporan & Ekspor

**F-REPORT-01: Laporan Penggunaan Ruangan**
- Filter: per periode, per jurusan, per prodi, per gedung, per ruangan
- Format tampilan: tabel + chart (bar/pie)
- Ekspor: CSV dan PDF
- Hanya Dekanat

**F-REPORT-02: Log Aktivitas**
- Semua aksi kritis dicatat: login/logout, booking, pembatalan, perubahan data master, override Dekanat
- Atribut log: `user_id`, `role`, `action`, `target_entity`, `target_id`, `metadata` (JSON), `ip_address`, `created_at`
- Hanya bisa dilihat Dekanat, tidak bisa dihapus

---

## 7. Arsitektur Teknis

### 7.1 Stack

| Layer | Teknologi |
|-------|-----------|
| Backend | Laravel 11 (PHP 8.3+) |
| Frontend | React 18 + TypeScript |
| Database | PostgreSQL 16 |
| Cache / Queue | Redis |
| Email | SMTP via Laravel Mailer — konfigurasi provider ditentukan di fase implementasi berikutnya |
| Containerization | Docker + Docker Compose |

### 7.2 Backend (Laravel)

**Struktur:**
```
app/
├── Http/
│   ├── Controllers/Api/
│   │   ├── AuthController.php
│   │   ├── JurusanController.php
│   │   ├── ProdiController.php
│   │   ├── RuanganController.php
│   │   ├── BookingController.php
│   │   ├── PeriodeWarController.php
│   │   ├── UserController.php        ← termasuk reset password
│   │   └── LaporanController.php
│   ├── Middleware/
│   │   ├── RoleMiddleware.php        ← cek role: staff_prodi / staff_dekanat
│   │   └── EnsureWarIsActive.php
│   └── Requests/                     ← Form Request untuk validasi input
├── Models/
│   ├── User.php
│   ├── Jurusan.php
│   ├── Prodi.php
│   ├── Gedung.php
│   ├── Ruangan.php
│   ├── RoomSlot.php                  ← representasi setiap slot waktu per ruangan
│   ├── Booking.php
│   ├── PeriodeWar.php
│   └── ActivityLog.php
├── Services/
│   ├── BookingService.php            ← logika war + atomic lock
│   ├── SlotGeneratorService.php     ← generate slot saat periode dibuka
│   └── PasswordResetService.php     ← generate token, kirim email, invalidate token
├── Jobs/
│   ├── SendBookingConfirmationEmail.php
│   ├── SendPasswordResetEmail.php    ← dikirim ke email Staff Prodi, bukan ke Dekanat
│   └── OpenLockedSlotsJob.php        ← tidak dipakai di v1; lock permanen selama periode
└── Policies/
    ├── BookingPolicy.php
    └── RuanganPolicy.php
```

**Database Schema (tabel utama):**

```sql
-- Users
users: id, name, email, password, role (enum: staff_prodi, staff_dekanat),
       prodi_id (nullable, FK — null untuk dekanat), is_active, created_at, updated_at
-- email wajib ada dan valid; ini satu-satunya channel reset password

-- Password Reset Tokens
password_reset_tokens: email, token (hashed), created_at
-- token one-time, expire 1 jam, dihapus setelah dipakai atau expired
-- Laravel built-in table, tidak perlu custom

-- Master data
jurusan: id, nama, kode, gedung_utama, created_at, updated_at
prodi: id, nama, kode, jurusan_id (FK jurusan), created_at, updated_at
gedung: id, nama, kode, jurusan_id (FK jurusan — pemilik gedung), created_at, updated_at
ruangan: id, nama, kode, gedung_id (FK), lantai, kapasitas, fasilitas (jsonb),
         kondisi (enum), is_active, catatan, created_at, updated_at

-- Periode War
periode_war: id, nama, semester, tahun_akademik,
             tanggal_mulai_war (timestamptz), tanggal_akhir_war (timestamptz),
             persentase_lock (integer, default 50),
             tanggal_berlaku_mulai (date), tanggal_berlaku_akhir (date),
             status (enum: draft, aktif, tutup, arsip),
             created_by (FK users), created_at, updated_at
-- tanggal_lock_berakhir dihapus: lock berlaku permanen selama periode aktif

-- Slot Ruangan (di-generate per periode)
room_slots: id, ruangan_id (FK), periode_war_id (FK),
            tanggal (date), jam_mulai (time), jam_selesai (time),
            reserved_for_jurusan_id (nullable FK jurusan — null = open),
            status (enum: tersedia, terbooking, ditutup),
            created_at, updated_at
-- Index: (ruangan_id, tanggal, jam_mulai) UNIQUE

-- Booking
bookings: id, room_slot_id (FK), prodi_id (FK), user_id (FK — siapa yang booking),
          nama_kegiatan, keterangan,
          status (enum: confirmed, cancelled_by_prodi, cancelled_by_dekanat),
          cancelled_by (nullable FK users), alasan_pembatalan (nullable text),
          created_at, updated_at

-- Activity Log
activity_logs: id, user_id (FK), role, action, entity_type, entity_id,
               metadata (jsonb), ip_address, user_agent, created_at
```

**Atomic booking (BookingService):**
```php
// Pseudocode
DB::transaction(function() use ($slotId, $prodiId, $userId, $data) {
    $slot = RoomSlot::lockForUpdate()->findOrFail($slotId);
    
    if ($slot->status !== 'tersedia') {
        throw new SlotNotAvailableException('SLOT_TAKEN');
    }
    
    if ($slot->reserved_for_jurusan_id !== null) {
        $prodi = Prodi::find($prodiId);
        if ($prodi->jurusan_id !== $slot->reserved_for_jurusan_id) {
            throw new SlotReservedException('SLOT_RESERVED_FOR_OTHER_JURUSAN');
        }
    }
    
    $slot->update(['status' => 'terbooking']);
    
    return Booking::create([
        'room_slot_id' => $slotId,
        'prodi_id' => $prodiId,
        'user_id' => $userId,
        'nama_kegiatan' => $data['nama_kegiatan'],
        'status' => 'confirmed',
    ]);
});
```

---

### 7.3 API Design

Base URL: `/api/v1/`

| Method | Endpoint | Role | Deskripsi |
|--------|----------|------|-----------|
| POST | `/auth/login` | Public | Login |
| POST | `/auth/logout` | Auth | Logout |
| POST | `/auth/refresh` | Auth | Refresh token |
| GET | `/ruangan` | Auth | List ruangan + filter |
| GET | `/ruangan/{id}/slots` | Auth | Slot waktu ruangan tertentu |
| GET | `/kalender` | Auth | Kalender ketersediaan (query params: tanggal, gedung_id) |
| POST | `/booking` | Staff Prodi | Submit war booking |
| GET | `/booking` | Auth | List booking (prodi: miliknya; dekanat: semua) |
| DELETE | `/booking/{id}` | Auth | Batalkan booking |
| GET | `/jurusan` | Auth | List jurusan |
| POST | `/jurusan` | Dekanat | Buat jurusan |
| PUT | `/jurusan/{id}` | Dekanat | Edit jurusan |
| GET | `/prodi` | Auth | List prodi |
| POST | `/prodi` | Dekanat | Buat prodi |
| GET | `/periode-war` | Auth | List periode |
| POST | `/periode-war` | Dekanat | Buat periode |
| PUT | `/periode-war/{id}` | Dekanat | Edit/aktivasi periode |
| GET | `/users` | Dekanat | List user |
| POST | `/users` | Dekanat | Buat user Staff Prodi |
| POST | `/users/{id}/reset-password` | Dekanat | Trigger reset password → kirim ke email akun target |
| POST | `/auth/reset-password` | Public | Submit password baru via token dari email |
| GET | `/laporan/penggunaan` | Dekanat | Laporan penggunaan ruangan |
| GET | `/laporan/log-aktivitas` | Dekanat | Log aktivitas |

**Response format standar:**
```json
{
  "success": true,
  "data": { ... },
  "message": "Booking berhasil dikonfirmasi",
  "meta": { "current_page": 1, "total": 50 }
}
```

**Error format:**
```json
{
  "success": false,
  "error": {
    "code": "SLOT_TAKEN",
    "message": "Slot ini baru saja diambil oleh prodi lain. Silakan pilih slot lain.",
    "details": null
  }
}
```

---

### 7.4 Frontend (React + TypeScript)

**Struktur:**
```
src/
├── api/            ← axios instances, interceptor, semua API call
├── components/
│   ├── ui/         ← komponen generik (Button, Modal, Badge, dll.)
│   ├── calendar/   ← grid kalender + slot
│   ├── booking/    ← form war booking, card booking
│   └── layout/     ← Sidebar, Navbar, AppShell
├── pages/
│   ├── auth/       ← Login
│   ├── dashboard/  ← StaffProdiDashboard, DekanatDashboard
│   ├── kalender/   ← halaman kalender ruangan
│   ├── booking/    ← daftar booking, detail
│   └── admin/      ← halaman manajemen master (hanya Dekanat)
├── stores/         ← Zustand: auth state, booking state
├── hooks/          ← custom hooks (useBooking, useKalender, dll.)
├── types/          ← TypeScript interfaces
└── utils/          ← helpers, formatters
```

**State management:** Zustand (ringan, tidak butuh boilerplate Redux).  
**Data fetching:** TanStack Query (React Query) untuk server state, caching, dan refetch otomatis.  
**Form:** React Hook Form + Zod untuk validasi skema.

---

## 8. Keamanan

### 8.1 Autentikasi & Otorisasi
- JWT: access token berumur pendek (15 menit), refresh token di HttpOnly cookie (tidak accessible via JavaScript).
- Setiap endpoint backend dilindungi middleware `auth:sanctum` dan `role:*`.
- Laravel Policies digunakan untuk otorisasi di level resource (apakah prodi X boleh booking slot Y).
- Role disimpan di tabel `users`, tidak di JWT payload yang bisa dimanipulasi (JWT hanya membawa `user_id`; role di-resolve dari DB saat request masuk).

### 8.2 Input Validation
- Semua input divalidasi di Laravel Form Request sebelum masuk ke controller.
- Hindari mass assignment: gunakan `$fillable` atau `$guarded` di setiap Model.
- Query ke database menggunakan Eloquent ORM / Query Builder dengan parameter binding — tidak ada raw string interpolation.

### 8.3 Rate Limiting
- Login: 5 request per menit per IP.
- Endpoint booking (war): 10 request per menit per user (mencegah spam war).
- General API: 60 request per menit per user.
- Implementasi via Laravel `throttle` middleware + Redis.

### 8.4 Proteksi Lain
- CSRF: tidak relevan untuk pure API + SPA, namun refresh token endpoint menggunakan SameSite=Strict cookie.
- CORS: hanya izinkan origin frontend yang spesifik.
- Semua password di-hash menggunakan Bcrypt (Laravel default).
- **Reset password selalu ke email pemilik akun** — Dekanat tidak pernah menerima atau melihat token/password baru. Ini adalah constraint sistem, bukan kebijakan opsional. Endpoint `POST /users/{id}/reset-password` hanya mengirim email ke `users.email` akun target; tidak ada response yang mengandung token.
- **Tidak ada fitur impersonate** — tidak ada endpoint, tidak ada UI, tidak ada kode untuk login sebagai user lain. Ini tidak dibuat sama sekali agar tidak ada celah bahkan dari sisi teknis.
- Reset password token: one-time-use, expire 1 jam, disimpan sebagai hash di tabel `password_reset_tokens` (bawaan Laravel). Token plaintext hanya ada di email, tidak pernah di DB.
- **Setiap aksi reset dicatat di `activity_logs`** dengan field: `performed_by_user_id`, `target_user_id`, `action = password_reset_triggered`, `ip_address`, `created_at`. Log ini tidak memiliki endpoint DELETE dan tidak ada soft delete — permanen.
- Kolom sensitif (password, token) tidak pernah masuk response API atau log.

### 8.5 Database
- Gunakan PostgreSQL row-level locking (`SELECT FOR UPDATE`) untuk operasi booking — ini yang menjamin tidak ada double booking.
- Index pada kolom yang sering diquery: `room_slots(ruangan_id, tanggal, jam_mulai)`, `bookings(prodi_id)`, `bookings(room_slot_id)`.

---

## 9. Library & Dependencies

### Backend (Laravel)
| Library | Versi | Keperluan | Alasan Pemilihan |
|---------|-------|-----------|------------------|
| `laravel/framework` | ^11.0 | Core | LTS, security update aktif |
| `laravel/sanctum` | ^4.0 | Auth API token | First-party Laravel, ringan untuk SPA auth |
| `spatie/laravel-permission` | ^6.0 | Role management | Mature, well-maintained, 11K+ stars |
| `spatie/laravel-query-builder` | ^5.0 | Filter/sort API | Mengurangi boilerplate controller |
| `barryvdh/laravel-dompdf` | ^3.0 | Ekspor PDF | Aktif dikelola, PHP-native |
| `league/csv` | ^9.0 | Ekspor CSV | Standar de-facto CSV di PHP |
| `predis/predis` | ^2.0 | Redis client | Stabil, tidak butuh ekstensi PHP |

> **Tidak digunakan:** Laravel Passport (terlalu kompleks untuk use case ini; Sanctum cukup), JWT pihak ketiga seperti `tymon/jwt-auth` (Sanctum sudah handle SPA token dengan aman).

### Frontend (React)
| Library | Versi | Keperluan | Alasan Pemilihan |
|---------|-------|-----------|------------------|
| `react` | ^18.3 | Core | — |
| `typescript` | ^5.0 | Tipe statis | Mencegah bug runtime |
| `@tanstack/react-query` | ^5.0 | Server state | Cache, loading state, refetch otomatis |
| `axios` | ^1.6 | HTTP client | Interceptor mudah untuk token refresh |
| `zustand` | ^4.0 | Client state | Ringan, tidak ada boilerplate |
| `react-hook-form` | ^7.0 | Form handling | Performa tinggi, uncontrolled |
| `zod` | ^3.0 | Schema validasi | Typesafe, bisa dipakai di FE dan shared |
| `react-router-dom` | ^6.0 | Routing | Standar |
| `date-fns` | ^3.0 | Manipulasi tanggal | Tree-shakeable, immutable, tidak ada moment.js bloat |

> **Tidak digunakan:** Redux (overkill), Moment.js (deprecated), React Context untuk server state (anti-pattern).

---

## 10. Non-Functional Requirements

| Aspek | Target |
|-------|--------|
| Response time API | < 300ms untuk 95% request (eksklusi ekspor PDF) |
| Concurrent war booking | Harus handle minimal 20 user submit booking bersamaan tanpa double booking |
| Uptime | 99% selama periode war aktif |
| Browser support | Chrome 90+, Firefox 90+, Safari 15+, Edge 90+ |
| Aksesibilitas | WCAG 2.1 Level AA untuk elemen interaktif kritis (form, tombol booking) |

---

## 11. Alur Kerja Utama (User Journey)

### Setup Awal (Dekanat)
1. Login sebagai Staff Dekanat.
2. Verifikasi / edit master data: jurusan, prodi, gedung, ruangan (data di-seed dari Excel).
3. Buat akun Staff Prodi untuk masing-masing prodi: isi nama, **email wajib diisi**, assign ke prodi. Sistem kirim password sementara ke email Staff Prodi — Dekanat tidak melihat passwordnya.
4. Buat Periode War baru, set tanggal mulai war, tanggal akhir war, persentase lock (default 50%).
5. Aktifkan periode war → `SlotGeneratorService` generate semua `room_slots` untuk seluruh rentang tanggal periode, 50% di-mark reserved per jurusan, 50% open. Tidak ada job scheduler untuk membuka lock — konfigurasi ini tetap sampai periode ditutup.

### War Booking (Staff Prodi)
1. Login sebagai Staff Prodi.
2. Buka halaman Kalender.
3. Filter gedung/jurusan yang diinginkan.
4. Lihat slot berwarna hijau (tersedia) atau kuning (reserved jurusan lain → tidak bisa diambil).
5. Klik slot yang diinginkan → form booking muncul (isi nama kegiatan, opsional keterangan).
6. Submit → sistem cek atomic → response real-time: berhasil atau slot sudah diambil.
7. Jika gagal, kembali ke kalender dan cari slot lain.

### Setelah Fase Lock Berakhir
Tidak ada fase lock yang berakhir di v1. Slot reserved tetap reserved sampai periode war ditutup oleh Dekanat. Jika ada kebutuhan membuka slot reserved sebelum periode berakhir, Dekanat bisa edit data slot secara manual via fitur override.

---

## 12. Asumsi & Keputusan Desain

| # | Asumsi / Keputusan |
|---|--------------------|
| 1 | Satu slot waktu = satu booking. Booking multi-slot (berurutan) dianggap satu entri booking dengan jam mulai dan jam selesai yang mencakup semua slot. |
| 2 | "50% lock" dihitung per-slot individu, distribusi merata antar hari. Lock berlaku permanen selama periode aktif — tidak ada mekanisme buka lock otomatis. |
| 3 | Tidak ada mekanisme antrian/waitlist. Jika slot penuh, prodi harus cari slot lain. |
| 4 | Satu prodi hanya punya satu akun aktif di v1. |
| 5 | TG.A.3.2 dan TG.A.3.3 tetap milik Jurusan Teknik Geofisika. Catatan "Khusus Teknik Lingkungan" di Excel tidak menciptakan lock khusus — cukup dicatat di field `catatan` ruangan. |
| 6 | Slot di luar jam operasional tidak di-generate untuk efisiensi storage. |
| 7 | Pembatalan booking membebaskan slot; tidak ada denda atau penalti di v1. |
| 8 | PPI (Program Profesi Insinyur) tidak ikut war di v1. Kebutuhan ruangnya di-handle langsung oleh Dekanat via override booking. |
| 9 | Email provider (SMTP) ditentukan di fase implementasi, bukan bagian dari spesifikasi MVP ini. |

---

## 13. Open Questions

Semua pertanyaan dari versi sebelumnya sudah terjawab. Tidak ada open question yang tersisa untuk memulai implementasi MVP.

---

*Implementasi frontend (komponen UI, routing, styling) akan dibahas dalam dokumen terpisah.*
