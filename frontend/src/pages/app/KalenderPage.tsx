import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CalendarX2, Check, Info, Lock, MapPin, RotateCcw, Users } from 'lucide-react';
import { api, parseApiError } from '@/lib/api';
import type { Booking, Gedung, KalenderPayload, Prodi, Ruangan, SesiSlot } from '@/lib/types';
import {
  Alert,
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
import BookingDetailDrawer from '@/components/BookingDetailDrawer';
import RoomDetail, { lokasiRuangan } from '@/components/RoomDetail';
import Geser from '@/components/Geser';
import SesiCell from '@/components/SesiCell';
import { isDekanat, useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { useDebounced } from '@/lib/useDebounced';

const HARI = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

const initialFilters = { gedung_id: '', ruangan_id: '', jumlah_mahasiswa: '' };

interface Draft {
  room: Ruangan;
  slot: SesiSlot;
}

export default function KalenderPage() {
  const dekanat = isDekanat(useAuthStore((state) => state.user));
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [hariKe, setHariKe] = useState(1);
  const [filters, setFilters] = useState(initialFilters);
  const [manageMode, setManageMode] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [managing, setManaging] = useState<Draft | null>(null);
  const [roomDetail, setRoomDetail] = useState<Ruangan | null>(null);
  const [bookingId, setBookingId] = useState<number | null>(null);
  const jumlah = useDebounced(filters.jumlah_mahasiswa);

  const { data: gedungList = [] } = useQuery({
    queryKey: ['gedung'],
    queryFn: async () => (await api.get('/gedung')).data.data as Gedung[],
  });
  const { data: ruanganList = [] } = useQuery({
    queryKey: ['ruangan', 'options'],
    queryFn: async () =>
      ((await api.get('/ruangan', { params: { per_page: 100, is_active: 1 } })).data.data ?? []) as Ruangan[],
  });

  const params = {
    hari_ke: hariKe,
    gedung_id: filters.gedung_id || undefined,
    ruangan_id: filters.ruangan_id || undefined,
    jumlah_mahasiswa: Number(jumlah) > 0 ? Number(jumlah) : undefined,
  };
  const kalender = useQuery({
    queryKey: ['kalender', params],
    queryFn: async () => (await api.get('/kalender', { params })).data.data as KalenderPayload,
    placeholderData: (previous) => previous,
  });
  const payload = kalender.data;
  const sesiList = payload?.times ?? [];

  const cells = useMemo(
    () => new Map(payload?.slots.map((slot) => [`${slot.ruangan_id}|${slot.jam_mulai}`, slot])),
    [payload?.slots],
  );

  const refresh = () => {
    for (const key of ['kalender', 'booking', 'dashboard', 'notifications', 'laporan']) {
      queryClient.invalidateQueries({ queryKey: [key] });
    }
  };

  const openCell = (room: Ruangan, slot: SesiSlot) => {
    if (slot.status === 'terbooking') {
      if (slot.booking && (dekanat || slot.booking.milik_sendiri)) setBookingId(slot.booking.booking_id);
    } else if (manageMode) {
      setManaging({ room, slot });
    } else if (slot.can_book) {
      setDraft({ room, slot });
    }
  };

  const isClickable = (slot?: SesiSlot) =>
    !!slot &&
    (slot.status === 'terbooking' ? !!slot.booking && (dekanat || slot.booking.milik_sendiri) : manageMode || slot.can_book);

  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Kalender Ruangan</h1>
          <p className="page-desc">
            Pilih sesi kosong untuk memesan. Jadwal berlaku setiap minggu selama satu semester.
          </p>
        </div>
        {dekanat ? (
          <Button variant={manageMode ? 'primary' : 'secondary'} icon={Lock} onClick={() => setManageMode(!manageMode)}>
            {manageMode ? 'Selesai mengatur' : 'Buka/tutup sesi'}
          </Button>
        ) : null}
      </div>

      <SectionCard>
        <div className="stack" style={{ gap: 18 }}>
          <Geser className="hari-pills" role="group" aria-label="Pilih hari">
            {HARI.map((label, index) => (
              <button
                key={label}
                type="button"
                className={cn('sesi-pill', hariKe === index + 1 && 'active')}
                aria-pressed={hariKe === index + 1}
                onClick={() => setHariKe(index + 1)}
              >
                {label}
              </button>
            ))}
          </Geser>
          <div className="kalender-filters">
            <Input
              label="Jumlah mahasiswa"
              type="number"
              min={1}
              inputMode="numeric"
              placeholder="Contoh: 40"
              value={filters.jumlah_mahasiswa}
              onChange={(event) => setFilters({ ...filters, jumlah_mahasiswa: event.target.value })}
            />
            <Select
              label="Gedung"
              value={filters.gedung_id}
              onChange={(event) => setFilters({ ...filters, gedung_id: event.target.value, ruangan_id: '' })}
            >
              <option value="">Semua</option>
              {gedungList.map((gedung) => (
                <option key={gedung.id} value={gedung.id}>{gedung.nama}</option>
              ))}
            </Select>
            <Select
              label="Ruangan"
              value={filters.ruangan_id}
              onChange={(event) => setFilters({ ...filters, ruangan_id: event.target.value })}
            >
              <option value="">Semua</option>
              {ruanganList
                .filter((room) => !filters.gedung_id || String(room.gedung_id) === filters.gedung_id)
                .map((room) => (
                  <option key={room.id} value={room.id}>{room.nama}</option>
                ))}
            </Select>
            <Button variant="ghost" icon={RotateCcw} onClick={() => setFilters(initialFilters)}>
              Reset
            </Button>
          </div>
        </div>
      </SectionCard>

      {manageMode ? (
        <Alert tone="info" icon={Info}>Mode atur sesi aktif. Pilih sesi untuk menutup atau membukanya kembali.</Alert>
      ) : null}

      <SectionCard
        title={`Jadwal ${HARI[hariKe - 1]}`}
        subtitle={payload?.periode ? `${payload.periode.nama} • ${payload.rooms.length} ruangan • isoma 12.00–13.00` : undefined}
        actions={
          <div className="cal-legend">
            <span className="legend-item"><span className="legend-swatch legend-free" /> Kosong</span>
            <span className="legend-item"><span className="legend-swatch legend-booked" /> Terisi</span>
            {dekanat ? null : <span className="legend-item"><span className="legend-swatch legend-own" /> Prodi Anda</span>}
            <span className="legend-item"><span className="legend-swatch legend-closed" /> Ditutup</span>
          </div>
        }
      >
        {kalender.isLoading ? (
          <div className="stack" style={{ gap: 10 }}>
            {Array.from({ length: 6 }).map((_, index) => (
              <Skeleton key={index} style={{ height: 72, borderRadius: 14 }} />
            ))}
          </div>
        ) : kalender.isError ? (
          <EmptyState
            icon={AlertTriangle}
            title="Gagal memuat kalender"
            description={parseApiError(kalender.error).message}
            action={<Button variant="secondary" onClick={() => kalender.refetch()}>Coba lagi</Button>}
          />
        ) : !payload?.periode ? (
          <EmptyState icon={CalendarX2} title="Belum ada periode" description="Jadwal muncul setelah Dekanat mengaktifkan periode War." />
        ) : !payload.is_hari_operasional ? (
          <EmptyState icon={CalendarX2} title="Bukan hari operasional" description="Pilih hari lain untuk melihat jadwal." />
        ) : payload.rooms.length === 0 ? (
          <EmptyState icon={CalendarX2} title="Tidak ada ruangan yang cocok" description="Ubah jumlah mahasiswa atau pilih gedung lain." />
        ) : (
          <div className="sesi-grid">
            <div className="sesi-row sesi-head">
              <div>Ruangan</div>
              {sesiList.map((sesi) => (
                <div key={sesi.jam_mulai} className={cn(sesi.jam_mulai === '13:00' && 'after-isoma')}>
                  <span className="sesi-name">{sesi.kategori === 'pagi' ? 'Pagi' : 'Siang'}, {sesi.sks} SKS</span>
                  <span className="mono">{sesi.jam_mulai}–{sesi.jam_selesai}</span>
                </div>
              ))}
            </div>
            {payload.rooms.map((room) => (
              <div className="sesi-row" key={room.id}>
                <button type="button" className="room-cell" onClick={() => setRoomDetail(room)} title="Lihat detail ruangan">
                  <span className="room-cell-name">{room.nama} <Info size={15} aria-hidden /></span>
                  <span className="room-cell-meta"><MapPin size={14} aria-hidden /> {lokasiRuangan(room)}</span>
                  <span className="room-cell-meta">
                    <Users size={14} aria-hidden /> {room.kapasitas} kursi
                    {room.minimal_mahasiswa ? ` • min. ${room.minimal_mahasiswa}` : ''}
                  </span>
                </button>
                {sesiList.map((sesi) => {
                  const slot = cells.get(`${room.id}|${sesi.jam_mulai}`);
                  return (
                    <div key={sesi.jam_mulai} className={cn(sesi.jam_mulai === '13:00' && 'after-isoma')}>
                      <SesiCell key={payload.hari_ke} slot={slot} disabled={!isClickable(slot)} onClick={() => slot && openCell(room, slot)} />
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <RoomDetail room={roomDetail} onClose={() => setRoomDetail(null)} />
      <BookingDrawer
        draft={draft}
        hari={HARI[hariKe - 1]}
        dekanat={dekanat}
        jumlahAwal={filters.jumlah_mahasiswa}
        onClose={() => setDraft(null)}
        onConflict={refresh}
        onSuccess={() => {
          setDraft(null);
          refresh();
        }}
      />
      <ManageSesiDrawer
        target={managing}
        hari={HARI[hariKe - 1]}
        onClose={() => setManaging(null)}
        onSuccess={() => {
          setManaging(null);
          refresh();
        }}
      />
      <BookingDetailDrawer
        bookingId={bookingId}
        onClose={() => setBookingId(null)}
        onMutated={refresh}
        onMove={(id) => navigate(`/app/booking?move=${id}`)}
      />
    </div>
  );
}

function SesiSummary({ target, hari }: { target: Draft; hari: string }) {
  const { room, slot } = target;
  return (
    <div className="summary-box">
      <div className="summary-title">{room.nama}</div>
      <div className="secondary">{lokasiRuangan(room)}</div>
      <div className="summary-time">
        Setiap {hari}, <span className="mono">{slot.jam_mulai}–{slot.jam_selesai}</span> ({slot.sks} SKS)
      </div>
    </div>
  );
}

function BookingDrawer({
  draft,
  hari,
  dekanat,
  jumlahAwal,
  onClose,
  onSuccess,
  onConflict,
}: {
  draft: Draft | null;
  hari: string;
  dekanat: boolean;
  jumlahAwal: string;
  onClose: () => void;
  onSuccess: () => void;
  onConflict: () => void;
}) {
  const empty = { prodi_id: '', jumlah_mahasiswa: jumlahAwal, nama_kegiatan: '', nama_dosen: '', keterangan: '' };
  const [form, setForm] = useState(empty);
  const [error, setError] = useState<string | null>(null);
  const toast = useToastStore();
  const open = draft !== null;

  useEffect(() => {
    if (open) {
      setForm(empty);
      setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const { data: prodiList = [] } = useQuery({
    queryKey: ['prodi', 'options'],
    queryFn: async () => ((await api.get('/prodi')).data.data ?? []) as Prodi[],
    enabled: dekanat && open,
  });

  const mutation = useMutation({
    mutationFn: async () =>
      (
        await api.post('/booking', {
          room_slot_ids: draft?.slot.slot_ids,
          prodi_id: dekanat ? Number(form.prodi_id) : undefined,
          jumlah_mahasiswa: Number(form.jumlah_mahasiswa),
          nama_kegiatan: form.nama_kegiatan.trim(),
          nama_dosen: form.nama_dosen.trim() || null,
          keterangan: form.keterangan.trim() || null,
        })
      ).data.data as Booking,
    onSuccess: (booking) => {
      toast.success('Ruangan berhasil dipesan.', `${booking.nama_kegiatan} • setiap ${hari}`);
      onSuccess();
    },
    onError: (err) => {
      const parsed = parseApiError(err);
      setError(parsed.message);
      if (parsed.code === 'SLOT_TAKEN') onConflict();
    },
  });

  const room = draft?.room;
  const minimal = dekanat ? 0 : (room?.minimal_mahasiswa ?? 0);
  const jumlah = Number(form.jumlah_mahasiswa);
  const jumlahError = !form.jumlah_mahasiswa || !room
    ? undefined
    : jumlah > room.kapasitas
      ? `Melebihi kapasitas ${room.kapasitas} kursi.`
      : jumlah < Math.max(1, minimal)
        ? `Ruangan ini untuk minimal ${Math.max(1, minimal)} mahasiswa.`
        : undefined;

  const submit = () => {
    if (dekanat && !form.prodi_id) return setError('Pilih program studi terlebih dahulu.');
    if (!form.jumlah_mahasiswa) return setError('Jumlah mahasiswa wajib diisi.');
    if (jumlahError) return setError(jumlahError);
    if (!form.nama_kegiatan.trim()) return setError('Mata kuliah atau nama kegiatan wajib diisi.');
    setError(null);
    mutation.mutate();
  };

  const field = (name: keyof typeof form) => ({
    value: form[name],
    onChange: (event: { target: { value: string } }) => setForm({ ...form, [name]: event.target.value }),
  });

  return (
    <SlideOver
      open={open}
      onClose={() => !mutation.isPending && onClose()}
      title="Pesan ruangan"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={mutation.isPending}>Batal</Button>
          <Button onClick={submit} loading={mutation.isPending} icon={Check}>Pesan ruangan</Button>
        </>
      }
    >
      {draft && room ? (
        <div className="stack" style={{ gap: 18 }}>
          {error ? <Alert tone="danger" icon={AlertTriangle}>{error}</Alert> : null}
          <SesiSummary target={draft} hari={hari} />
          {dekanat ? (
            <Select label="Program studi" required {...field('prodi_id')}>
              <option value="">Pilih program studi</option>
              {prodiList.map((prodi) => (
                <option key={prodi.id} value={prodi.id}>
                  {prodi.jenjang === 'Profesi' ? prodi.nama : `${prodi.jenjang} ${prodi.nama}`}
                </option>
              ))}
            </Select>
          ) : null}
          <Input
            label="Jumlah mahasiswa"
            required
            type="number"
            inputMode="numeric"
            min={Math.max(1, minimal)}
            max={room.kapasitas}
            error={jumlahError}
            hint={minimal ? `Minimal ${minimal}, maksimal ${room.kapasitas} mahasiswa.` : `Maksimal ${room.kapasitas} mahasiswa.`}
            {...field('jumlah_mahasiswa')}
          />
          <Input label="Mata kuliah / kegiatan" required maxLength={255} placeholder="Contoh: Teknik Digital A" {...field('nama_kegiatan')} />
          <Input label="Dosen pengampu" maxLength={255} placeholder="Contoh: Dr. Ahmad Fauzi, M.T." {...field('nama_dosen')} />
          <Textarea label="Keterangan (opsional)" maxLength={2000} {...field('keterangan')} />
        </div>
      ) : null}
    </SlideOver>
  );
}

function ManageSesiDrawer({
  target,
  hari,
  onClose,
  onSuccess,
}: {
  target: Draft | null;
  hari: string;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const toast = useToastStore();
  const tutup = target?.slot.status !== 'ditutup';

  const mutation = useMutation({
    mutationFn: () => api.patch(`/room-slots/${target?.slot.id}`, { status: tutup ? 'ditutup' : 'tersedia' }),
    onSuccess: () => {
      toast.success(tutup ? 'Sesi ditutup.' : 'Sesi dibuka kembali.');
      onSuccess();
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  return (
    <SlideOver
      open={target !== null}
      onClose={() => !mutation.isPending && onClose()}
      title={tutup ? 'Tutup sesi' : 'Buka sesi'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={mutation.isPending}>Batal</Button>
          <Button variant={tutup ? 'danger' : 'primary'} loading={mutation.isPending} onClick={() => mutation.mutate()}>
            {tutup ? 'Tutup sesi' : 'Buka sesi'}
          </Button>
        </>
      }
    >
      {target ? (
        <div className="stack" style={{ gap: 16 }}>
          <SesiSummary target={target} hari={hari} />
          <p className="secondary">
            {tutup ? 'Sesi yang ditutup tidak dapat dipesan sampai dibuka kembali.' : 'Sesi dapat dipesan lagi setelah dibuka.'}
          </p>
        </div>
      ) : null}
    </SlideOver>
  );
}
