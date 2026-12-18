import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock3,
  DoorOpen,
  Download,
  FileText,
  Filter,
  GraduationCap,
  LayoutGrid,
  LockKeyhole,
  MapPin,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { api } from '@/lib/api';
import type {
  PaginationMeta,
  PublicFilterOptions,
  PublicJadwalItem,
  PublicPeriode,
} from '@/lib/types';
import { Button, EmptyState, Input, Pagination, Select, Skeleton, ThemeToggle } from '@/components/ui';
import { formatDate, formatDateLong, formatNumber } from '@/lib/format';
import { useAuthStore } from '@/stores/auth';

interface AppliedFilters {
  hari_ke: string;
  gedung_id: string;
  jurusan_id: string;
  prodi_id: string;
  ruangan_id: string;
}

const emptyFilters: AppliedFilters = {
  hari_ke: '',
  gedung_id: '',
  jurusan_id: '',
  prodi_id: '',
  ruangan_id: '',
};

export default function PublicLandingPage() {
  const status = useAuthStore((state) => state.status);
  const [draft, setDraft] = useState<AppliedFilters>(emptyFilters);
  const [applied, setApplied] = useState<AppliedFilters>(emptyFilters);
  const [page, setPage] = useState(1);

  const periodeQuery = useQuery({
    queryKey: ['public', 'periode-aktif'],
    queryFn: async () => {
      const res = await api.get('/public/periode-aktif');
      return res.data.data as PublicPeriode | null;
    },
    staleTime: 30_000,
  });

  const optionsQuery = useQuery({
    queryKey: ['public', 'filter-options'],
    queryFn: async () => {
      const res = await api.get('/public/filter-options');
      return res.data.data as PublicFilterOptions;
    },
    staleTime: 60_000,
  });

  const params = useMemo(() => {
    const query: Record<string, string | number> = { page };
    Object.entries(applied).forEach(([key, value]) => {
      if (value) query[key] = value;
    });
    return query;
  }, [applied, page]);

  const jadwalQuery = useQuery({
    queryKey: ['public', 'jadwal', params],
    queryFn: async () => {
      const res = await api.get('/public/jadwal', { params });
      return {
        items: res.data.data as PublicJadwalItem[],
        meta: (res.data.meta ?? null) as PaginationMeta | null,
        message: res.data.message as string,
      };
    },
    placeholderData: (previous) => previous,
  });

  const periode = periodeQuery.data ?? null;
  const options = optionsQuery.data;
  const items = jadwalQuery.data?.items ?? [];
  const meta = jadwalQuery.data?.meta ?? null;

  const filteredRuangan = useMemo(() => {
    if (!options) return [];
    return options.ruangan.filter((room) => {
      if (draft.gedung_id && String(room.gedung_id) !== draft.gedung_id) return false;
      if (draft.jurusan_id && String(room.jurusan_id) !== draft.jurusan_id) return false;
      return true;
    });
  }, [options, draft.gedung_id, draft.jurusan_id]);

  const filteredProdi = useMemo(() => {
    if (!options) return [];
    return options.prodi.filter((prodi) => !draft.jurusan_id || String(prodi.jurusan_id) === draft.jurusan_id);
  }, [options, draft.jurusan_id]);

  const submitFilters = (event: FormEvent) => {
    event.preventDefault();
    setPage(1);
    setApplied(draft);
  };

  const resetFilters = () => {
    setDraft(emptyFilters);
    setApplied(emptyFilters);
    setPage(1);
  };

  const scrollToSchedule = () => {
    document.getElementById('jadwal')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const [exporting, setExporting] = useState<'csv' | 'pdf' | null>(null);
  const handlePublicExport = async (format: 'csv' | 'pdf') => {
    setExporting(format);
    try {
      const exportParams: Record<string, string> = { format };
      Object.entries(applied).forEach(([key, value]) => {
        if (value) exportParams[key] = value;
      });
      const res = await api.get('/public/jadwal/export', { params: exportParams, responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.download = `jadwal-publik-ft.${format}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="public-page">
      <header className="public-nav">
        <div className="public-container public-nav-inner">
          <Link to="/" className="public-brand">
            <img src="/logo.svg" alt="Logo Jadwalin FT" />
            <div>
              <div className="public-brand-title">Jadwalin FT</div>
              <div className="public-brand-sub">Fakultas Teknik Universitas Lampung</div>
            </div>
          </Link>
          <nav className="public-nav-links" aria-label="Navigasi halaman publik">
            <a href="#jadwal" className="public-nav-link hide-mobile">
              Jadwal Ruangan
            </a>
            <a href="#alur" className="public-nav-link hide-mobile">
              Alur Pemesanan
            </a>
            <ThemeToggle />
            {status === 'authenticated' ? (
              <Link to="/app" className="btn btn-primary btn-sm">
                Buka Dashboard <ArrowRight size={15} />
              </Link>
            ) : (
              <Link to="/login" className="btn btn-secondary btn-sm">
                Masuk
              </Link>
            )}
          </nav>
        </div>
      </header>

      <section className="public-hero">
        <div className="public-container public-hero-grid">
          <div>
            <div className="public-eyebrow">
              <span className="pulse-dot" />
              {periode
                ? `Periode aktif: ${periode.nama} • ${periode.semester} ${periode.tahun_akademik}`
                : 'Sistem Penjadwalan Ruangan Fakultas Teknik Unila'}
            </div>
            <h1>
              Jadwal ruangan <em>Fakultas Teknik</em> dalam satu pintu.
            </h1>
            <p className="public-hero-desc">
              Pantau ketersediaan dan jadwal penggunaan ruangan secara transparan, lalu ajukan pemesanan cepat melalui
              akun Program Studi Anda pada periode War yang sedang berlangsung.
            </p>
            <div className="public-hero-actions">
              <Button size="lg" icon={Search} onClick={scrollToSchedule}>
                Lihat Jadwal Ruangan
              </Button>
              <Link to={status === 'authenticated' ? '/app' : '/login'} className="btn btn-secondary btn-lg">
                <LockKeyhole size={16} />
                {status === 'authenticated' ? 'Buka Dashboard' : 'Masuk untuk Memesan'}
              </Link>
            </div>
          </div>

          <div className="public-hero-panel" aria-label="Ringkasan sistem Jadwalin FT">
            <div className="public-hero-panel-head">
              <div>
                <div className="public-hero-panel-title">Ringkasan Operasional</div>
                <div className="public-hero-panel-sub">
                  {periode ? `${periode.semester} ${periode.tahun_akademik}` : 'Fakultas Teknik Universitas Lampung'}
                </div>
              </div>
              <span className="public-hero-panel-pill">
                <ShieldCheck size={13} /> Validator 50%
              </span>
            </div>

            <div className="public-hero-metrics">
              <div className="public-hero-metric">
                <div className="public-hero-metric-val">{periode ? formatNumber(periode.jumlah_ruangan) : '56'}</div>
                <div className="public-hero-metric-lbl">Ruangan aktif 7 jurusan</div>
              </div>
              <div className="public-hero-metric">
                <div className="public-hero-metric-val mono">
                  {periode ? `${periode.slot_per_hari} slot` : '14 slot'}
                </div>
                <div className="public-hero-metric-lbl">50 menit/SKS • 07.30–19.10</div>
              </div>
              <div className="public-hero-metric">
                <div className="public-hero-metric-val">50%</div>
                <div className="public-hero-metric-lbl">Jatah aman jurusan pemilik</div>
              </div>
              <div className="public-hero-metric">
                <div className="public-hero-metric-val">Real-time</div>
                <div className="public-hero-metric-lbl">Anti bentrok saat War</div>
              </div>
            </div>

            <div className="public-hero-panel-note">
              <ShieldCheck size={16} style={{ flex: 'none', color: '#f3d999', marginTop: 2 }} />
              <span>
                Semua slot kosong tampil bersih tanpa penguncian jam kaku. Validator otomatis menjaga kuota 50% per
                ruangan untuk jurusan pemilik.
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="public-section" id="jadwal">
        <div className="public-container">
          <div className="public-section-head">
            <div>
              <h2 className="public-section-title">Jadwal Penggunaan Ruangan</h2>
              <p className="public-section-desc">
                {periode
                  ? `Menampilkan jadwal terkonfirmasi pada periode ${periode.nama} (${formatDateLong(periode.tanggal_berlaku_mulai)} – ${formatDateLong(periode.tanggal_berlaku_akhir)}).`
                  : 'Jadwal akan tampil setelah Staff Dekanat mengaktifkan periode War.'}
              </p>
            </div>
            {periode ? (
              <span className="badge badge-success badge-lg">
                <span className="badge-dot" />
                Periode {periode.semester} {periode.tahun_akademik}
              </span>
            ) : null}
          </div>

          <div className="public-schedule">
            <form onSubmit={submitFilters} aria-label="Filter jadwal">
              <div className="public-filter-grid">
                <Select
                  label="Hari Kuliah"
                  value={draft.hari_ke}
                  onChange={(event) => setDraft({ ...draft, hari_ke: event.target.value })}
                >
                  <option value="">Semua hari (Senin–Sabtu)</option>
                  <option value="1">Senin</option>
                  <option value="2">Selasa</option>
                  <option value="3">Rabu</option>
                  <option value="4">Kamis</option>
                  <option value="5">Jumat</option>
                  <option value="6">Sabtu</option>
                </Select>
                <Select
                  label="Gedung"
                  value={draft.gedung_id}
                  onChange={(event) => setDraft({ ...draft, gedung_id: event.target.value, ruangan_id: '' })}
                >
                  <option value="">Semua gedung</option>
                  {options?.gedung.map((gedung) => (
                    <option key={gedung.id} value={gedung.id}>
                      {gedung.nama}
                    </option>
                  ))}
                </Select>
                <Select
                  label="Jurusan"
                  value={draft.jurusan_id}
                  onChange={(event) =>
                    setDraft({ ...draft, jurusan_id: event.target.value, prodi_id: '', ruangan_id: '' })
                  }
                >
                  <option value="">Semua jurusan</option>
                  {options?.jurusan.map((jurusan) => (
                    <option key={jurusan.id} value={jurusan.id}>
                      {jurusan.nama}
                    </option>
                  ))}
                </Select>
                <Select
                  label="Program Studi"
                  value={draft.prodi_id}
                  onChange={(event) => setDraft({ ...draft, prodi_id: event.target.value })}
                >
                  <option value="">Semua prodi</option>
                  {filteredProdi.map((prodi) => (
                    <option key={prodi.id} value={prodi.id}>
                      {prodi.jenjang} {prodi.nama}
                    </option>
                  ))}
                </Select>
                <Select
                  label="Ruangan"
                  value={draft.ruangan_id}
                  onChange={(event) => setDraft({ ...draft, ruangan_id: event.target.value })}
                  fieldClassName="span-2"
                >
                  <option value="">Semua ruangan</option>
                  {filteredRuangan.map((room) => (
                    <option key={room.id} value={room.id}>
                      {room.nama} — {room.kode} ({room.kapasitas} kursi)
                    </option>
                  ))}
                </Select>
                <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
                  <Button type="submit" icon={Filter} loading={jadwalQuery.isFetching}>
                    Terapkan
                  </Button>
                  <Button type="button" variant="ghost" icon={RotateCcw} onClick={resetFilters}>
                    Reset
                  </Button>
                </div>
              </div>
            </form>

            <div className="public-filter-actions">
              <span className="muted" style={{ fontSize: 13 }}>
                {meta ? `${formatNumber(meta.total)} jadwal tetap 1 semester ditemukan` : 'Memuat jadwal…'}
              </span>
              <div className="row-wrap" style={{ gap: 8, alignItems: 'center' }}>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  icon={Download}
                  loading={exporting === 'csv'}
                  onClick={() => handlePublicExport('csv')}
                >
                  Unduh CSV
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  icon={FileText}
                  loading={exporting === 'pdf'}
                  onClick={() => handlePublicExport('pdf')}
                >
                  Unduh PDF
                </Button>
              </div>
            </div>

            {jadwalQuery.isLoading ? (
              <div className="public-schedule-list">
                {Array.from({ length: 4 }).map((_, index) => (
                  <div key={index} className="public-schedule-item">
                    <Skeleton style={{ height: 64, borderRadius: 12 }} />
                    <div className="stack" style={{ gap: 8 }}>
                      <Skeleton style={{ height: 16, width: '60%' }} />
                      <Skeleton style={{ height: 12, width: '40%' }} />
                    </div>
                    <Skeleton style={{ height: 16, width: '70%' }} />
                  </div>
                ))}
              </div>
            ) : jadwalQuery.isError ? (
              <EmptyState
                title="Gagal memuat jadwal"
                description="Terjadi kendala saat menghubungi server. Silakan muat ulang halaman atau coba beberapa saat lagi."
                action={
                  <Button variant="secondary" onClick={() => jadwalQuery.refetch()}>
                    Coba lagi
                  </Button>
                }
              />
            ) : items.length === 0 ? (
              <EmptyState
                icon={CalendarDays}
                title={periode ? 'Belum ada jadwal yang sesuai' : 'Belum ada periode jadwal aktif'}
                description={
                  periode
                    ? 'Tidak ada booking terkonfirmasi yang cocok dengan filter Anda. Coba ubah atau reset filter.'
                    : 'Jadwal penggunaan ruangan akan tampil di sini setelah periode War diaktifkan oleh Staff Dekanat.'
                }
              />
            ) : (
              <>
                <div className="public-schedule-list">
                  {items.map((item) => (
                    <article key={item.id} className="public-schedule-item">
                      <div className="public-date-block">
                        <div className="public-date-month">Setiap</div>
                        <div className="public-date-day" style={{ fontSize: 16 }}>
                          {item.hari_label ?? formatDate(item.tanggal, 'EEE')}
                        </div>
                        <div className="public-date-time">
                          {item.jam_mulai}–{item.jam_selesai}
                        </div>
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div className="public-item-title">{item.nama_kegiatan}</div>
                        <div className="public-item-meta">
                          {item.nama_dosen ? (
                            <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                              <GraduationCap size={14} />
                              {item.nama_dosen}
                            </span>
                          ) : null}
                          <span>
                            <UserCheck size={14} />
                            {item.prodi ? `${item.prodi.jenjang} ${item.prodi.nama}` : 'Prodi tidak diketahui'}
                          </span>
                          {item.prodi?.jurusan_nama ? (
                            <span>
                              <Building2 size={14} />
                              {item.prodi.jurusan_nama}
                            </span>
                          ) : null}
                          <span>
                            <Clock3 size={14} />
                            {item.jumlah_slot} slot • {formatDate(item.tanggal, 'EEEE, dd MMM yyyy')}
                          </span>
                        </div>
                      </div>
                      <div className="public-item-room">
                        <div className="public-item-room-name">
                          {item.ruangan?.nama ?? 'Ruangan'}
                        </div>
                        <div className="public-item-room-meta">
                          <MapPin size={12} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }} />
                          {item.ruangan?.gedung?.nama ?? '-'} • {item.ruangan?.kode ?? '-'} • Kapasitas{' '}
                          {item.ruangan?.kapasitas ?? '-'}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
                <Pagination meta={meta} onPageChange={setPage} />
              </>
            )}
          </div>
        </div>
      </section>

      <section className="public-section" id="alur" style={{ paddingTop: 8 }}>
        <div className="public-container">
          <div className="public-section-head">
            <div>
              <h2 className="public-section-title">Bagaimana Jadwalin FT Bekerja</h2>
              <p className="public-section-desc">
                Proses pemesanan dirancang adil untuk seluruh program studi di Fakultas Teknik Unila.
              </p>
            </div>
          </div>
          <div className="public-feature-grid">
            <div className="public-feature">
              <div className="public-feature-icon">
                <LayoutGrid size={21} />
              </div>
              <h3>Kalender ruangan terpadu</h3>
              <p>
                Lihat seluruh ruangan aktif per tanggal dalam satu kalender. Status slot dibedakan dengan jelas:
                tersedia, terkunci untuk jurusan pemilik, terbooking, atau ditutup.
              </p>
            </div>
            <div className="public-feature">
              <div className="public-feature-icon">
                <Sparkles size={21} />
              </div>
              <h3>Pola blok bergantian 50%</h3>
              <p>
                Setiap periode, 50% slot dialokasikan bergantian untuk jurusan pemilik ruangan dan 50% terbuka untuk
                seluruh program studi yang memenuhi syarat War.
              </p>
            </div>
            <div className="public-feature">
              <div className="public-feature-icon">
                <ShieldCheck size={21} />
              </div>
              <h3>Booking aman & terkunci</h3>
              <p>
                Setiap pengajuan diproses secara atomik sehingga satu slot tidak dapat direbut dua program studi.
                Riwayat pembatalan dan override Dekanat tercatat lengkap.
              </p>
            </div>
          </div>
        </div>
      </section>

      <footer className="public-footer">
        <div className="public-container public-footer-inner">
          <div className="public-footer-brand">
            <img src="/logo.svg" alt="Logo Jadwalin FT" />
            Jadwalin FT — Fakultas Teknik Universitas Lampung
          </div>
          <div className="row-wrap" style={{ gap: 16 }}>
            <span>
              <DoorOpen size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }} />
              {periode ? `${periode.jumlah_ruangan} ruangan` : 'Ruangan Fakultas Teknik'}
            </span>
            <span>
              <CheckCircle2 size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }} />
              Data resmi pengelolaan ruangan FT Unila
            </span>
            <Link to="/login" style={{ fontWeight: 600, color: 'var(--accent)' }}>
              Masuk pengelola
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
