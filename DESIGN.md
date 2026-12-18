# `DESIGN.md` — Standar Desain UI/UX & Frontend — Jadwalin FT

> Acuan tunggal untuk seluruh pembuatan halaman, komponen, CSS, dan verifikasi visual aplikasi **Jadwalin FT**.

---

## 0. Konfigurasi Proyek

- **Nama Aplikasi:** Jadwalin FT — Sistem Penjadwalan WAR Ruangan Fakultas Teknik Universitas Lampung
- **Jenis Aplikasi:** Portal Akademik & Dashboard Operasional Penjadwalan Ruangan
- **Preset Gaya Visual:** **A. Solid Clean Dual-Theme** (permukaan solid bersih tanpa gradien ramai, kontras tinggi di Light & Dark Mode)
- **Mode Tema:** Dual-Theme (Light Default + Dark Mode via `[data-theme='dark']`)
- **Warna Aksen Utama:** `#1A2D54` (Light) / `#E7C983` (Dark)
- **Warna Aksen Sekunder / Highlight:** `#D4AF37` / `#FFEEB5`
- **Pairing Tipografi:** `Plus Jakarta Sans` (UI & Heading) + `JetBrains Mono` (Jam Slot, Kode Ruangan, Kuota `3/7`)

---

## 1. Prinsip Estetika Wajib *(Non-Negotiable)*

1. **Anti Gradien Berlebihan:** Dilarang menggunakan latar atau tombol gradien warna-warni yang ramai pada aplikasi kerja harian. Utamakan permukaan solid bersih dengan kontras teks tinggi (`>= 4.5:1`), pembeda lewat border halus, warna aksen, dan hierarki teks.
2. **Soft Rounded (Tidak Kaku):**
   - Kartu utama / panel modal: `border-radius: 20px–22px`
   - Input, tombol, dropdown, & sub-kartu: `border-radius: 12px–16px`
   - Badge / pill navigasi: `border-radius: 999px`
3. **Generous Whitespace (Anti Dempet):**
   - Jarak bernapas yang jelas antara sidebar, topbar, dan konten utama (`padding: 24px–32px` di desktop, `gap: 20px–24px` antar kartu).
4. **Proporsi Tipografi Terukur:**
   - Skala font dasar desktop `14px–15px` agar kartu, tabel, dan tombol proporsional.
5. **Tanpa Emoji Unicode Mentah:** Seluruh ikon memakai `lucide-react` (stroke `1.75px`).
6. **Bahasa Manusiawi (Tanpa Jargon Teknis):** Tidak memajang istilah database/framework/error stack mentah ke pengguna akhir.
7. **Identitas Unik:** Logo SVG & favicon khusus **Jadwalin FT** (bukan default Vite/React).
8. **Status Slot Minimalis (Anti Ramai):**
   - Di kalender, sel jam hanya menampilkan **`Kosong`**, **`Terisi`**, atau **`Tutup`**.
   - Informasi kuota 50% prodi luar cukup tampil sebagai 1 pill ringkas di header ruangan (`Kuota Luar: 3/7`, `Kuota Luar Penuh`, atau `Terbuka Penuh`).

---

## 2. Design Tokens Kanonik (`frontend/src/styles/tokens.css`)

```css
:root {
  --bg: #f6f8fb;
  --surface: #ffffff;
  --surface-subtle: #f0f4f9;
  --border: rgba(15, 23, 42, 0.10);
  --border-strong: rgba(15, 23, 42, 0.18);

  --text-primary: #0f172a;
  --text-secondary: #475569;
  --text-muted: #64748b;

  --accent: #1a2d54;
  --accent-hover: #132240;
  --accent-soft: rgba(26, 45, 84, 0.10);
  --accent-contrast: #ffffff;
  --highlight-gold: #d4af37;
  --highlight-focus: rgba(212, 175, 55, 0.28);

  --success: #0f766e;
  --success-soft: rgba(15, 118, 110, 0.10);
  --warning: #b45309;
  --warning-soft: rgba(180, 83, 9, 0.12);
  --danger: #be123c;
  --danger-soft: rgba(190, 18, 60, 0.10);

  --radius-card: 20px;
  --radius-control: 14px;
  --radius-pill: 999px;
  --shadow-card: 0 10px 30px -12px rgba(15, 23, 42, 0.08);
  --font-sans: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif;
  --font-mono: 'JetBrains Mono', ui-monospace, monospace;
}

[data-theme='dark'] {
  --bg: #07090f;
  --surface: #0f131d;
  --surface-subtle: #151b29;
  --border: rgba(255, 255, 255, 0.10);
  --border-strong: rgba(255, 255, 255, 0.18);

  --text-primary: #f4f4f6;
  --text-secondary: #cbd5e1;
  --text-muted: #94a3b8;

  --accent: #e7c983;
  --accent-hover: #f2da9e;
  --accent-soft: rgba(231, 201, 131, 0.14);
  --accent-contrast: #0f131d;

  --success: #2dd4bf;
  --success-soft: rgba(45, 212, 191, 0.14);
  --warning: #fbbf24;
  --warning-soft: rgba(251, 191, 36, 0.14);
  --danger: #fb7185;
  --danger-soft: rgba(251, 113, 133, 0.14);

  --shadow-card: 0 20px 50px -20px rgba(0, 0, 0, 0.65);
}
```

---

## 3. Stabilitas Layout, Grid, & Interaksi

1. **Container & Anti-Overflow:** `max-width: 1280px` (publik) / `1400px` (dashboard), `grid > * { min-width: 0; }`, `scrollbar-gutter: stable`.
2. **Grid Statistik Deterministik:** `1 kolom (< 480px)` → `2 kolom (480px–767px)` → `4 kolom (>= 768px)`.
3. **Panel Login Terpusat:** `min-height: 100dvh; display: grid; place-items: center; padding: 24px;`. Dilarang memasang tombol shortcut *"Login Cepat Akun Test"*.
4. **Slide-Over Side Drawer untuk CRUD & Booking:** Lebar `min(540px, 100vw)`, berubah menjadi Bottom Sheet di mobile (`<= 640px`), dukung tutup dengan `Esc` dan klik backdrop.
5. **Navigasi Multi-Perangkat:** Desktop Sidebar kiri tetap + Topbar; Mobile (`<= 768px`) Bottom Navigation Bar maksimal 4–5 menu inti.
6. **Focus & Feedback:** `:focus-visible` dengan `box-shadow: 0 0 0 3px var(--highlight-focus)`; loading state di tombol aksi + toast singkat + empty state dengan CTA.

---

## 4. Quality Gate Sebelum Rilis

- [ ] `0` JS `pageerror`, `0` failed network assets (`HTTP 4xx/5xx`), `0` broken images.
- [ ] Seluruh teks, input, tabel, drawer, dan badge terbaca kontras di **Light Mode** & **Dark Mode**.
- [ ] Responsif di Desktop (`1280×800`), Mobile (`390×844`), dan stabil di zoom `90%–125%`.
- [ ] Bebas elemen debug, akun dummy hardcoded, atau lorem ipsum.
