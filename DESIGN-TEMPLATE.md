# `DESIGN.md` — Template Standar Desain UI/UX & Frontend

> **Cara Pakai:** Salin file ini ke root proyek aplikasi baru Anda (ubah nama menjadi `DESIGN.md`), isi bagian **Konfigurasi Proyek** di bawah, lalu jadikan acuan tunggal untuk seluruh pembuatan halaman, komponen, CSS, dan verifikasi visual.

---

## 0. Konfigurasi Proyek Baru *(Isi Sebelum Mulai)*

- **Nama Aplikasi:** `[ISI_NAMA_APLIKASI]`
- **Jenis Aplikasi:** `[SaaS Operasional / Portal Akademik / Landing Showcase / Dashboard Admin]`
- **Preset Gaya Visual:** `[Pilih salah satu: A. Solid Clean Dual-Theme | B. Neo-Glass Light Minimal | C. Sovereign Quiet Luxury Dark]`
- **Mode Tema:** `[Dual-Theme (Light + Dark) | Light Mode Lock | Dark Mode Lock]`
- **Warna Aksen Utama:** `[Contoh: #1A2D54 atau warna brand baru]`
- **Warna Aksen Sekunder / Highlight:** `[Contoh: #D4AF37 / #FFEEB5]`
- **Pairing Tipografi:** `[Contoh: Plus Jakarta Sans + JetBrains Mono | Cinzel + Archivo + JetBrains Mono]`

---

## 1. Tiga Preset Gaya Visual Terbukti

Pilih **satu** preset utama sesuai karakter aplikasi agar tampilan konsisten dari awal sampai akhir:

| Preset | Cocok Untuk | Ciri Visual Utama |
| :--- | :--- | :--- |
| **A. Solid Clean Dual-Theme** | Aplikasi operasional harian, POS, ERP ringan, dashboard CRUD | Latar & kartu **warna solid polos** (tanpa gradien norak), aksen warna tegas yang terbaca tajam di Light & Dark Mode, sudut lembut (`20px–22px`), spasi lega. |
| **B. Neo-Glass Light Minimal** | Portal akademik, sistem ujian/klinik, portal publik resmi | Dominan Light Mode bersih (`#f7fbff`), tipografi rapi ala Cupertino (`14px` base desktop), sentuhan *frosted glass* halus + *focus ring* emas/aksen terukur. |
| **C. Sovereign Quiet Luxury Dark** | Landing page premium, portofolio, showcase produk | Latar *obsidian matte satin* (`#07080C → #11141E`), tipografi editorial serif (`Cinzel`) gradasi ivory-emas, garis rambut emas (`1px`), animasi WebGL super tenang & ringan 60fps. |

---

## 2. Prinsip Estetika Wajib *(Non-Negotiable)*

1. **Anti Gradien Berlebihan:** Dilarang menggunakan latar atau tombol gradien warna-warni yang ramai pada aplikasi kerja harian. Utamakan permukaan solid bersih dengan kontras teks tinggi (`>= 4.5:1`), pembeda lewat border halus, warna aksen, dan hierarki teks.
2. **Soft Rounded (Tidak Kaku):**
   - Kartu utama / panel modal: `border-radius: 20px–22px`
   - Input, tombol, dropdown, & sub-kartu: `border-radius: 12px–16px`
   - Badge / pill navigasi: `border-radius: 999px`
3. **Generous Whitespace (Anti Dempet):**
   - Beri jarak bernapas yang jelas antara sidebar, topbar, dan konten utama (`padding: 24px–32px` di desktop, `gap: 20px–24px` antar kartu).
   - Hindari memasukkan terlalu banyak teks panjang dalam satu kartu kecil.
4. **Proporsi Tipografi Terukur:**
   - Skala font dasar desktop ideal di **`14px`–`15px`** agar kartu, tabel, dan tombol tidak terasa kebesaran.
   - Judul proporsional, label ringkas (tidak meluber atau terpotong aneh).
5. **Tanpa Emoji Unicode Mentah:** Seluruh ikon antarmuka wajib memakai ikon vektor SVG yang seragam (misal `Lucide Icons` atau SVG kustom 1.75px–2px stroke).
6. **Bahasa Manusiawi (Tanpa Jargon Teknis):** Halaman publik & antarmuka pengguna akhir dilarang memajang istilah stack teknis mentah (seperti nama database/framework/protocol). Gunakan bahasa manfaat dan aksi yang langsung dipahami pengguna.
7. **Identitas Unik:** Setiap aplikasi wajib memiliki **logo & favicon sendiri** (bukan default framework), serta menampilkan gambar/pratinjau nyata pada kartu produk/katalog.

---

## 3. Design Tokens Kanonik (CSS Custom Properties)

Gunakan satu sumber token warna & jarak di root CSS (`tokens.css` / `brand-tokens.css`) agar pergantian tema selalu konsisten:

```css
:root {
  /* Light Mode (Default — Preset A & B) */
  --bg: #f6f8fb;
  --surface: #ffffff;
  --surface-subtle: #f0f4f9;
  --border: rgba(15, 23, 42, 0.10);
  --border-strong: rgba(15, 23, 42, 0.18);

  --text-primary: #0f172a;
  --text-secondary: #475569;
  --text-muted: #64748b;

  /* Ganti sesuai warna brand proyek */
  --accent: #1a2d54;
  --accent-hover: #132240;
  --accent-soft: rgba(26, 45, 84, 0.10);
  --highlight-gold: #d4af37;
  --highlight-focus: rgba(212, 175, 55, 0.24);

  /* Status semantik */
  --success: #0f766e;
  --warning: #b45309;
  --danger: #be123c;

  /* Bentuk & Spasi */
  --radius-card: 20px;
  --radius-control: 14px;
  --radius-pill: 999px;
  --shadow-card: 0 10px 30px -12px rgba(15, 23, 42, 0.08);
  --font-sans: 'Plus Jakarta Sans', 'Archivo', -apple-system, BlinkMacSystemFont, sans-serif;
  --font-display: 'Cinzel', Georgia, serif;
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
  --shadow-card: 0 20px 50px -20px rgba(0, 0, 0, 0.65);
}
```

---

## 4. Stabilitas Layout, Grid, & Responsivitas

Aturan berikut mencegah layout pecah, bergeser, atau sempit saat pengguna melakukan *zoom in/out* atau berpindah perangkat:

1. **Container Lebar & Anti-Overflow:**
   - Gunakan `max-width: 1280px` (landing) hingga `1400px` (dashboard/admin).
   - Wajib terapkan `min-width: 0` pada seluruh child grid/flex (`grid > * { min-width: 0; }`) agar tabel panjang atau teks monospace tidak mendobrak lebar layar.
2. **Anti Geser Scrollbar:** Terapkan `scrollbar-gutter: stable;` pada container scroll utama sehingga halaman tidak bergeser ke kiri/kanan saat daftar memanjang.
3. **Grid Statistik Deterministik (Anti Formasi `3 + 1`):**
   - Hindari `repeat(auto-fit, ...)` yang memisahkan 4 kartu statistik menjadi 3 di atas + 1 sendirian di bawah.
   - Gunakan breakpoint eksplisit: `1 kolom` (`< 480px`) → `2 kolom` (`480px–767px`) → `4 kolom` (`>= 768px`).
4. **Panel Login Selalu di Tengah Layar:**
   - Halaman login wajib menggunakan `min-height: 100dvh; display: grid; place-items: center; padding: 24px;` agar kartu login berada tepat di tengah vertikal & horizontal (tidak mepet ke atas).
   - **Dilarang** memasang tombol shortcut *"Login Cepat Akun Test"* di halaman login produksi.
5. **Navigasi Multi-Perangkat:**
   - Desktop: Topbar bersih atau Sidebar kiri tetap yang lega.
   - Mobile (`<= 768px`): Bottom Navigation Bar (maksimal 4–5 menu inti) atau Drawer rapi agar mudah dijangkau ibu jari.

---

## 5. Pola Komponen & Interaksi UX

1. **Edit Daftar Panjang → Gunakan *Slide-Over Side Drawer*:**
   - Untuk form CRUD kompleks pada tabel/daftar panjang, hindari *auto-scroll-to-top* (menghilangkan posisi baca user) dan hindari modal tengah yang sempit.
   - Gunakan panel geser kanan (`.drawer-panel`, lebar `min(540px, 100vw)`) yang otomatis berubah menjadi **Bottom Sheet** di mobile (`<= 640px`).
   - Beri highlight border pada baris/item yang sedang diedit, sediakan tombol **Sebelumnya / Berikutnya** bila relevan, dan dukung penutupan cepat dengan tombol `Esc` atau klik backdrop.
2. **Focus State yang Jelas & Elegan:**
   - Input, `<select>`, dan tombol wajib memiliki `:focus-visible` yang tegas namun lembut (`box-shadow: 0 0 0 3px var(--highlight-focus)`).
3. **Feedback Aksi & State Kosong:**
   - Setiap aksi simpan/hapus wajib menampilkan status yang jelas (*loading state* di tombol + toast/notifikasi singkat).
   - State kosong (*empty state*) harus informatif dan menyediakan 1 tombol aksi utama (*CTA*).

---

## 6. Standar Performa Frontend & Animasi

1. **Non-Blocking Fonts & CSS:**
   - Muat Google Fonts dengan `preconnect` dan `display=swap` (atau teknik `media="print" onload="this.media='all'"` + `<noscript>`).
   - Pisahkan CSS halaman publik/landing dengan CSS dashboard internal (*code/CSS splitting*) agar *first paint* instan.
2. **Cache-Busting Aset:**
   - Wajib gunakan *content hash* (Vite/bundler) atau query versi otomatis berbasis `filemtime()` (untuk PHP/statis) agar perubahan CSS/JS langsung tampil tanpa cache nyangkut.
3. **Jika Memakai Background WebGL / Canvas 3D:**
   - Batasi `renderer.setPixelRatio(1)` untuk shader atmosferik penuh (hemat ~75% beban GPU di layar Retina).
   - Gunakan `antialias: false, depth: false, stencil: false` pada shader latar 2D/atmosferik.
   - **DILARANG memakai `backdrop-blur-xl` / `backdrop-blur-2xl` pada kartu besar** di atas canvas WebGL aktif karena memicu *lag* saat *scroll*; gunakan permukaan semi-opasitas tinggi (`opacity: 0.90–0.94`).
   - Wajib menghormati `@media (prefers-reduced-motion: reduce)`.

---

## 7. Quality Gate & Verifikasi Visual Sebelum Rilis

Sebelum sebuah halaman atau fitur dinyatakan selesai, wajib lolos seluruh pemeriksaan berikut:

- [ ] **Pre-Render untuk Rombak Besar:** Perubahan gaya visual utama sudah ditinjau melalui screenshot pre-render lokal sebelum deploy ke produksi.
- [ ] **Nol Error Runtime:** `0` JS `pageerror`, `0` aset gagal (`HTTP 4xx/5xx`), dan `0` gambar rusak (`naturalWidth === 0`).
- [ ] **Uji Dual-Theme (Jika Aktif):** Seluruh teks, input, tabel, modal, dan badge terbaca kontras di **Light Mode** maupun **Dark Mode**.
- [ ] **Uji Responsif & Zoom:** Lolos pengecekan visual pada Desktop (`1280×800`), Mobile (`390×844`), serta stabil pada zoom browser `90%`–`125%`.
- [ ] **Bebas Elemen Sementara:** Tidak ada tombol debug/switcher uji, akun dummy hardcoded, atau lorem ipsum yang tertinggal di produksi.
