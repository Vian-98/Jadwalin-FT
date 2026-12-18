import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CalendarDays,
  Check,
  Clock,
  Info,
  Layers,
  LockOpen,
  MapPin,
  RotateCcw,
  Search,
  Settings2,
  ShieldCheck,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { api, parseApiError } from '@/lib/api';
import type {
  Booking,
  Gedung,
  Jurusan,
  KalenderPayload,
  Prodi,
  QuickWarPayload,
  QuickWarResult,
  RoomQuotaInfo,
  RoomSlot,
  Ruangan,
} from '@/lib/types';
import {
  Alert,
  Badge,
  Button,
  EmptyState,
  Input,
  SectionCard,
  Select,
  Skeleton,
  SlideOver,
  Textarea,
  cn,
} from '@/components/ui';
import { useAuthStore, isDekanat } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { formatTimeRange } from '@/lib/format';
import BookingDetailDrawer from '@/components/BookingDetailDrawer';

type SesiKey = 'pagi' | 'siang' | 'sore' | 'semua';
type ViewMode = 'grid' | 'quick';

interface Filters {
  hari_ke: number;
  sesi: SesiKey;
  gedung_id: string;
  jurusan_id: string;
  ruangan_id: string;
  kapasitas_min: string;
}

interface QuickSearchFilters {
  hari_ke: number;
  jam_mulai: string;
  jumlah_slot: number;
  kapasitas_min: string;
  jurusan_id: string;
  gedung_id: string;
}

interface BookingDraft {
  slotIds: number[];
  roomName: string;
  hariLabel: string;
  tanggal: string;
  jamMulai: string;
  jamSelesai: string;
  jumlahSlot: number;
}

const HARI_OPTIONS: { hari_ke: number; label: string }[] = [
  { hari_ke: 1, label: 'Senin' },
  { hari_ke: 2, label: 'Selasa' },
  { hari_ke: 3, label: 'Rabu' },
  { hari_ke: 4, label: 'Kamis' },
  { hari_ke: 5, label: 'Jumat' },
  { hari_ke: 6, label: 'Sabtu' },
];

const SESI_OPTIONS: { key: SesiKey; label: string; hint: string }[] = [
  { key: 'pagi', label: 'Pagi', hint: '07.30–12.30' },
  { key: 'siang', label: 'Siang', hint: '12.30–16.40' },
  { key: 'sore', label: 'Sore', hint: '16.40–19.10' },
  { key: 'semua', label: 'Semua', hint: '14 slot' },
];

// Jam masuk kelas maksimal < 17:00 WIB (16:40 masih boleh masuk; 17:30 & 18:20 hanya lanjutan kelas)
const QUICK_TIMES = [
  '07:30',
  '08:20',
  '09:10',
  '10:00',
  '10:50',
  '11:40',
  '12:30',
  '13:20',
  '14:10',
  '15:00',
  '15:50',
  '16:40',
];

function hariLabelOf(hariKe: number): string {
  return HARI_OPTIONS.find((h) => h.hari_ke === hariKe)?.label ?? 'Senin';
}

const statusAria: Record<string, string> = {
  kosong: 'Kosong',
  tersedia: 'Kosong',
  terisi: 'Terisi',
  terbooking: 'Terisi',
  ditutup: 'Tutup',
};

function slotSubLabel(slot: RoomSlot): string {
  if (slot.display_status === 'terisi' || slot.display_status === 'terbooking') {
    if (slot.booking) {
      return `${slot.booking.prodi_jenjang ?? ''} ${slot.booking.prodi_nama ?? ''}`.trim() || 'Terisi';
    }
    return slot.is_masked ? 'Prodi lain' : 'Terisi';
  }
  if (slot.display_status === 'ditutup') {
    return 'Ditutup';
  }
  if (slot.jam_mulai >= '17:00') {
    return 'Lanjutan (<17.00)';
  }
  return '';
}

export default function KalenderPage() {
  const user = useAuthStore((state) => state.user);
  const dekanat = isDekanat(user);
  const userJurusanId = user?.prodi?.jurusan_id ? String(user.prodi.jurusan_id) : '';
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToastStore();

  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [filters, setFilters] = useState<Filters>({
    hari_ke: 1,
    sesi: 'pagi',
    gedung_id: '',
    jurusan_id: userJurusanId,
    ruangan_id: '',
    kapasitas_min: '',
  });
  const [quickFilters, setQuickFilters] = useState<QuickSearchFilters>({
    hari_ke: 1,
    jam_mulai: '07:30',
    jumlah_slot: 2,
    kapasitas_min: '',
    jurusan_id: '',
    gedung_id: '',
  });

  const [selected, setSelected] = useState<RoomSlot[]>([]);
  const [bookingDraft, setBookingDraft] = useState<BookingDraft | null>(null);
  const [detailBookingId, setDetailBookingId] = useState<number | null>(null);
  const [infoSlot, setInfoSlot] = useState<RoomSlot | null>(null);
  const [manageSlot, setManageSlot] = useState<RoomSlot | null>(null);
  const [manageMode, setManageMode] = useState(false);
  const [overflowTarget, setOverflowTarget] = useState<{
    room: Ruangan;
    quota: RoomQuotaInfo | null;
    tanggal: string;
    periodeId: number;
  } | null>(null);

  const { data: gedungList = [] } = useQuery({
    queryKey: ['gedung'],
    queryFn: async () => (await api.get('/gedung')).data.data as Gedung[],
  });
  const { data: jurusanList = [] } = useQuery({
    queryKey: ['jurusan'],
    queryFn: async () => (await api.get('/jurusan')).data.data as Jurusan[],
  });
  const { data: ruanganList = [] } = useQuery({
    queryKey: ['ruangan', 'options'],
    queryFn: async () =>
      ((await api.get('/ruangan', { params: { per_page: 100, is_active: 1 } })).data.data ?? []) as Ruangan[],
  });

  // Jika Dekanat pertama kali buka dan jurusan belum dipilih, default ke jurusan pertama agar tabel ringkas
  useEffect(() => {
    if (dekanat && !filters.jurusan_id && !filters.gedung_id && !filters.ruangan_id && jurusanList.length > 0) {
      setFilters((prev) => ({ ...prev, jurusan_id: String(jurusanList[0].id) }));
    }
  }, [dekanat, jurusanList, filters.jurusan_id, filters.gedung_id, filters.ruangan_id]);

  const params = useMemo(() => {
    const result: Record<string, string | number> = {
      hari_ke: filters.hari_ke,
      sesi: filters.sesi,
    };
    if (filters.gedung_id) result.gedung_id = filters.gedung_id;
    if (filters.jurusan_id) result.jurusan_id = filters.jurusan_id;
    if (filters.ruangan_id) result.ruangan_id = filters.ruangan_id;
    if (filters.kapasitas_min) result.kapasitas_min = filters.kapasitas_min;
    return result;
  }, [filters]);

  const kalenderQuery = useQuery({
    queryKey: ['kalender', params],
    queryFn: async () => (await api.get('/kalender', { params })).data.data as KalenderPayload,
    placeholderData: (previous) => previous,
    enabled: viewMode === 'grid',
  });

  const quickQuery = useQuery({
    queryKey: ['kalender-quick', quickFilters],
    queryFn: async () => {
      const qParams: Record<string, string | number> = {
        hari_ke: quickFilters.hari_ke,
        jam_mulai: quickFilters.jam_mulai,
        jumlah_slot: quickFilters.jumlah_slot,
      };
      if (quickFilters.kapasitas_min) qParams.kapasitas_min = quickFilters.kapasitas_min;
      if (quickFilters.jurusan_id) qParams.jurusan_id = quickFilters.jurusan_id;
      if (quickFilters.gedung_id) qParams.gedung_id = quickFilters.gedung_id;
      return (await api.get('/kalender/quick-search', { params: qParams })).data.data as QuickWarPayload;
    },
    enabled: viewMode === 'quick' && Boolean(quickFilters.jam_mulai),
    placeholderData: (previous) => previous,
  });

  const payload = kalenderQuery.data;

  useEffect(() => {
    setSelected([]);
  }, [params]);

  const filteredRuanganOptions = useMemo(
    () =>
      ruanganList.filter((room) => {
        if (filters.gedung_id && String(room.gedung_id) !== filters.gedung_id) return false;
        if (filters.jurusan_id && String(room.jurusan_id) !== filters.jurusan_id) return false;
        return true;
      }),
    [ruanganList, filters.gedung_id, filters.jurusan_id],
  );

  const timeIndex = useMemo(() => {
    const map = new Map<string, number>();
    payload?.times.forEach((time, index) => map.set(time.jam_mulai, index));
    return map;
  }, [payload?.times]);

  const slotMap = useMemo(() => {
    const map = new Map<string, RoomSlot>();
    payload?.slots.forEach((slot) => {
      map.set(`${slot.ruangan_id}|${slot.jam_mulai}`, slot);
    });
    return map;
  }, [payload?.slots]);

  const selectedIds = useMemo(() => new Set(selected.map((slot) => slot.id)), [selected]);
  const orderedSelected = useMemo(
    () => [...selected].sort((a, b) => (timeIndex.get(a.jam_mulai) ?? 0) - (timeIndex.get(b.jam_mulai) ?? 0)),
    [selected, timeIndex],
  );
  const selectedRoom = useMemo(() => {
    if (!payload || selected.length === 0) return null;
    return payload.rooms.find((room) => room.id === selected[0].ruangan_id) ?? null;
  }, [payload, selected]);

  const updateFilter = (partial: Partial<Filters>) => setFilters((previous) => ({ ...previous, ...partial }));

  const resetFilters = () => {
    setFilters({
      hari_ke: 1,
      sesi: 'pagi',
      gedung_id: '',
      jurusan_id: userJurusanId || (jurusanList[0] ? String(jurusanList[0].id) : ''),
      ruangan_id: '',
      kapasitas_min: '',
    });
  };

  const invalidateSchedule = () => {
    queryClient.invalidateQueries({ queryKey: ['kalender'] });
    queryClient.invalidateQueries({ queryKey: ['kalender-quick'] });
    queryClient.invalidateQueries({ queryKey: ['booking'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
    queryClient.invalidateQueries({ queryKey: ['laporan'] });
  };

  /** Coba tambahkan slot ke pilihan; hanya boleh satu ruangan, satu hari, berurutan, dan jam masuk < 17:00 WIB. */
  const toggleSelect = (slot: RoomSlot) => {
    setSelected((previous) => {
      const exists = previous.some((item) => item.id === slot.id);
      if (exists) {
        if (previous.length === 1) return [];
        const sorted = [...previous].sort(
          (a, b) => (timeIndex.get(a.jam_mulai) ?? 0) - (timeIndex.get(b.jam_mulai) ?? 0),
        );
        const isEdge = sorted[0].id === slot.id || sorted[sorted.length - 1].id === slot.id;
        if (!isEdge) return [];
        const next = sorted.filter((item) => item.id !== slot.id);
        if (next.length > 0 && next[0].jam_mulai >= '17:00') {
          toast.info('Jam masuk kelas tidak boleh pada atau setelah pukul 17.00 WIB.');
          return [];
        }
        return next;
      }

      if (previous.length === 0) {
        if (slot.jam_mulai >= '17:00') {
          toast.info(
            'Jam masuk maksimal < 17.00 WIB',
            'Pilih jam mulai 16.40 atau sebelumnya terlebih dahulu untuk melanjutkan ke sesi setelah pukul 17.00.',
          );
          return previous;
        }
        return [slot];
      }
      const roomId = previous[0].ruangan_id;
      const tanggal = previous[0].tanggal;
      if (slot.ruangan_id !== roomId || slot.tanggal !== tanggal) {
        if (slot.jam_mulai >= '17:00') {
          toast.info('Jam masuk kelas tidak boleh pada atau setelah pukul 17.00 WIB.');
          return previous;
        }
        return [slot];
      }

      const newIndex = timeIndex.get(slot.jam_mulai);
      if (newIndex === undefined) return previous;
      const indices = previous.map((item) => timeIndex.get(item.jam_mulai) ?? -99).sort((a, b) => a - b);
      const min = indices[0];
      const max = indices[indices.length - 1];
      const contiguous = indices.every((value, idx) => idx === 0 || value === indices[idx - 1] + 1);
      if (!contiguous) {
        return slot.jam_mulai >= '17:00' ? previous : [slot];
      }

      if (newIndex === max + 1 || newIndex === min - 1) {
        if (previous.length >= 14) {
          toast.info('Maksimal 14 slot per booking.');
          return previous;
        }
        const next = [...previous, slot].sort(
          (a, b) => (timeIndex.get(a.jam_mulai) ?? 0) - (timeIndex.get(b.jam_mulai) ?? 0),
        );
        if (next[0].jam_mulai >= '17:00') {
          toast.info('Jam masuk kelas tidak boleh pada atau setelah pukul 17.00 WIB.');
          return previous;
        }
        return next;
      }
      if (slot.jam_mulai >= '17:00') {
        toast.info('Jam masuk kelas tidak boleh pada atau setelah pukul 17.00 WIB.');
        return previous;
      }
      return [slot];
    });
  };

  const handleSlotClick = (slot: RoomSlot) => {
    if (dekanat) {
      if (slot.status === 'terbooking') {
        if (slot.booking) setDetailBookingId(slot.booking.booking_id);
        else setInfoSlot(slot);
        return;
      }
      if (manageMode) {
        setManageSlot(slot);
        return;
      }
      if (slot.can_book) {
        toggleSelect(slot);
        return;
      }
      setInfoSlot(slot);
      return;
    }

    if (slot.can_book) {
      toggleSelect(slot);
      return;
    }
    if ((slot.display_status === 'terisi' || slot.display_status === 'terbooking') && slot.booking) {
      setDetailBookingId(slot.booking.booking_id);
      return;
    }
    setInfoSlot(slot);
  };

  const openBookingFromSelection = () => {
    if (orderedSelected.length === 0) return;
    setBookingDraft({
      slotIds: orderedSelected.map((s) => s.id),
      roomName: selectedRoom?.nama ?? '',
      hariLabel: payload?.hari_label ?? hariLabelOf(filters.hari_ke),
      tanggal: orderedSelected[0].tanggal,
      jamMulai: orderedSelected[0].jam_mulai,
      jamSelesai: orderedSelected[orderedSelected.length - 1].jam_selesai,
      jumlahSlot: orderedSelected.length,
    });
  };

  const openBookingFromQuickResult = (item: QuickWarResult) => {
    setBookingDraft({
      slotIds: item.slot_ids,
      roomName: item.ruangan.nama,
      hariLabel: quickQuery.data?.hari_label ?? hariLabelOf(quickFilters.hari_ke),
      tanggal: item.tanggal,
      jamMulai: item.jam_mulai,
      jamSelesai: item.jam_selesai,
      jumlahSlot: item.jumlah_slot,
    });
  };

  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Kalender & War Ruangan</h1>
          <p className="page-desc">
            {dekanat
              ? 'Pantau ketersediaan ruangan, kelola status slot & kuota overflow, dan lakukan booking.'
              : 'Semua slot kosong dapat dipilih. Validator otomatis menjaga kuota 50% per ruangan untuk jurusan pemilik.'}
          </p>
        </div>
        <div className="page-actions" style={{ gap: 10, flexWrap: 'wrap' }}>
          <div className="war-mode-tabs" role="tablist" aria-label="Mode tampilan kalender">
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'grid'}
              className={cn('war-mode-tab', viewMode === 'grid' && 'active')}
              onClick={() => setViewMode('grid')}
            >
              <CalendarDays size={15} /> Jadwal Ringkas
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'quick'}
              className={cn('war-mode-tab', viewMode === 'quick' && 'active')}
              onClick={() => setViewMode('quick')}
            >
              <Zap size={15} /> Cari Cepat (Quick War)
            </button>
          </div>

          {dekanat && viewMode === 'grid' ? (
            <button
              type="button"
              className={cn('btn', manageMode ? 'btn-primary' : 'btn-secondary')}
              onClick={() => setManageMode((value) => !value)}
              aria-pressed={manageMode}
            >
              <Settings2 size={16} /> {manageMode ? 'Mode Kelola Aktif' : 'Mode Kelola Slot'}
            </button>
          ) : null}
        </div>
      </div>

      {dekanat && manageMode && viewMode === 'grid' ? (
        <Alert tone="info" icon={Settings2}>
          Mode kelola slot aktif. Klik slot bertanda Kosong atau Tutup untuk mengubah status buka/tutup slot (misal
          perbaikan ruangan). Untuk membuka penuh kuota 50% suatu ruangan, klik tombol kuota di header ruangan.
        </Alert>
      ) : null}

      {viewMode === 'quick' ? (
        /* ========================= MODE CARI CEPAT (QUICK WAR) ========================= */
        <div className="stack" style={{ gap: 18 }}>
          <SectionCard
            title="Cari Cepat Ruangan Kosong (1 Semester)"
            subtitle="Pilih hari kuliah, jam masuk (< 17.00 WIB), dan durasi SKS — sistem langsung menyaring ruangan kosong yang lolos validator kuota."
          >
            <div className="stack" style={{ gap: 14 }}>
              <div className="sesi-pills" role="group" aria-label="Pilih hari kuliah">
                {HARI_OPTIONS.map((h) => (
                  <button
                    key={h.hari_ke}
                    type="button"
                    className={cn('sesi-pill', quickFilters.hari_ke === h.hari_ke && 'active')}
                    onClick={() => setQuickFilters((p) => ({ ...p, hari_ke: h.hari_ke }))}
                  >
                    {h.label}
                  </button>
                ))}
              </div>
              <div className="toolbar" style={{ marginBottom: 0 }}>
                <Select
                  label="Jam Masuk (< 17.00)"
                  value={quickFilters.jam_mulai}
                  onChange={(e) => setQuickFilters((p) => ({ ...p, jam_mulai: e.target.value }))}
                >
                  {QUICK_TIMES.map((t) => (
                    <option key={t} value={t}>
                      {t} WIB
                    </option>
                  ))}
                </Select>
              <Select
                label="Durasi"
                value={String(quickFilters.jumlah_slot)}
                onChange={(e) => setQuickFilters((p) => ({ ...p, jumlah_slot: Number(e.target.value) }))}
              >
                {[1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    {n} SKS ({n * 50} menit)
                  </option>
                ))}
              </Select>
              <Input
                label="Kapasitas min."
                type="number"
                min={0}
                placeholder="mis. 40"
                value={quickFilters.kapasitas_min}
                onChange={(e) => setQuickFilters((p) => ({ ...p, kapasitas_min: e.target.value }))}
                style={{ width: 120 }}
              />
              <Select
                label="Jurusan"
                value={quickFilters.jurusan_id}
                onChange={(e) => setQuickFilters((p) => ({ ...p, jurusan_id: e.target.value }))}
              >
                <option value="">Semua jurusan</option>
                {jurusanList.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.nama_singkat}
                  </option>
                ))}
              </Select>
                <Select
                  label="Gedung"
                  value={quickFilters.gedung_id}
                  onChange={(e) => setQuickFilters((p) => ({ ...p, gedung_id: e.target.value }))}
                >
                  <option value="">Semua gedung</option>
                  {gedungList.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.nama}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
          </SectionCard>

          <SectionCard
            title="Hasil Pencarian Ruangan"
            subtitle={
              quickQuery.data?.jam_selesai
                ? `Setiap ${hariLabelOf(quickFilters.hari_ke)} • ${quickFilters.jam_mulai}–${quickQuery.data.jam_selesai} (${quickFilters.jumlah_slot} SKS) • ${quickQuery.data.results.length} ruangan kosong`
                : 'Menampilkan ruangan yang kosong berurutan pada jam pilihan.'
            }
          >
            {quickQuery.isLoading ? (
              <div className="quick-war-grid">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <Skeleton key={idx} style={{ height: 148, borderRadius: 16 }} />
                ))}
              </div>
            ) : !quickQuery.data?.periode ? (
              <EmptyState
                icon={CalendarDays}
                title="Belum ada periode War aktif"
                description="Pencarian cepat akan tersedia setelah Dekanat mengaktifkan periode War."
              />
            ) : quickQuery.data.results.length === 0 ? (
              <EmptyState
                icon={Search}
                title="Tidak ada ruangan kosong pada jam tersebut"
                description="Coba ubah jam mulai, kurangi durasi SKS, atau perluas filter gedung/jurusan."
              />
            ) : (
              <div className="quick-war-grid">
                {quickQuery.data.results.map((item) => {
                  const q = item.quota;
                  return (
                    <div key={item.ruangan.id} className={cn('quick-war-card', !item.eligible && 'ineligible')}>
                      <div className="stack" style={{ gap: 8 }}>
                        <div className="row-between" style={{ gap: 8, alignItems: 'flex-start' }}>
                          <div>
                            <div style={{ fontWeight: 700, fontSize: 15 }}>{item.ruangan.nama}</div>
                            <div className="muted" style={{ fontSize: 12.5 }}>
                              {item.ruangan.gedung?.nama ?? '-'} • Lantai {item.ruangan.lantai}
                            </div>
                          </div>
                          {item.is_owner_room ? (
                            <Badge tone="info">Jurusan Anda</Badge>
                          ) : item.eligible ? (
                            <Badge tone="success">Siap Booking</Badge>
                          ) : (
                            <Badge tone="warning">Kuota Penuh</Badge>
                          )}
                        </div>

                        <div className="row-wrap" style={{ gap: 10, fontSize: 12.5 }}>
                          <span className="row muted" style={{ gap: 5 }}>
                            <Users size={13} /> {item.ruangan.kapasitas} kursi
                          </span>
                          <span className="row muted mono" style={{ gap: 5 }}>
                            <Clock size={13} /> {item.jam_mulai}–{item.jam_selesai}
                          </span>
                        </div>

                        {q ? (
                          <div style={{ fontSize: 12 }} className="muted">
                            {q.is_open_overflow ? (
                              <span style={{ color: 'var(--success)', fontWeight: 600 }}>
                                Terbuka penuh untuk semua prodi
                              </span>
                            ) : (
                              <>
                                Kuota prodi luar:{' '}
                                <span className="mono" style={{ fontWeight: 700 }}>
                                  {q.used_external}/{q.max_external}
                                </span>{' '}
                                slot
                              </>
                            )}
                          </div>
                        ) : null}

                        {!item.eligible && item.ineligible_reason ? (
                          <div style={{ fontSize: 12, color: 'var(--warning)', fontWeight: 600 }}>
                            {item.ineligible_reason}
                          </div>
                        ) : null}
                      </div>

                      <Button
                        size="sm"
                        icon={Zap}
                        disabled={!item.eligible || (!dekanat && !user?.prodi?.is_war_eligible)}
                        onClick={() => openBookingFromQuickResult(item)}
                      >
                        {item.eligible ? 'Booking Sekarang' : 'Kuota Luar Penuh'}
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </SectionCard>
        </div>
      ) : (
        /* ========================= MODE JADWAL RINGKAS ========================= */
        <>
          <SectionCard>
            <div className="stack" style={{ gap: 14 }}>
              {/* Tab 6 Hari Kuliah (Jadwal Tetap 1 Semester) */}
              <div className="row-between" style={{ flexWrap: 'wrap', gap: 10 }}>
                <div className="sesi-pills" role="tablist" aria-label="Pilih hari kuliah">
                  {HARI_OPTIONS.map((h) => (
                    <button
                      key={h.hari_ke}
                      type="button"
                      role="tab"
                      aria-selected={filters.hari_ke === h.hari_ke}
                      className={cn('sesi-pill', filters.hari_ke === h.hari_ke && 'active')}
                      onClick={() => updateFilter({ hari_ke: h.hari_ke })}
                    >
                      {h.label}
                    </button>
                  ))}
                </div>
                <Badge tone="info">Jadwal Tetap 1 Semester • Masuk &lt; 17.00 WIB</Badge>
              </div>

              <div className="toolbar" style={{ marginBottom: 0 }}>
                <Select
                  label="Jurusan"
                  value={filters.jurusan_id}
                  onChange={(event) => updateFilter({ jurusan_id: event.target.value, ruangan_id: '' })}
                >
                  <option value="">Semua jurusan (55 ruang)</option>
                  {jurusanList.map((jurusan) => (
                    <option key={jurusan.id} value={jurusan.id}>
                      {jurusan.nama_singkat}
                    </option>
                  ))}
                </Select>
                <Select
                  label="Gedung"
                  value={filters.gedung_id}
                  onChange={(event) => updateFilter({ gedung_id: event.target.value, ruangan_id: '' })}
                >
                  <option value="">Semua gedung</option>
                  {gedungList.map((gedung) => (
                    <option key={gedung.id} value={gedung.id}>
                      {gedung.nama}
                    </option>
                  ))}
                </Select>
                <Select
                  label="Ruangan"
                  value={filters.ruangan_id}
                  onChange={(event) => updateFilter({ ruangan_id: event.target.value })}
                >
                  <option value="">Semua ruangan</option>
                  {filteredRuanganOptions.map((room) => (
                    <option key={room.id} value={room.id}>
                      {room.nama} ({room.kode})
                    </option>
                  ))}
                </Select>
                <Input
                  label="Kapasitas min."
                  type="number"
                  min={0}
                  placeholder="mis. 40"
                  value={filters.kapasitas_min}
                  onChange={(event) => updateFilter({ kapasitas_min: event.target.value })}
                  style={{ width: 115 }}
                />
                <Button variant="ghost" icon={RotateCcw} onClick={resetFilters}>
                  Reset
                </Button>
              </div>

              {/* Filter Sesi Waktu agar tabel ringkas dan tidak memusingkan */}
              <div className="row-between" style={{ flexWrap: 'wrap', gap: 10 }}>
                <div className="sesi-pills" role="group" aria-label="Filter sesi waktu">
                  {SESI_OPTIONS.map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      className={cn('sesi-pill', filters.sesi === opt.key && 'active')}
                      onClick={() => updateFilter({ sesi: opt.key })}
                    >
                      <span>{opt.label}</span>
                      <span className="mono" style={{ fontSize: 11, opacity: 0.85 }}>
                        {opt.hint}
                      </span>
                    </button>
                  ))}
                </div>
                <div className="cal-legend">
                  <span className="legend-item">
                    <span className="legend-swatch legend-free" /> Kosong
                  </span>
                  <span className="legend-item">
                    <span className="legend-swatch legend-booked" /> Terisi
                  </span>
                  <span className="legend-item">
                    <span className="legend-swatch legend-closed" /> Tutup
                  </span>
                </div>
              </div>
            </div>
          </SectionCard>

          {payload?.periode ? (
            <div className="card" style={{ padding: '14px 20px' }}>
              <div className="row-between" style={{ flexWrap: 'wrap', gap: 12 }}>
                <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}>
                  <span className="stat-icon" style={{ width: 38, height: 38 }}>
                    <CalendarDays size={18} />
                  </span>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 14.5 }}>
                      Setiap Hari {payload.hari_label ?? hariLabelOf(filters.hari_ke)} — Jadwal 1 Semester
                    </div>
                    <div className="muted" style={{ fontSize: 12.5 }}>
                      {payload.periode.nama} • Semester {payload.periode.semester} {payload.periode.tahun_akademik}
                    </div>
                  </div>
                </div>
                <div className="row-wrap" style={{ gap: 8 }}>
                  <Badge tone={payload.periode.status === 'aktif' ? 'success' : 'info'} dot>
                    Periode {payload.periode.status_label}
                  </Badge>
                  <Badge tone="gold">
                    <ShieldCheck size={12} style={{ marginRight: 4 }} />
                    Validator Kuota {payload.periode.persentase_lock}% / Ruang
                  </Badge>
                  {payload.periode.is_priority_cutoff_passed ? (
                    <Badge tone="success">Batas Prioritas Lewat • Terbuka Penuh</Badge>
                  ) : null}
                  <Badge tone="default">{payload.rooms.length} ruangan</Badge>
                </div>
              </div>
            </div>
          ) : null}

          <SectionCard
            title="Jadwal Ruangan"
            subtitle={
              payload
                ? `${payload.rooms.length} ruangan • ${payload.times.length} slot sesi ${filters.sesi}`
                : 'Memuat jadwal…'
            }
          >
            {kalenderQuery.isLoading ? (
              <div className="stack" style={{ gap: 12 }}>
                <Skeleton style={{ height: 42, borderRadius: 12 }} />
                {Array.from({ length: 6 }).map((_, index) => (
                  <Skeleton key={index} style={{ height: 50, borderRadius: 12 }} />
                ))}
              </div>
            ) : kalenderQuery.isError ? (
              <EmptyState
                title="Gagal memuat kalender"
                description="Terjadi kendala saat mengambil data jadwal ruangan."
                action={
                  <Button variant="secondary" onClick={() => kalenderQuery.refetch()}>
                    Coba lagi
                  </Button>
                }
              />
            ) : !payload || !payload.periode ? (
              <EmptyState
                icon={CalendarDays}
                title="Belum ada periode War"
                description="Kalender ruangan akan tersedia setelah Staff Dekanat membuat dan mengaktifkan periode War."
              />
            ) : payload.rooms.length === 0 ? (
              <EmptyState
                icon={MapPin}
                title="Tidak ada ruangan yang cocok"
                description="Ubah filter jurusan, gedung, ruangan, atau kapasitas untuk menampilkan ruangan."
              />
            ) : payload.slots.length === 0 ? (
              <EmptyState
                icon={CalendarDays}
                title="Tidak ada slot pada sesi/tanggal ini"
                description={
                  payload.is_hari_operasional
                    ? 'Slot untuk tanggal ini belum tersedia. Coba pilih tanggal lain dalam rentang berlaku periode.'
                    : 'Tanggal yang dipilih bukan hari operasional periode ini.'
                }
              />
            ) : (
              <>
                {!payload.is_hari_operasional ? (
                  <div style={{ marginBottom: 14 }}>
                    <Alert tone="warning" icon={AlertTriangle}>
                      Tanggal yang dipilih bukan termasuk hari operasional pada periode ini.
                    </Alert>
                  </div>
                ) : null}
                <div className="cal-scroll">
                  <table className="cal-table">
                    <thead>
                      <tr>
                        <th className="cal-corner">Waktu</th>
                        {payload.rooms.map((room) => {
                          const quota = payload.room_quotas?.[String(room.id)] ?? null;
                          const isOwnJurusan = userJurusanId !== '' && String(room.jurusan_id) === userJurusanId;
                          return (
                            <th key={room.id} title={`${room.nama} — ${room.gedung?.nama ?? ''}`}>
                              <div className="cal-room-name">{room.nama}</div>
                              <div className="cal-room-meta">
                                {room.gedung?.kode ?? room.gedung?.nama ?? '-'} • {room.kapasitas} kursi • Lt.{' '}
                                {room.lantai}
                              </div>
                              {quota ? (
                                <div className="row" style={{ gap: 4, flexWrap: 'wrap', marginTop: 4 }}>
                                  {quota.is_open_overflow ? (
                                    <span className="room-quota-pill quota-open">Terbuka Penuh</span>
                                  ) : isOwnJurusan ? (
                                    <span className="room-quota-pill">Jurusan Anda</span>
                                  ) : quota.is_external_full ? (
                                    <span className="room-quota-pill quota-full">
                                      Kuota Luar Penuh ({quota.used_external}/{quota.max_external})
                                    </span>
                                  ) : (
                                    <span className="room-quota-pill">
                                      Luar {quota.used_external}/{quota.max_external}
                                    </span>
                                  )}
                                  {dekanat && payload.periode ? (
                                    <button
                                      type="button"
                                      className="room-quota-pill"
                                      style={{ cursor: 'pointer' }}
                                      title="Atur batas kuota overflow ruangan ini"
                                      onClick={() =>
                                        setOverflowTarget({
                                          room,
                                          quota,
                                          tanggal: payload.tanggal ?? '',
                                          periodeId: payload.periode!.id,
                                        })
                                      }
                                    >
                                      <LockOpen size={10} /> {quota.is_manual_override ? 'Atur' : 'Buka'}
                                    </button>
                                  ) : null}
                                </div>
                              ) : null}
                            </th>
                          );
                        })}
                      </tr>
                    </thead>
                    <tbody>
                      {payload.times.map((time) => (
                        <tr key={time.jam_mulai}>
                          <td className="cal-time-cell">
                            <div className="cal-time">{formatTimeRange(time.jam_mulai, time.jam_selesai)}</div>
                          </td>
                          {payload.rooms.map((room) => {
                            const slot = slotMap.get(`${room.id}|${time.jam_mulai}`);
                            if (!slot) {
                              return (
                                <td key={room.id} className="cal-cell">
                                  <span className="muted" style={{ fontSize: 12, padding: 8, display: 'block' }}>
                                    —
                                  </span>
                                </td>
                              );
                            }
                            const isSelected = selectedIds.has(slot.id);
                            const sub = slotSubLabel(slot);
                            return (
                              <td key={room.id} className="cal-cell">
                                <button
                                  type="button"
                                  className={cn(
                                    'slot-btn',
                                    `slot-${slot.display_status}`,
                                    isSelected && 'slot-selected',
                                  )}
                                  onClick={() => handleSlotClick(slot)}
                                  aria-pressed={isSelected}
                                  aria-label={`${room.nama}, ${time.label}: ${slot.label ?? statusAria[slot.display_status] ?? 'Kosong'}`}
                                  title={
                                    slot.booking
                                      ? slot.booking.nama_kegiatan
                                      : slot.label ?? statusAria[slot.display_status] ?? 'Kosong'
                                  }
                                >
                                  <span className="slot-title">
                                    {isSelected ? (
                                      <span className="row" style={{ gap: 5 }}>
                                        <Check size={13} /> Dipilih
                                      </span>
                                    ) : (
                                      slot.label ?? statusAria[slot.display_status] ?? 'Kosong'
                                    )}
                                  </span>
                                  {sub ? <span className="slot-sub">{sub}</span> : null}
                                </button>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {orderedSelected.length > 0 ? (
              <div className="booking-selection-bar">
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>
                    {orderedSelected.length} slot dipilih
                    {selectedRoom ? ` • ${selectedRoom.nama}` : ''}
                  </div>
                  <div className="muted" style={{ fontSize: 12.5 }}>
                    Setiap {payload?.hari_label ?? hariLabelOf(filters.hari_ke)} (1 Semester) •{' '}
                    {formatTimeRange(
                      orderedSelected[0].jam_mulai,
                      orderedSelected[orderedSelected.length - 1].jam_selesai,
                    )}
                  </div>
                </div>
                <div className="row-wrap" style={{ gap: 8 }}>
                  <Button variant="ghost" size="sm" icon={X} onClick={() => setSelected([])}>
                    Kosongkan
                  </Button>
                  <Button
                    icon={Check}
                    onClick={openBookingFromSelection}
                    disabled={!dekanat && !user?.prodi?.is_war_eligible}
                  >
                    Booking Slot Ini
                  </Button>
                </div>
              </div>
            ) : null}
          </SectionCard>
        </>
      )}

      {!dekanat && user?.prodi && !user.prodi.is_war_eligible ? (
        <Alert tone="warning" icon={AlertTriangle}>
          Program studi Anda tidak terdaftar sebagai prodi peserta War sehingga tidak dapat membuat booking.
        </Alert>
      ) : null}

      {/* Drawer Booking Baru (dipakai baik oleh Grid maupun Quick War) */}
      <BookingDrawer
        draft={bookingDraft}
        onClose={() => setBookingDraft(null)}
        dekanat={dekanat}
        onSuccess={() => {
          setBookingDraft(null);
          setSelected([]);
          invalidateSchedule();
        }}
        onConflict={() => {
          invalidateSchedule();
        }}
      />

      {/* Drawer Detail Slot */}
      <SlideOver
        open={infoSlot !== null}
        onClose={() => setInfoSlot(null)}
        title={infoSlot ? statusAria[infoSlot.display_status] ?? 'Detail Slot' : 'Detail Slot'}
        subtitle={infoSlot ? `Setiap ${infoSlot.hari_label ?? hariLabelOf(filters.hari_ke)}` : undefined}
        footer={
          <Button variant="secondary" onClick={() => setInfoSlot(null)}>
            Tutup
          </Button>
        }
      >
        {infoSlot ? (
          <div className="stack" style={{ gap: 16 }}>
            <Alert
              tone={
                infoSlot.display_status === 'terisi' || infoSlot.display_status === 'terbooking'
                  ? 'danger'
                  : infoSlot.display_status === 'ditutup'
                    ? 'warning'
                    : 'info'
              }
              icon={Info}
            >
              {infoSlot.display_status === 'terisi' || infoSlot.display_status === 'terbooking'
                ? infoSlot.is_masked
                  ? 'Slot ini sudah terisi oleh program studi lain untuk 1 semester. Detail kegiatan tidak ditampilkan untuk menjaga privasi pemesan.'
                  : 'Slot ini sudah terisi untuk 1 semester.'
                : infoSlot.display_status === 'ditutup'
                  ? 'Slot ini ditutup oleh Staff Dekanat dan tidak dapat dipesan.'
                  : 'Slot ini kosong dan dapat dipilih untuk booking.'}
            </Alert>
            <div className="detail-list">
              <div className="detail-row">
                <span className="detail-key">Hari Kuliah</span>
                <span className="detail-val">Setiap {infoSlot.hari_label ?? hariLabelOf(filters.hari_ke)} (1 Semester)</span>
              </div>
              <div className="detail-row">
                <span className="detail-key">Waktu</span>
                <span className="detail-val mono">{formatTimeRange(infoSlot.jam_mulai, infoSlot.jam_selesai)}</span>
              </div>
              <div className="detail-row">
                <span className="detail-key">Status slot</span>
                <span className="detail-val">{statusAria[infoSlot.display_status] ?? 'Kosong'}</span>
              </div>
              {infoSlot.booking ? (
                <div className="detail-row">
                  <span className="detail-key">Kegiatan</span>
                  <span className="detail-val">{infoSlot.booking.nama_kegiatan}</span>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </SlideOver>

      {/* Drawer Detail Booking */}
      <BookingDetailDrawer
        bookingId={detailBookingId}
        onClose={() => setDetailBookingId(null)}
        onMutated={() => invalidateSchedule()}
        onMove={(id) => {
          setDetailBookingId(null);
          navigate(`/app/booking?move=${id}`);
        }}
      />

      {/* Drawer Kelola Slot (Dekanat — hanya buka/tutup slot) */}
      <ManageSlotDrawer
        slot={manageSlot}
        onClose={() => setManageSlot(null)}
        onSuccess={() => {
          setManageSlot(null);
          invalidateSchedule();
        }}
      />

      {/* Drawer Buka/Tutup Overflow Kuota 50% (Dekanat) */}
      <RoomOverflowDrawer
        target={overflowTarget}
        onClose={() => setOverflowTarget(null)}
        onSuccess={() => {
          setOverflowTarget(null);
          invalidateSchedule();
        }}
      />
    </div>
  );
}

/* --------------------------- Booking baru drawer -------------------------- */

function BookingDrawer({
  draft,
  onClose,
  dekanat,
  onSuccess,
  onConflict,
}: {
  draft: BookingDraft | null;
  onClose: () => void;
  dekanat: boolean;
  onSuccess: () => void;
  onConflict: () => void;
}) {
  const open = draft !== null;
  const [prodiId, setProdiId] = useState('');
  const [namaKegiatan, setNamaKegiatan] = useState('');
  const [namaDosen, setNamaDosen] = useState('');
  const [keterangan, setKeterangan] = useState('');
  const [error, setError] = useState<string | null>(null);
  const toast = useToastStore();

  const { data: prodiList = [] } = useQuery({
    queryKey: ['prodi', 'options'],
    queryFn: async () => ((await api.get('/prodi')).data.data ?? []) as Prodi[],
    enabled: dekanat && open,
  });

  const sortedProdi = useMemo(
    () =>
      [...prodiList].sort((a, b) => {
        const order = ['D3', 'D4', 'S1', 'S2', 'S3', 'Profesi'];
        return (
          order.indexOf(a.jenjang) - order.indexOf(b.jenjang) ||
          a.nama.localeCompare(b.nama, 'id') ||
          a.kode.localeCompare(b.kode)
        );
      }),
    [prodiList],
  );

  useEffect(() => {
    if (open) {
      setProdiId('');
      setNamaKegiatan('');
      setNamaDosen('');
      setKeterangan('');
      setError(null);
    }
  }, [open]);

  const mutation = useMutation({
    mutationFn: async () => {
      if (!draft) throw new Error('Draft booking kosong.');
      const res = await api.post('/booking', {
        room_slot_ids: draft.slotIds,
        prodi_id: dekanat && prodiId ? Number(prodiId) : undefined,
        nama_kegiatan: namaKegiatan.trim(),
        nama_dosen: namaDosen.trim() || null,
        keterangan: keterangan.trim() || null,
      });
      return res.data.data as Booking;
    },
    onSuccess: (booking) => {
      toast.success(
        'Jadwal 1 semester berhasil dikunci.',
        `${booking.nama_kegiatan} • Setiap ${booking.hari_label ?? draft?.hariLabel ?? 'Senin'}`,
      );
      onSuccess();
    },
    onError: (err) => {
      const parsed = parseApiError(err);
      setError(parsed.message);
      if (parsed.code === 'SLOT_TAKEN' || parsed.code === 'QUOTA_EXTERNAL_EXCEEDED') {
        onConflict();
      }
    },
  });

  const submit = () => {
    setError(null);
    if (dekanat && !prodiId) {
      setError('Program studi wajib dipilih untuk booking oleh Dekanat.');
      return;
    }
    if (!namaKegiatan.trim()) {
      setError('Nama kegiatan wajib diisi.');
      return;
    }
    mutation.mutate();
  };

  return (
    <SlideOver
      open={open}
      onClose={() => {
        if (!mutation.isPending) onClose();
      }}
      title="Ajukan Booking Ruangan"
      subtitle="Validator akan memeriksa ketersediaan slot dan kuota 50% ruangan secara otomatis."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={mutation.isPending}>
            Batal
          </Button>
          <Button onClick={submit} loading={mutation.isPending} icon={Check}>
            Konfirmasi Booking
          </Button>
        </>
      }
    >
      <div className="stack" style={{ gap: 16 }}>
        {error ? (
          <Alert tone="danger" icon={AlertTriangle}>
            {error}
          </Alert>
        ) : null}

        <div
          style={{
            padding: '14px 16px',
            borderRadius: 16,
            border: '1px solid var(--border)',
            background: 'var(--surface-subtle)',
          }}
        >
          <div style={{ fontWeight: 700, marginBottom: 8 }}>Ringkasan Slot</div>
          <div className="detail-list">
            <div className="detail-row">
              <span className="detail-key">Ruangan</span>
              <span className="detail-val">{draft?.roomName || '-'}</span>
            </div>
            <div className="detail-row">
              <span className="detail-key">Hari Kuliah</span>
              <span className="detail-val">{draft ? `Setiap ${draft.hariLabel} (1 Semester)` : '-'}</span>
            </div>
            <div className="detail-row">
              <span className="detail-key">Waktu</span>
              <span className="detail-val mono">
                {draft ? `${draft.jamMulai}–${draft.jamSelesai}` : '-'}
              </span>
            </div>
            <div className="detail-row">
              <span className="detail-key">Durasi</span>
              <span className="detail-val">
                {draft ? `${draft.jumlahSlot} SKS (${draft.jumlahSlot * 50} menit)` : '-'}
              </span>
            </div>
          </div>
        </div>

        {dekanat ? (
          <Select
            label="Program Studi"
            required
            value={prodiId}
            onChange={(event) => setProdiId(event.target.value)}
            hint="Booking oleh Dekanat otomatis ditandai sebagai override dan tidak terkena batas kuota 50%."
          >
            <option value="">Pilih program studi…</option>
            {sortedProdi.map((prodi) => (
              <option key={prodi.id} value={prodi.id}>
                {prodi.jenjang === 'Profesi' ? prodi.nama : `${prodi.jenjang} ${prodi.nama}`}
                {prodi.is_war_eligible ? '' : ' (tidak ikut War)'}
              </option>
            ))}
          </Select>
        ) : null}

        <Input
          label="Mata Kuliah / Nama Kegiatan"
          required
          placeholder="Contoh: Kuliah Teknik Digital"
          value={namaKegiatan}
          onChange={(event) => setNamaKegiatan(event.target.value)}
          maxLength={255}
          autoFocus={!dekanat}
        />
        <Input
          label="Nama Dosen / Pengampu"
          placeholder="Contoh: Dr. Ir. Ahmad Fauzi, M.T."
          value={namaDosen}
          onChange={(event) => setNamaDosen(event.target.value)}
          maxLength={255}
          hint="Tulis nama dosen atau tim pengampu (pisahkan dengan koma / garis miring jika lebih dari satu)."
        />
        <Textarea
          label="Keterangan (opsional)"
          placeholder="Tambahkan informasi pendukung seperti kelas (A/B) atau jumlah mahasiswa."
          value={keterangan}
          onChange={(event) => setKeterangan(event.target.value)}
          maxLength={2000}
        />
      </div>
    </SlideOver>
  );
}

/* ---------------------------- Manage slot drawer -------------------------- */

function ManageSlotDrawer({
  slot,
  onClose,
  onSuccess,
}: {
  slot: RoomSlot | null;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [status, setStatus] = useState<'tersedia' | 'ditutup'>('tersedia');
  const [error, setError] = useState<string | null>(null);
  const toast = useToastStore();

  useEffect(() => {
    if (slot) {
      setStatus(slot.status === 'ditutup' ? 'ditutup' : 'tersedia');
      setError(null);
    }
  }, [slot]);

  const mutation = useMutation({
    mutationFn: async () => {
      if (!slot) return;
      await api.patch(`/room-slots/${slot.id}`, { status });
    },
    onSuccess: () => {
      toast.success('Status slot berhasil diperbarui.');
      onSuccess();
    },
    onError: (err) => setError(parseApiError(err).message),
  });

  return (
    <SlideOver
      open={slot !== null}
      onClose={() => {
        if (!mutation.isPending) onClose();
      }}
      title="Kelola Status Slot"
      subtitle={slot ? `Setiap ${slot.hari_label ?? 'Senin'} • ${formatTimeRange(slot.jam_mulai, slot.jam_selesai)}` : undefined}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={mutation.isPending}>
            Batal
          </Button>
          <Button onClick={() => mutation.mutate()} loading={mutation.isPending} icon={Check}>
            Simpan Perubahan
          </Button>
        </>
      }
    >
      {slot ? (
        <div className="stack" style={{ gap: 16 }}>
          {error ? (
            <Alert tone="danger" icon={AlertTriangle}>
              {error}
            </Alert>
          ) : null}
          <Alert tone="info" icon={Layers}>
            Tutup slot bila ruangan sedang dalam perawatan atau dipakai keperluan khusus. Perubahan tercatat pada log
            aktivitas.
          </Alert>
          <Select
            label="Status Slot"
            value={status}
            onChange={(event) => setStatus(event.target.value as 'tersedia' | 'ditutup')}
          >
            <option value="tersedia">Kosong (dapat dipesan)</option>
            <option value="ditutup">Ditutup (tidak dapat dipesan)</option>
          </Select>
        </div>
      ) : null}
    </SlideOver>
  );
}

/* ------------------------- Room Overflow Quota Drawer --------------------- */

function RoomOverflowDrawer({
  target,
  onClose,
  onSuccess,
}: {
  target: {
    room: Ruangan;
    quota: RoomQuotaInfo | null;
    tanggal: string;
    periodeId: number;
  } | null;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [isOpenOverflow, setIsOpenOverflow] = useState(true);
  const [scopeSemuaTanggal, setScopeSemuaTanggal] = useState(false);
  const [alasan, setAlasan] = useState('');
  const [error, setError] = useState<string | null>(null);
  const toast = useToastStore();

  useEffect(() => {
    if (target) {
      setIsOpenOverflow(!target.quota?.is_manual_override);
      setScopeSemuaTanggal(false);
      setAlasan('');
      setError(null);
    }
  }, [target]);

  const mutation = useMutation({
    mutationFn: async () => {
      if (!target) return;
      const res = await api.post(`/ruangan/${target.room.id}/open-overflow`, {
        periode_war_id: target.periodeId,
        tanggal: scopeSemuaTanggal ? null : target.tanggal,
        is_open_overflow: isOpenOverflow,
        alasan: alasan.trim(),
      });
      return res.data.message as string;
    },
    onSuccess: (msg) => {
      toast.success(msg || 'Pengaturan kuota ruangan berhasil disimpan.');
      onSuccess();
    },
    onError: (err) => setError(parseApiError(err).message),
  });

  const submit = () => {
    setError(null);
    if (!alasan.trim()) {
      setError('Alasan perubahan kuota wajib diisi untuk pencatatan audit log.');
      return;
    }
    mutation.mutate();
  };

  return (
    <SlideOver
      open={target !== null}
      onClose={() => {
        if (!mutation.isPending) onClose();
      }}
      title="Atur Kuota Prodi Luar"
      subtitle={target ? `${target.room.nama} • Kuota Harian Semester` : undefined}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={mutation.isPending}>
            Batal
          </Button>
          <Button onClick={submit} loading={mutation.isPending} icon={Check}>
            Simpan Pengaturan
          </Button>
        </>
      }
    >
      {target ? (
        <div className="stack" style={{ gap: 16 }}>
          {error ? (
            <Alert tone="danger" icon={AlertTriangle}>
              {error}
            </Alert>
          ) : null}
          <Alert tone="info" icon={LockOpen}>
            Gunakan fitur ini bila jurusan pemilik ruangan tidak membutuhkan seluruh jatah 50%-nya, sehingga sisa slot
            kosong dapat dibuka penuh untuk prodi lintas jurusan.
          </Alert>
          <Select
            label="Mode Kuota Prodi Luar"
            value={isOpenOverflow ? 'open' : 'normal'}
            onChange={(e) => setIsOpenOverflow(e.target.value === 'open')}
          >
            <option value="open">Buka Penuh (izinkan prodi luar melebihi 50%)</option>
            <option value="normal">Normal (batasi prodi luar maksimal 50%)</option>
          </Select>
          <Select
            label="Cakupan Tanggal"
            value={scopeSemuaTanggal ? 'all' : 'day'}
            onChange={(e) => setScopeSemuaTanggal(e.target.value === 'all')}
          >
            <option value="day">Hanya hari terpilih</option>
            <option value="all">Seluruh hari pada periode aktif ini</option>
          </Select>
          <Textarea
            label="Alasan (wajib)"
            required
            placeholder="Contoh: Jurusan pemilik sudah mencukupi kebutuhan jadwal di ruangan ini."
            value={alasan}
            onChange={(e) => setAlasan(e.target.value)}
            maxLength={500}
          />
        </div>
      ) : null}
    </SlideOver>
  );
}
