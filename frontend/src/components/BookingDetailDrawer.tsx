import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowLeftRight, Trash2 } from 'lucide-react';
import { api, parseApiError } from '@/lib/api';
import type { Booking } from '@/lib/types';
import { Alert, Badge, BookingStatusBadge, Button, EmptyState, Input, Skeleton, SlideOver, Textarea } from '@/components/ui';
import { lokasiRuangan } from '@/components/RoomDetail';
import { useAuthStore, isDekanat } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { formatDateLong, formatDateTime, formatTimeRange } from '@/lib/format';

export default function BookingDetailDrawer({
  bookingId,
  onClose,
  onMutated,
  onMove,
}: {
  bookingId: number | null;
  onClose: () => void;
  onMutated: () => void;
  onMove: (id: number) => void;
}) {
  const user = useAuthStore((state) => state.user);
  const dekanat = isDekanat(user);
  const toast = useToastStore();
  const [alasan, setAlasan] = useState('');
  const [jumlah, setJumlah] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setAlasan('');
    setError(null);
  }, [bookingId]);

  const bookingQuery = useQuery({
    queryKey: ['booking', bookingId],
    enabled: bookingId !== null,
    queryFn: async () => (await api.get(`/booking/${bookingId}`)).data.data as Booking,
  });

  const booking = bookingQuery.data;

  const cancelMutation = useMutation({
    mutationFn: async () => {
      await api.delete(`/booking/${bookingId}`, {
        data: { alasan: alasan.trim() || null },
      });
    },
    onSuccess: () => {
      toast.success('Booking berhasil dibatalkan.');
      onMutated();
      onClose();
    },
    onError: (err) => setError(parseApiError(err).message),
  });

  useEffect(() => {
    setJumlah(booking?.jumlah_mahasiswa ? String(booking.jumlah_mahasiswa) : '');
  }, [booking]);

  const jumlahMutation = useMutation({
    mutationFn: () => api.patch(`/booking/${bookingId}/mahasiswa`, { jumlah_mahasiswa: Number(jumlah) }),
    onSuccess: () => {
      toast.success('Jumlah mahasiswa diperbarui.');
      bookingQuery.refetch();
      onMutated();
    },
    onError: (err) => setError(parseApiError(err).message),
  });

  const confirmed = booking?.status === 'confirmed';
  const canCancel = confirmed && (dekanat || booking?.prodi_id === user?.prodi_id);

  return (
    <SlideOver
      open={bookingId !== null}
      onClose={() => {
        if (!cancelMutation.isPending) onClose();
      }}
      title="Detail Booking"
      subtitle={booking ? `Booking #${booking.id}` : 'Memuat…'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={cancelMutation.isPending}>
            Tutup
          </Button>
          {booking?.status === 'confirmed' && (dekanat || booking.prodi_id === user?.prodi_id) ? (
            <Button variant="soft" icon={ArrowLeftRight} onClick={() => booking && onMove(booking.id)}>
              Pindah jadwal
            </Button>
          ) : null}
          {canCancel ? (
            <Button
              variant="danger"
              icon={Trash2}
              loading={cancelMutation.isPending}
              onClick={() => {
                setError(null);
                if (dekanat && !alasan.trim()) {
                  setError('Alasan pembatalan wajib diisi oleh Staff Dekanat.');
                  return;
                }
                cancelMutation.mutate();
              }}
            >
              Batalkan
            </Button>
          ) : null}
        </>
      }
    >
      {bookingQuery.isLoading ? (
        <div className="stack" style={{ gap: 12 }}>
          <Skeleton style={{ height: 90, borderRadius: 16 }} />
          <Skeleton style={{ height: 200, borderRadius: 16 }} />
        </div>
      ) : bookingQuery.isError || !booking ? (
        <EmptyState title="Booking tidak ditemukan" description="Data booking tidak dapat dimuat atau Anda tidak memiliki akses." />
      ) : (
        <div className="stack" style={{ gap: 16 }}>
          {error ? (
            <Alert tone="danger" icon={AlertTriangle}>
              {error}
            </Alert>
          ) : null}

          <div className="row-wrap" style={{ gap: 8 }}>
            <BookingStatusBadge status={booking.status} label={booking.status_label} />
            {booking.is_dekanat_override ? <Badge tone="warning">Override Dekanat</Badge> : null}
            <Badge tone="default">{booking.jumlah_slot} SKS</Badge>
          </div>

          <div>
            <div style={{ fontWeight: 800, fontSize: 17 }}>{booking.nama_kegiatan}</div>
            {booking.keterangan ? (
              <p className="secondary" style={{ marginTop: 4, fontSize: 14 }}>
                {booking.keterangan}
              </p>
            ) : null}
          </div>

          <div className="detail-list">
            <div className="detail-row">
              <span className="detail-key">Program Studi</span>
              <span className="detail-val">
                {booking.prodi ? `${booking.prodi.jenjang} ${booking.prodi.nama}` : '-'}
              </span>
            </div>
            <div className="detail-row">
              <span className="detail-key">Jurusan</span>
              <span className="detail-val">{booking.prodi?.jurusan?.nama ?? '-'}</span>
            </div>
            <div className="detail-row">
              <span className="detail-key">Nama Dosen</span>
              <span className="detail-val">{booking.nama_dosen || '-'}</span>
            </div>
            <div className="detail-row">
              <span className="detail-key">Pemesan</span>
              <span className="detail-val">{booking.user?.name ?? '-'}</span>
            </div>
            <div className="detail-row">
              <span className="detail-key">Ruangan</span>
              <span className="detail-val">
                {booking.ruangan?.nama ?? '-'}
              </span>
            </div>
            <div className="detail-row">
              <span className="detail-key">Lokasi</span>
              <span className="detail-val">{lokasiRuangan(booking.ruangan)}</span>
            </div>
            <div className="detail-row">
              <span className="detail-key">Mahasiswa</span>
              <span className="detail-val">
                {booking.jumlah_mahasiswa ?? 'Belum diisi'} / {booking.ruangan?.kapasitas ?? '-'} kursi
              </span>
            </div>
            <div className="detail-row">
              <span className="detail-key">Hari Kuliah</span>
              <span className="detail-val">
                Setiap {booking.hari_label ?? formatDateLong(booking.tanggal)} (1 Semester)
              </span>
            </div>
            <div className="detail-row">
              <span className="detail-key">Waktu</span>
              <span className="detail-val mono">{formatTimeRange(booking.jam_mulai, booking.jam_selesai)}</span>
            </div>
            <div className="detail-row">
              <span className="detail-key">Dibuat</span>
              <span className="detail-val">{formatDateTime(booking.created_at)}</span>
            </div>
            {booking.alasan_override ? (
              <div className="detail-row">
                <span className="detail-key">Alasan override</span>
                <span className="detail-val">{booking.alasan_override}</span>
              </div>
            ) : null}
            {booking.cancelled_at ? (
              <>
                <div className="detail-row">
                  <span className="detail-key">Dibatalkan</span>
                  <span className="detail-val">
                    {formatDateTime(booking.cancelled_at)}
                    {booking.cancelled_by_user ? ` oleh ${booking.cancelled_by_user.name}` : ''}
                  </span>
                </div>
                {booking.alasan_pembatalan ? (
                  <div className="detail-row">
                    <span className="detail-key">Alasan pembatalan</span>
                    <span className="detail-val">{booking.alasan_pembatalan}</span>
                  </div>
                ) : null}
              </>
            ) : null}
          </div>

          {confirmed && dekanat ? (
            <form
              className="inline-form"
              onSubmit={(event) => {
                event.preventDefault();
                setError(null);
                jumlahMutation.mutate();
              }}
            >
              <Input
                label="Sesuaikan jumlah mahasiswa"
                type="number"
                min={1}
                max={booking.ruangan?.kapasitas}
                value={jumlah}
                onChange={(event) => setJumlah(event.target.value)}
              />
              <Button type="submit" variant="secondary" loading={jumlahMutation.isPending} disabled={!jumlah}>
                Simpan
              </Button>
            </form>
          ) : null}

          {canCancel ? (
            <>
              <hr className="divider" />
              <Textarea
                label={dekanat ? 'Alasan pembatalan (wajib)' : 'Alasan pembatalan (opsional)'}
                placeholder={
                  dekanat ? 'Jelaskan alasan pembatalan oleh Dekanat…' : 'Tambahkan alasan bila diperlukan…'
                }
                value={alasan}
                onChange={(event) => setAlasan(event.target.value)}
                maxLength={2000}
              />
              <p className="muted" style={{ fontSize: 13 }}>
                {dekanat
                  ? 'Pembatalan oleh Dekanat akan mengirim notifikasi dan email kepada pemesan. Sesi akan kembali tersedia.'
                  : `Pembatalan dapat dilakukan selama masa War aktif atau paling lambat ${
                      booking.periode_war?.batas_batal_jam ?? 24
                    } jam sebelum jadwal dimulai.`}
              </p>
            </>
          ) : null}
        </div>
      )}
    </SlideOver>
  );
}
