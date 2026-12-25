import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Building2,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Clock3,
  DoorOpen,
  Download,
  FileText,
  GraduationCap,
  LockKeyhole,
  MapPin,
  RotateCcw,
  Search,
  UserCheck,
} from 'lucide-react';
import { api } from '@/lib/api';
import type {
  PaginationMeta,
  PublicFilterOptions,
  PublicJadwalItem,
  PublicPeriode,
} from '@/lib/types';
import { Button, EmptyState, Input, Pagination, ScheduleListSkeleton, Select, Skeleton, ThemeToggle } from '@/components/ui';
import RoomDetail, { lokasiRuangan, type RoomInfo } from '@/components/RoomDetail';
import { formatDate, formatDateLong, formatNumber } from '@/lib/format';
import { useAuthStore } from '@/stores/auth';
import Angka from '@/components/Angka';
import Geser from '@/components/Geser';
import { useKaca } from '@/lib/gerak';

interface ScheduleFilters {
  hari_ke: string;
  gedung_id: string;
  jurusan_id: string;
  prodi_id: string;
  ruangan_id: string;
}

const emptyFilters: ScheduleFilters = {
  hari_ke: '',
  gedung_id: '',
  jurusan_id: '',
  prodi_id: '',
  ruangan_id: '',
};

const DAYS = [
  { value: '', label: 'Semua' },
  { value: '1', label: 'Senin' },
  { value: '2', label: 'Selasa' },
  { value: '3', label: 'Rabu' },
  { value: '4', label: 'Kamis' },
  { value: '5', label: 'Jumat' },
  { value: '6', label: 'Sabtu' },
] as const;

/** Hari kuliah sekarang di WIB (1 = Senin); Minggu dianggap Senin. */
function hariKuliah() {
  return new Date(Date.now() + 7 * 3_600_000).getUTCDay() || 1;
}

export default function PublicLandingPage() {
  const status = useAuthStore((state) => state.status);
  const [activeTab, setActiveTab] = useState<'jadwal' | 'ruangan'>('jadwal');
  const [filters, setFilters] = useState<ScheduleFilters>(emptyFilters);
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState<'csv' | 'pdf' | null>(null);

  const [dirGedungId, setDirGedungId] = useState('');
  const [dirSearch, setDirSearch] = useState('');
  const [roomDetail, setRoomDetail] = useState<RoomInfo | null>(null);
  const [showAllRooms, setShowAllRooms] = useState(false);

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
    Object.entries(filters).forEach(([key, value]) => {
      if (value) query[key] = value;
    });
    return query;
  }, [filters, page]);

  const jadwalQuery = useQuery({
    queryKey: ['public', 'jadwal', params],
    queryFn: async () => {
      const res = await api.get('/public/jadwal', { params });
      return {
        items: res.data.data as PublicJadwalItem[],
        meta: (res.data.meta ?? null) as PaginationMeta | null,
      };
    },
    placeholderData: (previous) => previous,
  });

  const hariIni = hariKuliah();
  const totalQuery = useQuery({
    queryKey: ['public', 'total-jadwal', hariIni],
    queryFn: async () => {
      const [semua, hari] = await Promise.all([
        api.get('/public/jadwal'),
        api.get('/public/jadwal', { params: { hari_ke: hariIni } }),
      ]);
      return { semua: Number(semua.data.meta?.total ?? 0), hari: Number(hari.data.meta?.total ?? 0) };
    },
    staleTime: 30_000,
  });

  const periode = periodeQuery.data ?? null;
  const options = optionsQuery.data;
  const items = jadwalQuery.data?.items ?? [];
  const meta = jadwalQuery.data?.meta ?? null;
  const hasActiveFilters = Object.values(filters).some(Boolean);

  const updateFilter = (patch: Partial<ScheduleFilters>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
    setPage(1);
  };

  const resetFilters = () => {
    setFilters(emptyFilters);
    setPage(1);
  };

  const filteredRuangan = useMemo(() => {
    if (!options) return [];
    return options.ruangan.filter((room) => {
      if (filters.gedung_id && String(room.gedung_id) !== filters.gedung_id) return false;
      return true;
    });
  }, [options, filters.gedung_id]);

  const filteredProdi = useMemo(() => {
    if (!options) return [];
    return options.prodi.filter(
      (prodi) => !filters.jurusan_id || String(prodi.jurusan_id) === filters.jurusan_id
    );
  }, [options, filters.jurusan_id]);

  const gedungMap = useMemo(() => new Map(options?.gedung.map((g) => [g.id, g])), [options]);

  // Sebaran ruangan per gedung, terbanyak lebih dulu
  const gedungDistribution = useMemo(() => {
    if (!options) return [];
    const list = options.gedung
      .map((g) => ({ ...g, count: options.ruangan.filter((room) => room.gedung_id === g.id).length }))
      .filter((g) => g.count > 0)
      .sort((a, b) => b.count - a.count);
    return list.map((g) => ({ ...g, pct: Math.round((g.count / list[0].count) * 100) }));
  }, [options]);

  const directoryRooms = useMemo(() => {
    const q = dirSearch.trim().toLowerCase();
    return (options?.ruangan ?? []).filter(
      (room) =>
        (!dirGedungId || String(room.gedung_id) === dirGedungId) &&
        (!q || [room.nama, room.kode, gedungMap.get(room.gedung_id)?.nama ?? ''].some((v) => v.toLowerCase().includes(q))),
    );
  }, [options, dirGedungId, dirSearch, gedungMap]);

  const visibleRooms = showAllRooms ? directoryRooms : directoryRooms.slice(0, 12);

  const openWorkspace = (tab: 'jadwal' | 'ruangan') => {
    setActiveTab(tab);
    document.getElementById('workspace')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const selectGedung = (gedungId: number) => {
    setDirGedungId(String(gedungId));
    setShowAllRooms(false);
    openWorkspace('ruangan');
  };

  const inspectRoomSchedule = (roomId: number, gedungId: number) => {
    setFilters({
      hari_ke: '',
      jurusan_id: '',
      gedung_id: String(gedungId),
      prodi_id: '',
      ruangan_id: String(roomId),
    });
    setPage(1);
    openWorkspace('jadwal');
  };

  const handleExport = async (format: 'csv' | 'pdf') => {
    setExporting(format);
    try {
      const exportParams: Record<string, string> = { format };
      Object.entries(filters).forEach(([key, value]) => {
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

  const totalRuangan = periode?.jumlah_ruangan ?? options?.ruangan.length ?? 55;

  const totalSesi = totalRuangan * (periode?.sesi_per_hari ?? 4);
  const heroRef = useRef<HTMLElement>(null);
  const [diAtasHero, setDiAtasHero] = useState(true);
  useEffect(() => {
    const pengamat = new IntersectionObserver(([hero]) => setDiAtasHero(hero.isIntersecting), {
      rootMargin: '-84px 0px 0px 0px',
    });
    if (heroRef.current) pengamat.observe(heroRef.current);
    return () => pengamat.disconnect();
  }, []);
  const kartuRef = useKaca<HTMLDivElement>();
  const totalRef = useKaca<HTMLDListElement>();

  const statistik = [
    { label: 'Ruang kelas', nilai: options ? totalRuangan : null, ket: `di ${gedungDistribution.length} gedung` },
    { label: 'Total kursi', nilai: options ? options.ruangan.reduce((n, room) => n + room.kapasitas, 0) : null, ket: 'kursi' },
    { label: 'Kelas terjadwal', nilai: totalQuery.data?.semua ?? null, ket: 'per minggu' },
    {
      label: `Kosong hari ${DAYS[hariIni].label}`,
      nilai: totalQuery.data && options ? totalSesi - totalQuery.data.hari : null,
      ket: `dari ${formatNumber(totalSesi)} sesi`,
    },
  ];

  return (
    <div className="public-page">
      {/* ── Topbar Bersih ────────────────────────────────────────────────── */}
      <header className="public-nav">
        <div className={`public-container public-nav-inner ${diAtasHero ? 'di-atas-hero' : ''}`}>
          <Link to="/" className="public-brand">
            <img src="/logo.svg" alt="Logo Jadwalin FT" />
            <span className="public-brand-title">Jadwalin FT</span>
            <span className="public-brand-sep" aria-hidden="true" />
            <span className="public-brand-sub">Fakultas Teknik Unila</span>
          </Link>

          <div className="public-nav-right">
            <button type="button" className="public-nav-link" onClick={() => openWorkspace('jadwal')}>
              Jadwal
            </button>
            <button type="button" className="public-nav-link" onClick={() => openWorkspace('ruangan')}>
              Ruangan
            </button>
            <ThemeToggle />
            <Link to={status === 'authenticated' ? '/app' : '/login'} className="btn btn-primary btn-sm">
              {status === 'authenticated' ? 'Dashboard' : 'Masuk'} <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      </header>

      {/* ── Hero ── */}
      <section className="public-hero" ref={heroRef}>
        <div className="public-container public-hero-grid">
          <div>
            <div className="public-hero-badge">
              <span className="public-hero-badge-dot" />
              {periodeQuery.isLoading ? (
                <Skeleton className="skeleton-dark" style={{ width: 170, height: 12 }} />
              ) : periode ? (
                `${periode.nama}`
              ) : (
                'Portal Resmi Penjadwalan Ruang Kuliah FT Unila'
              )}
            </div>

            <h1>
              Portal Jadwal Ruang Kuliah <span>Fakultas Teknik Unila</span>
            </h1>

            <p className="public-hero-desc">
              Cek jadwal tetap 1 semester lengkap dengan nama dosen pengampu dan kapasitas ruangan, atau masuk sebagai
              Staf Program Studi untuk melakukan War ruangan.
            </p>

            <div className="public-hero-actions">
              <button type="button" className="public-btn-gold" onClick={() => openWorkspace('jadwal')}>
                <Search size={16} />
                Cari Jadwal Kuliah
              </button>
              <Link to={status === 'authenticated' ? '/app' : '/login'} className="public-btn-outline-light">
                <LockKeyhole size={15} />
                {status === 'authenticated' ? 'Buka Dashboard' : 'Masuk Pengelola'}
              </Link>
            </div>

            <div className="public-hero-rules">
              <span>
                <Clock3 size={14} />
                Senin–Sabtu, 07.30–17.10 WIB
              </span>
              <span>
                <FileText size={14} />
                Ekspor CSV &amp; PDF
              </span>
            </div>
          </div>

          {/* Sebaran ruang per gedung */}
          <div ref={kartuRef} className="public-live-card kaca-kilau" aria-label="Sebaran ruang kelas aktif Fakultas Teknik Unila">
            <div className="public-live-head">
              <div>
                <div className="public-live-title">Sebaran Ruang Kelas Aktif</div>
                <div className="public-live-sub">
                  Pilih gedung untuk melihat ruangannya
                </div>
              </div>
              <span className="public-live-total">{formatNumber(totalRuangan)} Ruang</span>
            </div>

            {optionsQuery.isLoading ? (
              <div className="public-jurusan-bars">
                {Array.from({ length: 7 }).map((_, i) => (
                  <div key={i} className="public-jbar-btn" style={{ cursor: 'default' }} aria-hidden="true">
                    <Skeleton className="skeleton-dark" style={{ height: 12, width: '78%' }} />
                    <Skeleton className="skeleton-dark" style={{ height: 8, borderRadius: 999 }} />
                    <Skeleton className="skeleton-dark" style={{ height: 12, width: '82%' }} />
                  </div>
                ))}
              </div>
            ) : (
              <div className="public-jurusan-bars">
                {gedungDistribution.map((g, i) => (
                  <button key={g.id} type="button" className="public-jbar-btn" onClick={() => selectGedung(g.id)}>
                    <span className="public-jbar-name">{g.nama}</span>
                    <span className="public-jbar-track">
                      <span className="public-jbar-fill" style={{ width: `${g.pct}%`, display: 'block', '--i': i } as CSSProperties} />
                    </span>
                    <span className="public-jbar-val">{g.count} ruang</span>
                  </button>
                ))}
              </div>
            )}

            <div className="public-live-foot">
              <span>
                {periode
                  ? `Berlaku: ${formatDateLong(periode.tanggal_berlaku_mulai)} – ${formatDateLong(periode.tanggal_berlaku_akhir)}`
                  : 'Ruang kelas perkuliahan (non-laboratorium)'}
              </span>
              <span>{periode?.sesi_per_hari ?? 4} sesi/hari</span>
            </div>
          </div>
        </div>

        <div className="public-container">
          <dl ref={totalRef} className="public-stats kaca-kilau">
            {statistik.map((item) => (
              <div key={item.label}>
                <dt>{item.label}</dt>
                <dd>
                  {item.nilai === null ? '–' : <Angka nilai={item.nilai} />}
                  <small>{item.ket}</small>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* ── Workspace Publik: 1 Panel Terpadu (Tab Jadwal / Tab Ruangan) ─── */}
      <main className="public-workspace" id="workspace">
        <div className="public-container">
          <div className="public-ws-header">
            <Geser className="public-seg" role="tablist" aria-label="Pilih tampilan publik">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'jadwal'}
                className={`public-seg-btn ${activeTab === 'jadwal' ? 'is-active' : ''}`}
                onClick={() => setActiveTab('jadwal')}
              >
                <CalendarDays size={15} />
                Jadwal Kuliah
                {meta ? <span className="public-seg-count">{formatNumber(meta.total)}</span> : null}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'ruangan'}
                className={`public-seg-btn ${activeTab === 'ruangan' ? 'is-active' : ''}`}
                onClick={() => setActiveTab('ruangan')}
              >
                <DoorOpen size={15} />
                Daftar Ruangan
                <span className="public-seg-count">{formatNumber(totalRuangan)}</span>
              </button>
            </Geser>

            {activeTab === 'jadwal' ? (
              <div className="row-wrap" style={{ gap: 8 }}>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  icon={Download}
                  loading={exporting === 'csv'}
                  onClick={() => handleExport('csv')}
                >
                  Unduh CSV
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  icon={FileText}
                  loading={exporting === 'pdf'}
                  onClick={() => handleExport('pdf')}
                >
                  Unduh PDF
                </Button>
              </div>
            ) : (
              <div className="public-rooms-search">
                <Input
                  icon={Search}
                  placeholder="Cari nama ruang atau gedung…"
                  value={dirSearch}
                  onChange={(event) => setDirSearch(event.target.value)}
                  aria-label="Cari ruangan"
                />
              </div>
            )}
          </div>

          <div className="public-ws-card">
            {activeTab === 'jadwal' ? (
              <>
                <div className="public-toolbar">
                  <Geser className="public-pill-row" role="tablist" aria-label="Pilih hari">
                    {DAYS.map((day) => (
                      <button
                        key={day.value || 'all'}
                        type="button"
                        role="tab"
                        aria-selected={filters.hari_ke === day.value}
                        className={`public-pill ${filters.hari_ke === day.value ? 'is-active' : ''}`}
                        onClick={() => updateFilter({ hari_ke: day.value })}
                      >
                        {day.label}
                      </button>
                    ))}
                  </Geser>
                  {hasActiveFilters ? (
                    <Button type="button" variant="ghost" size="sm" icon={RotateCcw} onClick={resetFilters}>
                      Reset
                    </Button>
                  ) : null}
                </div>

                <div className="public-filter-row" aria-label="Filter jadwal">
                  <Select
                    label="Jurusan"
                    value={filters.jurusan_id}
                    onChange={(event) =>
                      updateFilter({ jurusan_id: event.target.value, prodi_id: '', ruangan_id: '' })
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
                    label="Gedung"
                    value={filters.gedung_id}
                    onChange={(event) => updateFilter({ gedung_id: event.target.value, ruangan_id: '' })}
                  >
                    <option value="">Semua gedung</option>
                    {options?.gedung.map((gedung) => (
                      <option key={gedung.id} value={gedung.id}>
                        {gedung.nama}
                      </option>
                    ))}
                  </Select>

                  <Select
                    label="Program Studi"
                    value={filters.prodi_id}
                    onChange={(event) => updateFilter({ prodi_id: event.target.value })}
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
                    value={filters.ruangan_id}
                    onChange={(event) => updateFilter({ ruangan_id: event.target.value })}
                  >
                    <option value="">Semua ruangan</option>
                    {filteredRuangan.map((room) => (
                      <option key={room.id} value={room.id}>
                        {room.nama} ({room.kapasitas} kursi)
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="public-status-bar">
                  <span>
                    {jadwalQuery.isFetching && !jadwalQuery.isLoading
                      ? 'Memperbarui jadwal…'
                      : meta
                        ? `${formatNumber(meta.total)} jadwal terkonfirmasi`
                        : 'Memuat jadwal…'}
                  </span>
                  {periode ? <span>Periode: {periode.nama}</span> : null}
                </div>

                <div className="public-ws-body">
                  {jadwalQuery.isLoading ? (
                    <ScheduleListSkeleton rows={4} />
                  ) : jadwalQuery.isError ? (
                    <EmptyState
                      title="Gagal memuat jadwal"
                      description="Terjadi kendala saat menghubungi server."
                      action={
                        <Button variant="secondary" size="sm" onClick={() => jadwalQuery.refetch()}>
                          Coba Lagi
                        </Button>
                      }
                    />
                  ) : items.length === 0 ? (
                    <div className="public-empty">
                      <div className="public-empty-icon">
                        <CalendarDays size={20} />
                      </div>
                      <h3>{hasActiveFilters ? 'Tidak ada jadwal yang cocok' : 'Belum ada jadwal terkonfirmasi'}</h3>
                      <p>
                        {hasActiveFilters
                          ? 'Coba ubah pilihan hari, jurusan, atau ruangan untuk melihat jadwal lain.'
                          : 'Jadwal kuliah akan tampil otomatis di sini setelah program studi melakukan pemesanan ruangan.'}
                      </p>
                      <div className="public-empty-actions">
                        {hasActiveFilters ? (
                          <Button variant="secondary" size="sm" icon={RotateCcw} onClick={resetFilters}>
                            Reset Filter
                          </Button>
                        ) : (
                          <>
                            <Button
                              variant="secondary"
                              size="sm"
                              icon={DoorOpen}
                              onClick={() => setActiveTab('ruangan')}
                            >
                              Lihat {formatNumber(totalRuangan)} Ruangan
                            </Button>
                            <Link
                              to={status === 'authenticated' ? '/app/kalender' : '/login'}
                              className="btn btn-primary btn-sm"
                            >
                              {status === 'authenticated' ? 'Buka Kalender War' : 'Masuk Pengelola'}
                            </Link>
                          </>
                        )}
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="public-schedule-list">
                        {items.map((item) => (
                          <article key={item.id} className="public-schedule-item">
                            <div className="public-date-block">
                              <div className="public-date-day">
                                {item.hari_label ?? formatDate(item.tanggal, 'EEEE')}
                              </div>
                              <div className="public-date-time">
                                {item.jam_mulai}–{item.jam_selesai}
                              </div>
                            </div>

                            <div style={{ minWidth: 0 }}>
                              <div className="public-item-title">{item.nama_kegiatan}</div>
                              <div className="public-item-meta">
                                {item.nama_dosen ? (
                                  <span className="public-item-lecturer">
                                    <GraduationCap size={13} />
                                    {item.nama_dosen}
                                  </span>
                                ) : null}
                                <span>
                                  <UserCheck size={13} />
                                  {item.prodi ? `${item.prodi.jenjang} ${item.prodi.nama}` : 'Prodi'}
                                </span>
                                {item.prodi?.jurusan_nama ? (
                                  <span>
                                    <Building2 size={13} />
                                    {item.prodi.jurusan_nama}
                                  </span>
                                ) : null}
                              </div>
                            </div>

                            <div className="public-item-room">
                              <div className="public-item-room-name">{item.ruangan?.nama ?? 'Ruangan'}</div>
                              <div className="public-item-room-meta">
                                <MapPin size={12} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 3 }} />
                                {lokasiRuangan(item.ruangan)}
                              </div>
                            </div>
                          </article>
                        ))}
                      </div>
                      <Pagination meta={meta} onPageChange={setPage} />
                    </>
                  )}
                </div>
              </>
            ) : (
              <>
                <div className="public-toolbar">
                  <Geser className="public-pill-row" role="group" aria-label="Saring ruangan menurut gedung">
                    <button
                      type="button"
                      className={`public-pill ${dirGedungId === '' ? 'is-active' : ''}`}
                      onClick={() => {
                        setDirGedungId('');
                        setShowAllRooms(false);
                      }}
                    >
                      Semua
                    </button>
                    {gedungDistribution.map((g, i) => (
                      <button
                        key={g.id}
                        type="button"
                        className={`public-pill ${dirGedungId === String(g.id) ? 'is-active' : ''}`}
                        onClick={() => {
                          setDirGedungId(String(g.id));
                          setShowAllRooms(false);
                        }}
                      >
                        {g.nama}
                      </button>
                    ))}
                  </Geser>
                  <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                    {formatNumber(directoryRooms.length)} ruang kelas
                  </span>
                </div>

                <div className="public-ws-body">
                  {optionsQuery.isLoading ? (
                    <div className="public-rooms-grid">
                      {Array.from({ length: 9 }).map((_, index) => (
                        <div key={index} className="public-room-row" aria-hidden="true">
                          <div className="public-room-top">
                            <Skeleton style={{ height: 15, width: '54%' }} />
                            <Skeleton style={{ height: 18, width: 64, borderRadius: 999 }} />
                          </div>
                          <div className="public-room-sub">
                            <Skeleton style={{ height: 12, width: '66%' }} />
                            <Skeleton style={{ height: 12, width: 52 }} />
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : directoryRooms.length === 0 ? (
                    <div className="public-empty">
                      <h3>Ruangan tidak ditemukan</h3>
                      <p>Coba ubah kata kunci pencarian atau pilih semua gedung.</p>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setDirSearch('');
                          setDirGedungId('');
                        }}
                      >
                        Reset
                      </Button>
                    </div>
                  ) : (
                    <>
                      <div className="public-rooms-grid">
                        {visibleRooms.map((room) => {
                          const info = { ...room, gedung: gedungMap.get(room.gedung_id) ?? null };
                          const title =
                            room.nama.trim().toLowerCase() === room.kode.trim().toLowerCase() &&
                            !/^(aula|ruang|baja|studio)/i.test(room.nama)
                              ? `Ruang ${room.nama}`
                              : room.nama;

                          return (
                            <div key={room.id} className="public-room-row">
                              <div className="public-room-top">
                                <span className="public-room-name">{title}</span>
                                <span className="public-room-cap">{room.kapasitas} kursi</span>
                              </div>
                              <div className="public-room-sub">
                                <span>{lokasiRuangan(info)}</span>
                                <span className="row" style={{ gap: 14 }}>
                                  <button type="button" className="public-room-act" onClick={() => setRoomDetail(info)}>
                                    Detail
                                  </button>
                                  <button
                                    type="button"
                                    className="public-room-act"
                                    onClick={() => inspectRoomSchedule(room.id, room.gedung_id)}
                                  >
                                    Jadwal
                                  </button>
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {directoryRooms.length > 12 ? (
                        <div className="public-more-wrap">
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            icon={showAllRooms ? ChevronUp : ChevronDown}
                            onClick={() => setShowAllRooms((prev) => !prev)}
                          >
                            {showAllRooms
                              ? 'Tampilkan ringkas'
                              : `Tampilkan semua ${formatNumber(directoryRooms.length)} ruangan`}
                          </Button>
                        </div>
                      ) : null}
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </main>

      <RoomDetail room={roomDetail} onClose={() => setRoomDetail(null)} />

      {/* ── Footer ────────────────────────────────────────── */}
      <footer className="public-footer">
        <div className="public-container public-footer-inner">
          <div className="public-footer-left">
            <img src="/logo.svg" alt="Logo Jadwalin FT" />
            <span>Jadwalin FT — Fakultas Teknik Universitas Lampung</span>
          </div>
          <div className="public-footer-right">
            <span>{formatNumber(totalRuangan)} ruang kelas aktif (non-laboratorium)</span>
            <Link to="/login" style={{ fontWeight: 700, color: 'var(--accent)' }}>
              Masuk pengelola
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
