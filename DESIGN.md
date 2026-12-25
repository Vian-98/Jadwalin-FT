# `DESIGN.md` — Standar Desain UI/UX & Frontend — Jadwalin FT

> Acuan tunggal untuk seluruh pembuatan halaman, komponen, CSS, dan verifikasi visual aplikasi **Jadwalin FT**.

---

## 0. Konfigurasi Proyek

- **Nama Aplikasi:** Jadwalin FT — Sistem Penjadwalan WAR Ruangan Fakultas Teknik Universitas Lampung
- **Jenis Aplikasi:** Portal Akademik & Dashboard Operasional Penjadwalan Ruangan
- **Preset Gaya Visual:** Solid di area kerja, **liquid glass** di atas latar biru untuk hero, login, dan navigasi (`frontend/src/styles/glass.css`)
- **Mode Tema:** Dual-Theme (Light Default + Dark Mode via `[data-theme='dark']`)
- **Warna Aksen Utama:** `#0D47A1` biru Teknik (Light) / `#E7C983` (Dark)
- **Warna Aksen Sekunder / Highlight:** `#D4AF37` / `#FFEEB5`
- **Pairing Tipografi:** `Plus Jakarta Sans` (UI & Heading) + `JetBrains Mono` (Jam Slot, Kode Ruangan)

---

## 1. Prinsip Estetika Wajib *(Non-Negotiable)*

1. **Anti Gradien Berlebihan:** Dilarang menggunakan latar atau tombol gradien warna-warni yang ramai pada aplikasi kerja harian. Utamakan permukaan solid bersih dengan kontras teks tinggi (`>= 4.5:1`), pembeda lewat border halus, warna aksen, dan hierarki teks.
2. **Soft Rounded (Tidak Kaku):**
   - Kartu utama / panel modal: `border-radius: 16px–18px`
   - Input, tombol, dropdown, & sub-kartu: `border-radius: 10px–12px`
   - Badge / pill navigasi: `border-radius: 999px`
3. **Generous Whitespace (Anti Dempet):**
   - Jarak bernapas yang jelas antara sidebar, topbar, dan konten utama (`padding: 24px–32px` di desktop, `gap: 20px–24px` antar kartu).
4. **Proporsi Tipografi Terukur:**
   - Skala font: `13` (keterangan) · `14` (label/tabel) · `15` (isi) · `17` (judul kartu) · `26` (judul halaman). Tidak ada teks di bawah `13px`.
5. **Tanpa Emoji Unicode Mentah:** Seluruh ikon memakai `lucide-react` (stroke `1.75px`).
6. **Bahasa Manusiawi (Tanpa Jargon Teknis):** Tidak memajang istilah database/framework/error stack mentah ke pengguna akhir.
7. **Identitas Unik:** Logo SVG & favicon khusus **Jadwalin FT** (bukan default Vite/React).
8. **Status Sesi Minimalis (Anti Ramai):**
   - Kalender menampilkan ruangan × 4 sesi; sel hanya berisi **`Kosong`**, nama kegiatan, atau **`Ditutup`**.
   - Lokasi, jumlah kursi, dan batas minimal tampil di bawah nama ruangan.

---

## 2. Design Tokens Kanonik (`frontend/src/styles/tokens.css`)

```css
:root {
  --bg: #f2f6fd;
  --surface: #ffffff;
  --surface-subtle: #f1f3f7;
  --border: rgba(15, 23, 42, 0.10);
  --border-strong: rgba(15, 23, 42, 0.18);

  --text-primary: #0f172a;
  --text-secondary: #475569;
  --text-muted: #64748b;

  --accent: #0d47a1;
  --accent-hover: #0a3880;
  --accent-soft: rgba(13, 71, 161, 0.10);
  --accent-contrast: #ffffff;
  --highlight-gold: #d4af37;
  --highlight-focus: rgba(212, 175, 55, 0.28);

  --success: #0f766e;
  --success-soft: rgba(15, 118, 110, 0.10);
  --warning: #b45309;
  --warning-soft: rgba(180, 83, 9, 0.12);
  --danger: #be123c;
  --danger-soft: rgba(190, 18, 60, 0.10);

  --radius-card: 16px;
  --radius-control: 10px;
  --radius-pill: 999px;
  --shadow-card: 0 1px 2px rgba(15, 23, 42, 0.05);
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

## Gerak

- Semua animasi ada di `frontend/src/styles/gerak.css`, pembantunya di `frontend/src/lib/gerak.ts`.
- Pindah halaman dan ganti tema memakai View Transition; browser yang tidak mendukung langsung berganti.
- Tombol pilihan (tab, hari, menu sidebar) dibungkus `Geser` supaya penandanya mengalir.
- Pembiasan tepi kaca hanya di Chromium; browser lain memakai blur biasa.
- `prefers-reduced-motion` mematikan semua gerak.
