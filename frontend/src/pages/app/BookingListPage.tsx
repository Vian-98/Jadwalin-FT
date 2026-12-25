import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeftRight,
  CalendarDays,
  Download,
  Eye,
  FileText,
  History,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { api, parseApiError } from '@/lib/api';
import type {
  Booking,
  Gedung,
  KalenderPayload,
  PaginationMeta,
  Prodi,
  Ruangan,
  SesiSlot,
} from '@/lib/types';
import {
  Alert,
  Badge,
  BookingStatusBadge,
  Button,
  EmptyState,
  Input,
  Pagination,
  SectionCard,
  Select,
  Skeleton,
  SlideOver,
  TableSkeleton,
  Textarea,
  cn,
} from '@/components/ui';
import BookingDetailDrawer from '@/components/BookingDetailDrawer';
import { lokasiRuangan } from '@/components/RoomDetail';
import SesiCell from '@/components/SesiCell';
import { useDebounced } from '@/lib/useDebounced';
import { useAuthStore, isDekanat } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { formatDate, formatDateLong, formatTimeRange, todayInput } from '@/lib/format';

interface ListFilters {
  search: string;
  status: string;
  tanggal_mulai: string;
  tanggal_selesai: string;
  gedung_id: string;
  prodi_id: string;
}

const initialFilters: ListFilters = {
  search: '',
  status: '',
  tanggal_mulai: '',
  tanggal_selesai: '',
  gedung_id: '',
  prodi_id: '',
};

export default function BookingListPage() {
  const user = useAuthStore((state) => state.user);
  const dekanat = isDekanat(user);
  const toast = useToastStore();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const [filters, setFilters] = useState<ListFilters>(initialFilters);
  const [page, setPage] = useState(1);
  const [detailId, setDetailId] = useState<number | null>(null);
  const debouncedSearch = useDebounced(filters.search, 350);

  const moveId = searchParams.get('move') ? Number(searchParams.get('move')) : null;

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, filters.status, filters.tanggal_mulai, filters.tanggal_selesai, filters.gedung_id, filters.prodi_id]);

  const params = useMemo(() => {
    const query: Record<string, string | number> = { page, per_page: 15 };
    if (debouncedSearch.trim()) query.search = debouncedSearch.trim();
    if (filters.status) query.status = filters.status;
    if (filters.tanggal_mulai) query.tanggal_mulai = filters.tanggal_mulai;
    if (filters.tanggal_selesai) query.tanggal_selesai = filters.tanggal_selesai;
    if (filters.gedung_id) query.gedung_id = filters.gedung_id;
    if (filters.prodi_id) query.prodi_id = filters.prodi_id;
    return query;
  }, [page, debouncedSearch, filters]);

  const listQuery = useQuery({
    queryKey: ['booking', 'list', params],
    queryFn: async () => {
      const res = await api.get('/booking', { params });
      return {
        items: (res.data.data ?? []) as Booking[],
        meta: (res.data.meta ?? null) as PaginationMeta | null,
      };
    },
    placeholderData: (previous) => previous,
  });

  const { data: gedungList = [] } = useQuery({
    queryKey: ['gedung'],
    queryFn: async () => (await api.get('/gedung')).data.data as Gedung[],
    enabled: dekanat,
  });

  const { data: prodiList = [] } = useQuery({
    queryKey: ['prodi', 'all'],
    queryFn: async () => (await api.get('/prodi')).data.data as Prodi[],
    enabled: dekanat,
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['booking'] });
    queryClient.invalidateQueries({ queryKey: ['kalender'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
    queryClient.invalidateQueries({ queryKey: ['laporan'] });
  };

  const closeMove = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('move');
    setSearchParams(next, { replace: true });
  };

  const items = listQuery.data?.items ?? [];
  const meta = listQuery.data?.meta ?? null;
  const hasActiveFilters = Object.values(filters).some((value) => value !== '');
  const [exporting, setExporting] = useState<'csv' | 'pdf' | null>(null);

  const handleExport = async (format: 'csv' | 'pdf') => {
    setExporting(format);
    try {
      const exportParams: Record<string, string> = { format };
      if (filters.search) exportParams.search = filters.search;
      if (filters.status) exportParams.status = filters.status;
      if (filters.gedung_id) exportParams.gedung_id = filters.gedung_id;
      if (filters.prodi_id) exportParams.prodi_id = filters.prodi_id;
      const res = await api.get('/booking/export', { params: exportParams, responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.download = `jadwal-kuliah-ft.${format}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success(`Jadwal berhasil diekspor ke ${format.toUpperCase()}.`);
    } catch (err) {
      toast.error('Gagal mengekspor jadwal', parseApiError(err).message);
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">{dekanat ? 'Semua Jadwal & Booking' : 'Jadwal & Booking Saya'}</h1>
          <p className="page-desc">
            {dekanat
              ? 'Kelola seluruh jadwal 1 semester: lihat detail, pindah jadwal, batalkan dengan alasan, atau ekspor ke CSV/PDF.'
              : 'Lihat jadwal tetap 1 semester prodi Anda, pindah ke ruangan kosong lain, atau ekspor jadwal ke CSV/PDF.'}
          </p>
        </div>
        <div className="page-actions">
          <Button
            variant="secondary"
            size="sm"
            icon={Download}
            loading={exporting === 'csv'}
            onClick={() => handleExport('csv')}
          >
            Ekspor CSV
          </Button>
          <Button
            variant="secondary"
            size="sm"
            icon={FileText}
            loading={exporting === 'pdf'}
            onClick={() => handleExport('pdf')}
          >
            Ekspor PDF
          </Button>
          <Link to="/app/kalender" className="btn btn-primary btn-sm">
            <CalendarDays size={15} /> Buat Booking Baru
          </Link>
        </div>
      </div>

      <SectionCard>
        <div className="toolbar" style={{ marginBottom: 0 }}>
          <Input
            fieldClassName="field-search"
            icon={Search}
            placeholder="Cari nama kegiatan…"
            value={filters.search}
            onChange={(event) => setFilters({ ...filters, search: event.target.value })}
            aria-label="Cari nama kegiatan"
            action={
              filters.search ? (
                <button type="button" onClick={() => setFilters({ ...filters, search: '' })} aria-label="Hapus pencarian">
                  ×
                </button>
              ) : undefined
            }
          />
          <Select
            label="Status"
            value={filters.status}
            onChange={(event) => setFilters({ ...filters, status: event.target.value })}
          >
            <option value="">Semua status</option>
            <option value="confirmed">Terkonfirmasi</option>
            <option value="cancelled_by_prodi">Dibatalkan Prodi</option>
            <option value="cancelled_by_dekanat">Dibatalkan Dekanat</option>
          </Select>
          <Input
            label="Tanggal mulai"
            type="date"
            value={filters.tanggal_mulai}
            onChange={(event) => setFilters({ ...filters, tanggal_mulai: event.target.value })}
          />
          <Input
            label="Tanggal selesai"
            type="date"
            value={filters.tanggal_selesai}
            onChange={(event) => setFilters({ ...filters, tanggal_selesai: event.target.value })}
          />
          {dekanat ? (
            <>
              <Select
                label="Gedung"
                value={filters.gedung_id}
                onChange={(event) => setFilters({ ...filters, gedung_id: event.target.value })}
              >
                <option value="">Semua gedung</option>
                {gedungList.map((gedung) => (
                  <option key={gedung.id} value={gedung.id}>
                    {gedung.nama}
                  </option>
                ))}
              </Select>
              <Select
                label="Program Studi"
                value={filters.prodi_id}
                onChange={(event) => setFilters({ ...filters, prodi_id: event.target.value })}
              >
                <option value="">Semua prodi</option>
                {prodiList
                  .filter((prodi) => prodi.is_war_eligible)
                  .map((prodi) => (
                    <option key={prodi.id} value={prodi.id}>
                      {prodi.jenjang} {prodi.nama}
                    </option>
                  ))}
              </Select>
            </>
          ) : null}
          <Button
            variant="ghost"
            icon={RotateCcw}
            onClick={() => {
              setFilters(initialFilters);
              setPage(1);
            }}
            disabled={!hasActiveFilters}
          >
            Reset
          </Button>
        </div>
      </SectionCard>

      <SectionCard
        title="Daftar Booking"
        subtitle={meta ? `${meta.total} booking ditemukan` : 'Memuat data booking…'}
        noPad
      >
        {listQuery.isLoading ? (
          <div className="card-pad">
            <TableSkeleton rows={6} cols={5} />
          </div>
        ) : listQuery.isError ? (
          <EmptyState
            title="Gagal memuat booking"
            description="Data booking tidak dapat diambil saat ini."
            action={
              <Button variant="secondary" onClick={() => listQuery.refetch()}>
                Coba lagi
              </Button>
            }
          />
        ) : items.length === 0 ? (
          <EmptyState
            icon={History}
            title={hasActiveFilters ? 'Tidak ada booking yang cocok' : 'Belum ada booking'}
            description={
              hasActiveFilters
                ? 'Coba ubah atau reset filter untuk melihat booking lainnya.'
                : dekanat
                  ? 'Belum ada program studi yang membuat booking pada sistem.'
                  : 'Program studi Anda belum membuat booking ruangan. Mulai dengan memilih sesi di kalender ruangan.'
            }
            action={
              !hasActiveFilters ? (
                <Link to="/app/kalender" className="btn btn-soft btn-sm">
                  <CalendarDays size={15} /> Buka Kalender Ruangan
                </Link>
              ) : (
                <Button variant="secondary" size="sm" onClick={() => setFilters(initialFilters)}>
                  Reset filter
                </Button>
              )
            }
          />
        ) : (
          <>
            <div className="table-wrap table-cards" style={{ border: 0, borderRadius: 0 }}>
              <table className="data-table" style={{ minWidth: 900 }}>
                <thead>
                  <tr>
                    <th>Kegiatan</th>
                    <th>Ruangan</th>
                    {dekanat ? <th>Program Studi</th> : null}
                    <th>Waktu</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((booking) => (
                    <tr key={booking.id}>
                      <td data-label="Kegiatan">
                        <button
                          type="button"
                          className="cell-primary"
                          onClick={() => setDetailId(booking.id)}
                          style={{ background: 'none', border: 0, padding: 0, textAlign: 'left', cursor: 'pointer' }}
                        >
                          {booking.nama_kegiatan}
                        </button>
                        {booking.nama_dosen ? (
                          <div className="cell-sub" style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>
                            Dosen: {booking.nama_dosen}
                          </div>
                        ) : null}
                        {booking.keterangan ? <div className="cell-sub">{booking.keterangan}</div> : null}
                        {booking.is_dekanat_override ? (
                          <div style={{ marginTop: 5 }}>
                            <Badge tone="warning">Override Dekanat</Badge>
                          </div>
                        ) : null}
                      </td>
                      <td data-label="Ruangan">
                        <div className="cell-primary">{booking.ruangan?.nama ?? '-'}</div>
                        <div className="cell-sub">
                          {booking.ruangan?.gedung?.nama ?? '-'} • {booking.ruangan?.kode ?? '-'}
                        </div>
                      </td>
                      {dekanat ? (
                        <td data-label="Program Studi">
                          <div className="cell-primary">
                            {booking.prodi ? `${booking.prodi.jenjang} ${booking.prodi.nama}` : '-'}
                          </div>
                          <div className="cell-sub">{booking.prodi?.jurusan?.nama ?? '-'}</div>
                        </td>
                      ) : null}
                      <td data-label="Waktu">
                        <div className="cell-primary">
                          Setiap {booking.hari_label ?? formatDate(booking.tanggal, 'EEEE')}
                        </div>
                        <div className="cell-sub mono">
                          {formatTimeRange(booking.jam_mulai, booking.jam_selesai)} • {booking.jumlah_slot} SKS
                          {booking.jumlah_mahasiswa ? ` • ${booking.jumlah_mahasiswa} mhs` : ''}
                        </div>
                      </td>
                      <td data-label="Status">
                        <BookingStatusBadge status={booking.status} label={booking.status_label} />
                      </td>
                      <td data-label="">
                        <div className="table-actions">
                          <Button
                            variant="secondary"
                            size="sm"
                            className="btn-icon"
                            icon={Eye}
                            title="Lihat detail booking"
                            aria-label={`Lihat detail ${booking.nama_kegiatan}`}
                            onClick={() => setDetailId(booking.id)}
                          />
                          {booking.status === 'confirmed' ? (
                            <Button
                              variant="soft"
                              size="sm"
                              className="btn-icon"
                              icon={ArrowLeftRight}
                              title={dekanat ? 'Pindah jadwal (override)' : 'Pindah jadwal'}
                              aria-label={`Pindah jadwal ${booking.nama_kegiatan}`}
                              onClick={() => {
                                const next = new URLSearchParams(searchParams);
                                next.set('move', String(booking.id));
                                setSearchParams(next, { replace: true });
                              }}
                            />
                          ) : null}
                          {booking.status === 'confirmed' ? (
                            <Button
                              variant="outline-danger"
                              size="sm"
                              className="btn-icon"
                              icon={Trash2}
                              title={dekanat ? 'Batalkan booking (wajib alasan)' : 'Batalkan booking'}
                              aria-label={`Batalkan ${booking.nama_kegiatan}`}
                              onClick={() => setDetailId(booking.id)}
                            />
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="card-pad" style={{ paddingTop: 4 }}>
              <Pagination meta={meta} onPageChange={setPage} />
            </div>
          </>
        )}
      </SectionCard>

      <BookingDetailDrawer
        bookingId={detailId}
        onClose={() => setDetailId(null)}
        onMutated={invalidate}
        onMove={(id) => {
          setDetailId(null);
          const next = new URLSearchParams(searchParams);
          next.set('move', String(id));
          setSearchParams(next, { replace: true });
        }}
      />

      <OverrideMoveDrawer
        bookingId={moveId}
        dekanat={dekanat}
        onClose={closeMove}
        onSuccess={() => {
          toast.success('Jadwal berhasil dipindahkan ke sesi baru.');
          invalidate();
          closeMove();
        }}
      />
    </div>
  );
}

/* --------------------------- Override / Prodi move drawer -------------------------- */

function OverrideMoveDrawer({
  bookingId,
  dekanat,
  onClose,
  onSuccess,
}: {
  bookingId: number | null;
  dekanat: boolean;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [ruanganId, setRuanganId] = useState('');
  const [hariKe, setHariKe] = useState<number>(1);
  const [alasan, setAlasan] = useState('');
  const [selected, setSelected] = useState<SesiSlot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const toast = useToastStore();

  const bookingQuery = useQuery({
    queryKey: ['booking', 'move-target', bookingId],
    enabled: bookingId !== null,
    queryFn: async () => (await api.get(`/booking/${bookingId}`)).data.data as Booking,
  });
  const booking = bookingQuery.data;

  useEffect(() => {
    if (bookingId === null) return;
    setError(null);
    setAlasan('');
    setSelected(null);
  }, [bookingId]);

  useEffect(() => {
    if (booking && booking.id === bookingId) {
      setRuanganId(String(booking.ruangan_id));
      setHariKe(booking.hari_ke ?? 1);
    }
  }, [booking?.id, bookingId]);

  const { data: ruanganList = [] } = useQuery({
    queryKey: ['ruangan', 'options'],
    queryFn: async () =>
      ((await api.get('/ruangan', { params: { per_page: 100, is_active: 1 } })).data.data ?? []) as Ruangan[],
  });

  const kalenderQuery = useQuery({
    queryKey: ['kalender', 'override-move', ruanganId, hariKe],
    enabled: bookingId !== null && ruanganId !== '',
    queryFn: async () =>
      (
        await api.get('/kalender', {
          params: { hari_ke: hariKe, ruangan_id: ruanganId, sesi: 'semua' },
        })
      ).data.data as KalenderPayload,
  });

  useEffect(() => {
    setSelected(null);
  }, [ruanganId, hariKe]);

  const mutation = useMutation({
    mutationFn: async () => {
      if (bookingId === null) return;
      if (dekanat) {
        await api.post(`/booking/${bookingId}/override-pindah`, {
          room_slot_ids: selected?.slot_ids,
          alasan: alasan.trim(),
        });
      } else {
        await api.post(`/booking/${bookingId}/pindah`, {
          room_slot_ids: selected?.slot_ids,
        });
      }
    },
    onSuccess,
    onError: (err) => setError(parseApiError(err).message),
  });

  const submit = () => {
    setError(null);
    if (!selected) {
      setError('Pilih sesi tujuan yang masih kosong.');
      return;
    }
    if (dekanat && !alasan.trim()) {
      setError('Alasan override wajib diisi.');
      return;
    }
    mutation.mutate();
  };

  const payload = kalenderQuery.data;
  return (
    <SlideOver
      open={bookingId !== null}
      onClose={() => {
        if (!mutation.isPending) onClose();
      }}
      title="Pindahkan jadwal"
      subtitle={
        booking
          ? booking.nama_kegiatan
          : 'Memuat data booking…'
      }
      wide
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={mutation.isPending}>
            Batal
          </Button>
          <Button onClick={submit} loading={mutation.isPending} icon={ArrowLeftRight} disabled={!booking}>
            Pindahkan Booking
          </Button>
        </>
      }
    >
      {bookingQuery.isLoading ? (
        <div className="stack" style={{ gap: 12 }}>
          <Skeleton style={{ height: 78, borderRadius: 16 }} />
          <Skeleton style={{ height: 260, borderRadius: 16 }} />
        </div>
      ) : bookingQuery.isError || !booking ? (
        <EmptyState title="Booking tidak ditemukan" description="Data booking tidak dapat dimuat." />
      ) : (
        <div className="stack" style={{ gap: 16 }}>
          {error ? (
            <Alert tone="danger" icon={AlertTriangle}>
              {error}
            </Alert>
          ) : null}

          <div
            style={{
              padding: '13px 15px',
              borderRadius: 15,
              border: '1px solid var(--border)',
              background: 'var(--surface-subtle)',
            }}
          >
            <div className="muted" style={{ fontSize: 13, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Jadwal saat ini
            </div>
            <div style={{ fontWeight: 700, marginTop: 4 }}>
              {booking.ruangan?.nama ?? '-'} — {lokasiRuangan(booking.ruangan)}
            </div>
            <div className="muted" style={{ fontSize: 14, marginTop: 2 }}>
              Setiap {booking.hari_label ?? 'Senin'} (1 Semester) • {formatTimeRange(booking.jam_mulai, booking.jam_selesai)} (
              {booking.jumlah_slot} SKS)
            </div>
          </div>

          <div className="form-grid">
            <Select
              label="Ruangan tujuan"
              value={ruanganId}
              onChange={(event) => setRuanganId(event.target.value)}
            >
              <option value="">Pilih ruangan</option>
              {ruanganList.map((room) => (
                <option key={room.id} value={room.id}>
                  {room.nama} — {lokasiRuangan(room)} ({room.kapasitas} kursi)
                </option>
              ))}
            </Select>
            <Select
              label="Hari tujuan"
              value={String(hariKe)}
              onChange={(event) => setHariKe(Number(event.target.value))}
            >
              <option value="1">Senin</option>
              <option value="2">Selasa</option>
              <option value="3">Rabu</option>
              <option value="4">Kamis</option>
              <option value="5">Jumat</option>
              <option value="6">Sabtu</option>
            </Select>
          </div>

          {kalenderQuery.isLoading ? (
            <div className="stack" style={{ gap: 8 }}>
              {Array.from({ length: 6 }).map((_, index) => (
                <Skeleton key={index} style={{ height: 46, borderRadius: 12 }} />
              ))}
            </div>
          ) : kalenderQuery.isError ? (
            <Alert tone="danger" icon={AlertTriangle}>
              Gagal memuat sesi tujuan. Coba pilih ruangan atau hari lain.
            </Alert>
          ) : !payload || !payload.periode ? (
            <Alert tone="warning" icon={AlertTriangle}>
              Belum ada periode War. Sesi tujuan belum dapat dipilih.
            </Alert>
          ) : payload.slots.length === 0 ? (
            <Alert tone="warning" icon={AlertTriangle}>
              Tidak ada sesi untuk ruangan dan hari ini. Pilih hari lain.
            </Alert>
          ) : (
            <div>
              <div className="field-label" style={{ marginBottom: 10 }}>Pilih sesi tujuan</div>
              <div className="sesi-pick">
                {payload.slots.map((slot) => (
                  <SesiCell
                    key={slot.id}
                    slot={slot}
                    selected={selected?.id === slot.id}
                    disabled={slot.status !== 'tersedia'}
                    onClick={() => setSelected(slot)}
                  />
                ))}
              </div>
            </div>
          )}

          {dekanat ? (
            <Textarea
              label="Alasan override"
              required
              placeholder="Contoh: penyesuaian jadwal ujian atau kegiatan fakultas…"
              value={alasan}
              onChange={(event) => setAlasan(event.target.value)}
              maxLength={2000}
            />
          ) : null}
          <p className="muted" style={{ fontSize: 13 }}>
            Sesi lama kembali kosong setelah pemindahan berhasil.
          </p>
        </div>
      )}
    </SlideOver>
  );
}
