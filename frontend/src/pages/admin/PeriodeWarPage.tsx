import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format, addDays } from 'date-fns';
import {
  Activity,
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Edit3,
  Eye,
  Lock,
  PlayCircle,
  Plus,
  StopCircle,
} from 'lucide-react';
import { api, parseApiError } from '@/lib/api';
import type { PeriodeWar } from '@/lib/types';
import {
  Alert,
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  Input,
  PeriodeStatusBadge,
  SectionCard,
  Select,
  SlideOver,
  Skeleton,
  StatCard,
  TableSkeleton,
  cn,
} from '@/components/ui';
import { useToastStore } from '@/stores/toast';
import { applyServerFieldErrors } from '@/lib/forms';
import { dayName, formatDate, formatDateLong, formatDateTime, parseLocalDate } from '@/lib/format';

interface FormValues {
  nama: string;
  semester: 'Ganjil' | 'Genap' | 'Pendek';
  tahun_akademik: string;
  tanggal_mulai_war: string;
  tanggal_akhir_war: string;
  tanggal_berlaku_mulai: string;
  tanggal_berlaku_akhir: string;
  persentase_lock: number;
  batas_prioritas_pemilik_at: string;
  jam_mulai_operasional: string;
  jam_akhir_operasional: string;
  durasi_slot_menit: number;
  batas_batal_jam: number;
}

interface PreviewData {
  jumlah_hari: number;
  jumlah_ruangan: number;
  slot_per_hari: number;
  total_slot: number;
  slot_reserved_per_ruangan_per_hari: number;
}

const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

function toDateTimeLocal(iso?: string | null): string {
  const date = parseLocalDate(iso);
  return date ? format(date, "yyyy-MM-dd'T'HH:mm") : '';
}

function defaultFormValues(): FormValues {
  const today = new Date();
  return {
    nama: '',
    semester: 'Ganjil',
    tahun_akademik: '2026/2027',
    tanggal_mulai_war: format(today, "yyyy-MM-dd'T'HH:mm"),
    tanggal_akhir_war: format(addDays(today, 3), "yyyy-MM-dd'T'17:00"),
    tanggal_berlaku_mulai: format(today, 'yyyy-MM-dd'),
    tanggal_berlaku_akhir: format(addDays(today, 60), 'yyyy-MM-dd'),
    persentase_lock: 50,
    batas_prioritas_pemilik_at: '',
    jam_mulai_operasional: '07:30',
    jam_akhir_operasional: '19:10',
    durasi_slot_menit: 50,
    batas_batal_jam: 24,
  };
}

function numberFromInput(fallback: number) {
  return {
    setValueAs: (value: unknown) => {
      if (value === '' || value === null || value === undefined) return fallback;
      const parsed = Number(value);
      return Number.isNaN(parsed) ? fallback : parsed;
    },
  };
}

export default function PeriodeWarPage() {
  const queryClient = useQueryClient();
  const toast = useToastStore();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<PeriodeWar | null>(null);
  const [previewId, setPreviewId] = useState<number | null>(null);
  const [confirm, setConfirm] = useState<{ periode: PeriodeWar; action: 'aktifkan' | 'tutup' } | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [hari, setHari] = useState<number[]>([1, 2, 3, 4, 5, 6]);

  const { data = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['periode-war'],
    queryFn: async () => (await api.get('/periode-war')).data.data as PeriodeWar[],
  });

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<FormValues>({ defaultValues: defaultFormValues() });

  useEffect(() => {
    if (!drawerOpen) return;
    setServerError(null);
    if (editing) {
      reset({
        nama: editing.nama,
        semester: editing.semester,
        tahun_akademik: editing.tahun_akademik,
        tanggal_mulai_war: toDateTimeLocal(editing.tanggal_mulai_war),
        tanggal_akhir_war: toDateTimeLocal(editing.tanggal_akhir_war),
        tanggal_berlaku_mulai: editing.tanggal_berlaku_mulai?.slice(0, 10) ?? '',
        tanggal_berlaku_akhir: editing.tanggal_berlaku_akhir?.slice(0, 10) ?? '',
        persentase_lock: editing.persentase_lock,
        batas_prioritas_pemilik_at: editing.batas_prioritas_pemilik_at ? toDateTimeLocal(editing.batas_prioritas_pemilik_at) : '',
        jam_mulai_operasional: editing.jam_mulai_operasional.slice(0, 5),
        jam_akhir_operasional: editing.jam_akhir_operasional.slice(0, 5),
        durasi_slot_menit: editing.durasi_slot_menit,
        batas_batal_jam: editing.batas_batal_jam,
      });
      setHari(editing.hari_operasional.map(Number));
    } else {
      reset(defaultFormValues());
      setHari([1, 2, 3, 4, 5, 6]);
    }
  }, [drawerOpen, editing, reset]);

  const saveMutation = useMutation({
    mutationFn: async (values: FormValues) => {
      const payload = {
        nama: values.nama,
        semester: values.semester,
        tahun_akademik: values.tahun_akademik,
        tanggal_mulai_war: values.tanggal_mulai_war,
        tanggal_akhir_war: values.tanggal_akhir_war,
        tanggal_berlaku_mulai: values.tanggal_berlaku_mulai,
        tanggal_berlaku_akhir: values.tanggal_berlaku_akhir,
        persentase_lock: Number(values.persentase_lock),
        batas_prioritas_pemilik_at: values.batas_prioritas_pemilik_at ? values.batas_prioritas_pemilik_at : null,
        jam_mulai_operasional: values.jam_mulai_operasional.slice(0, 5),
        jam_akhir_operasional: values.jam_akhir_operasional.slice(0, 5),
        durasi_slot_menit: Number(values.durasi_slot_menit),
        hari_operasional: hari,
        batas_batal_jam: Number(values.batas_batal_jam),
      };
      if (editing) {
        await api.put(`/periode-war/${editing.id}`, payload);
      } else {
        await api.post('/periode-war', payload);
      }
    },
    onSuccess: () => {
      toast.success(
        editing ? 'Periode war berhasil diperbarui.' : 'Periode war berhasil dibuat sebagai draft.',
        editing ? undefined : 'Aktifkan periode untuk membangkitkan slot ruangan.',
      );
      queryClient.invalidateQueries({ queryKey: ['periode-war'] });
      setDrawerOpen(false);
    },
    onError: (error) => {
      const parsed = parseApiError(error);
      setServerError(parsed.message);
      applyServerFieldErrors(setError, parsed.fieldErrors);
    },
  });

  const lifecycleMutation = useMutation({
    mutationFn: async ({ periode, action }: { periode: PeriodeWar; action: 'aktifkan' | 'tutup' }) => {
      const res = await api.post(`/periode-war/${periode.id}/${action}`);
      return res.data as { message?: string };
    },
    onSuccess: (res) => {
      toast.success(res.message ?? 'Status periode berhasil diperbarui.');
      queryClient.invalidateQueries({ queryKey: ['periode-war'] });
      queryClient.invalidateQueries({ queryKey: ['kalender'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['public'] });
      setConfirm(null);
    },
    onError: (error) => {
      toast.error('Gagal memproses periode', parseApiError(error).message);
      setConfirm(null);
    },
  });

  const previewQuery = useQuery({
    queryKey: ['periode-war', 'preview', previewId],
    enabled: previewId !== null,
    queryFn: async () => (await api.get(`/periode-war/${previewId}/preview`)).data.data as PreviewData,
  });
  const previewPeriode = data.find((item) => item.id === previewId) ?? null;

  const submit = handleSubmit((values) => {
    setServerError(null);
    if (hari.length === 0) {
      setServerError('Pilih minimal satu hari operasional.');
      return;
    }
    saveMutation.mutate(values);
  });

  const toggleDay = (day: number) => {
    setHari((previous) => (previous.includes(day) ? previous.filter((d) => d !== day) : [...previous, day]));
  };

  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Periode WAR</h1>
          <p className="page-desc">
            Atur periode War pemesanan ruangan. Mengaktifkan periode akan membangkitkan slot seluruh ruangan aktif
            dengan pola alokasi {50}% bergantian sesuai pengaturan.
          </p>
        </div>
        <div className="page-actions">
          <Button icon={Plus} onClick={() => { setEditing(null); setDrawerOpen(true); }}>
            Buat Periode War
          </Button>
        </div>
      </div>

      <Alert tone="info" icon={Activity}>
        Hanya boleh ada satu periode berstatus aktif. Tutup periode aktif terlebih dahulu sebelum mengaktifkan periode
        draft berikutnya. Periode aktif tidak dapat diedit.
      </Alert>

      <SectionCard
        title="Daftar Periode"
        subtitle={isLoading ? 'Memuat…' : `${data.length} periode terdaftar`}
        noPad
      >
        {isLoading ? (
          <div className="card-pad"><TableSkeleton rows={5} cols={6} /></div>
        ) : isError ? (
          <EmptyState
            title="Gagal memuat periode"
            description="Data periode War tidak dapat diambil."
            action={<Button variant="secondary" onClick={() => refetch()}>Coba lagi</Button>}
          />
        ) : data.length === 0 ? (
          <EmptyState
            icon={CalendarClock}
            title="Belum ada periode War"
            description="Buat periode War pertama, lalu aktifkan agar seluruh ruangan memiliki slot yang dapat dipesan."
            action={
              <Button size="sm" icon={Plus} onClick={() => { setEditing(null); setDrawerOpen(true); }}>
                Buat Periode War
              </Button>
            }
          />
        ) : (
          <div className="table-wrap table-cards" style={{ border: 0, borderRadius: 0 }}>
            <table className="data-table" style={{ minWidth: 980 }}>
              <thead>
                <tr>
                  <th>Periode</th>
                  <th>Rentang War</th>
                  <th>Masa Berlaku</th>
                  <th>Operasional</th>
                  <th className="num">Slot</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {data.map((item) => (
                  <tr key={item.id}>
                    <td data-label="Periode">
                      <div className="cell-primary">{item.nama}</div>
                      <div className="cell-sub">
                        Semester {item.semester} • {item.tahun_akademik}
                      </div>
                    </td>
                    <td data-label="Rentang War">
                      <div className="cell-primary" style={{ fontWeight: 600 }}>
                        {formatDateTime(item.tanggal_mulai_war)}
                      </div>
                      <div className="cell-sub">s.d. {formatDateTime(item.tanggal_akhir_war)}</div>
                    </td>
                    <td data-label="Masa Berlaku">
                      <div>{formatDate(item.tanggal_berlaku_mulai, 'dd MMM yyyy')}</div>
                      <div className="cell-sub">s.d. {formatDate(item.tanggal_berlaku_akhir, 'dd MMM yyyy')}</div>
                    </td>
                    <td data-label="Operasional">
                      <div className="mono" style={{ fontSize: 13 }}>
                        {item.jam_mulai_operasional}–{item.jam_akhir_operasional}
                      </div>
                      <div className="cell-sub">
                        {item.durasi_slot_menit} menit/slot • {item.hari_operasional.map((d) => dayName(d).slice(0, 3)).join(', ')}
                      </div>
                    </td>
                    <td data-label="Slot" className="num">
                      <div className="mono cell-primary">{item.total_slot ?? 0}</div>
                      <div className="cell-sub">Lock {item.persentase_lock}%</div>
                    </td>
                    <td data-label="Status">
                      <PeriodeStatusBadge status={item.status} label={item.status_label} />
                    </td>
                    <td data-label="">
                      <div className="table-actions">
                        <Button
                          variant="secondary"
                          size="sm"
                          className="btn-icon"
                          icon={Eye}
                          title="Pratinjau pembangkitan slot"
                          aria-label={`Pratinjau ${item.nama}`}
                          onClick={() => setPreviewId(item.id)}
                        />
                        {item.status === 'draft' ? (
                          <>
                            <Button
                              variant="secondary"
                              size="sm"
                              className="btn-icon"
                              icon={Edit3}
                              title="Edit periode draft"
                              aria-label={`Edit ${item.nama}`}
                              onClick={() => { setEditing(item); setDrawerOpen(true); }}
                            />
                            <Button
                              variant="soft"
                              size="sm"
                              icon={PlayCircle}
                              onClick={() => setConfirm({ periode: item, action: 'aktifkan' })}
                            >
                              Aktifkan
                            </Button>
                          </>
                        ) : null}
                        {item.status === 'aktif' ? (
                          <Button
                            variant="outline-danger"
                            size="sm"
                            icon={StopCircle}
                            onClick={() => setConfirm({ periode: item, action: 'tutup' })}
                          >
                            Tutup
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {/* Drawer Form */}
      <SlideOver
        open={drawerOpen}
        onClose={() => { if (!saveMutation.isPending) setDrawerOpen(false); }}
        title={editing ? 'Edit Periode War' : 'Buat Periode War'}
        subtitle={editing ? `Mengubah ${editing.nama}` : 'Periode baru akan berstatus draft hingga diaktifkan.'}
        wide
        footer={
          <>
            <Button variant="secondary" onClick={() => setDrawerOpen(false)} disabled={saveMutation.isPending}>
              Batal
            </Button>
            <Button onClick={submit} loading={saveMutation.isPending}>
              {editing ? 'Simpan Perubahan' : 'Simpan sebagai Draft'}
            </Button>
          </>
        }
      >
        <form className="stack" style={{ gap: 16 }} onSubmit={submit}>
          {serverError ? <Alert tone="danger" icon={AlertTriangle}>{serverError}</Alert> : null}

          <div className="stack" style={{ gap: 14 }}>
            <div className="field-label">Identitas Periode</div>
            <Input
              label="Nama Periode"
              required
              placeholder="Contoh: War Ruangan Semester Ganjil 2026/2027"
              error={errors.nama?.message}
              {...register('nama', { required: 'Nama periode wajib diisi' })}
            />
            <div className="form-grid-3">
              <Select label="Semester" required {...register('semester', { required: true })}>
                <option value="Ganjil">Ganjil</option>
                <option value="Genap">Genap</option>
                <option value="Pendek">Pendek</option>
              </Select>
              <Input
                label="Tahun Akademik"
                required
                placeholder="2026/2027"
                error={errors.tahun_akademik?.message}
                {...register('tahun_akademik', { required: 'Tahun akademik wajib diisi' })}
              />
              <Input
                label="Batas Pembatalan (jam)"
                type="number"
                min={0}
                max={720}
                required
                hint="Batas H- jam pembatalan oleh prodi."
                error={errors.batas_batal_jam?.message}
                {...register('batas_batal_jam', { ...numberFromInput(24), required: 'Wajib diisi' })}
              />
            </div>
          </div>

          <hr className="divider" style={{ margin: '2px 0' }} />

          <div className="stack" style={{ gap: 14 }}>
            <div className="field-label">Waktu War & Masa Berlaku</div>
            <div className="form-grid">
              <Input
                label="Mulai War"
                type="datetime-local"
                required
                error={errors.tanggal_mulai_war?.message}
                {...register('tanggal_mulai_war', { required: 'Tanggal mulai war wajib diisi' })}
              />
              <Input
                label="Akhir War"
                type="datetime-local"
                required
                hint="Harus setelah waktu mulai War."
                error={errors.tanggal_akhir_war?.message}
                {...register('tanggal_akhir_war', { required: 'Tanggal akhir war wajib diisi' })}
              />
              <Input
                label="Tanggal Berlaku Mulai"
                type="date"
                required
                error={errors.tanggal_berlaku_mulai?.message}
                {...register('tanggal_berlaku_mulai', { required: 'Tanggal berlaku mulai wajib diisi' })}
              />
              <Input
                label="Tanggal Berlaku Akhir"
                type="date"
                required
                error={errors.tanggal_berlaku_akhir?.message}
                {...register('tanggal_berlaku_akhir', { required: 'Tanggal berlaku akhir wajib diisi' })}
              />
            </div>
          </div>

          <hr className="divider" style={{ margin: '2px 0' }} />

          <div className="stack" style={{ gap: 14 }}>
            <div className="field-label">Pengaturan Slot & Alokasi</div>
            <div className="form-grid-3">
              <Input
                label="Jam Mulai Operasional"
                type="time"
                required
                error={errors.jam_mulai_operasional?.message}
                {...register('jam_mulai_operasional', { required: 'Jam mulai wajib diisi' })}
              />
              <Input
                label="Jam Akhir Operasional"
                type="time"
                required
                error={errors.jam_akhir_operasional?.message}
                {...register('jam_akhir_operasional', { required: 'Jam akhir wajib diisi' })}
              />
              <Input
                label="Durasi Slot (menit)"
                type="number"
                min={10}
                max={240}
                required
                error={errors.durasi_slot_menit?.message}
                {...register('durasi_slot_menit', { ...numberFromInput(50), required: 'Durasi wajib diisi' })}
              />
            </div>
            <div className="form-grid">
              <Input
                label="Persentase Lock (%)"
                type="number"
                min={0}
                max={100}
                required
                hint="Persentase jatah minimal yang dilindungi validator per ruangan/hari untuk jurusan pemilik."
                error={errors.persentase_lock?.message}
                {...register('persentase_lock', { ...numberFromInput(50), required: 'Persentase wajib diisi' })}
              />
              <Input
                label="Batas Waktu Prioritas Pemilik (opsional)"
                type="datetime-local"
                hint="Jika diisi dan waktu ini terlewati, sisa slot kosong di setiap ruangan otomatis terbuka penuh untuk prodi luar."
                error={errors.batas_prioritas_pemilik_at?.message}
                {...register('batas_prioritas_pemilik_at')}
              />
              <div className="field">
                <span className="field-label">Hari Operasional</span>
                <div
                  className="row-wrap"
                  style={{ gap: 8, padding: '9px 12px', border: '1px solid var(--border)', borderRadius: 13 }}
                >
                  {DAY_ORDER.map((day) => (
                    <label key={day} className="checkbox-row" style={{ fontSize: 13 }}>
                      <input type="checkbox" checked={hari.includes(day)} onChange={() => toggleDay(day)} />
                      {dayName(day)}
                    </label>
                  ))}
                </div>
                <span className="field-hint">Slot hanya dibangkitkan pada hari operasional yang dipilih.</span>
              </div>
            </div>
          </div>
        </form>
      </SlideOver>

      {/* Drawer Preview */}
      <SlideOver
        open={previewId !== null}
        onClose={() => setPreviewId(null)}
        title="Pratinjau Pembangkitan Slot"
        subtitle={previewPeriode ? previewPeriode.nama : 'Menghitung…'}
        footer={<Button variant="secondary" onClick={() => setPreviewId(null)}>Tutup</Button>}
      >
        {previewQuery.isLoading ? (
          <div className="grid grid-2">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} style={{ height: 100, borderRadius: 18 }} />
            ))}
          </div>
        ) : previewQuery.isError || !previewQuery.data ? (
          <EmptyState title="Gagal memuat pratinjau" description="Data pratinjau tidak dapat diambil." />
        ) : (
          <div className="stack" style={{ gap: 16 }}>
            <div className="grid grid-2">
              <StatCard label="Total Slot Dibangkitkan" value={previewQuery.data.total_slot.toLocaleString('id-ID')} icon={CheckCircle2} />
              <StatCard label="Ruangan Aktif" value={previewQuery.data.jumlah_ruangan.toLocaleString('id-ID')} tone="info" />
              <StatCard label="Hari Operasional" value={previewQuery.data.jumlah_hari.toLocaleString('id-ID')} tone="success" />
              <StatCard label="Slot per Hari" value={`${previewQuery.data.slot_per_hari} slot`} hint="per ruangan" tone="warning" />
            </div>
            {previewPeriode ? (
              <div className="detail-list">
                <div className="detail-row">
                  <span className="detail-key">Alokasi prioritas jurusan</span>
                  <span className="detail-val">
                    {previewQuery.data.slot_reserved_per_ruangan_per_hari} slot / ruangan / hari (
                    {previewPeriode.persentase_lock}%)
                  </span>
                </div>
                <div className="detail-row">
                  <span className="detail-key">Slot terbuka</span>
                  <span className="detail-val">
                    {previewQuery.data.slot_per_hari - previewQuery.data.slot_reserved_per_ruangan_per_hari} slot /
                    ruangan / hari
                  </span>
                </div>
                <div className="detail-row">
                  <span className="detail-key">Masa berlaku</span>
                  <span className="detail-val">
                    {formatDateLong(previewPeriode.tanggal_berlaku_mulai)} –{' '}
                    {formatDateLong(previewPeriode.tanggal_berlaku_akhir)}
                  </span>
                </div>
                <div className="detail-row">
                  <span className="detail-key">Status saat ini</span>
                  <span className="detail-val">{previewPeriode.status_label}</span>
                </div>
              </div>
            ) : null}
            <Alert tone="info" icon={Lock}>
              Pola alokasi menggunakan pembagian bergantian 50% antara slot prioritas jurusan pemilik ruangan dan slot
              terbuka untuk prodi lain. Pratinjau ini belum mengubah data apa pun.
            </Alert>
          </div>
        )}
      </SlideOver>

      <ConfirmDialog
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        onConfirm={() => confirm && lifecycleMutation.mutate({ periode: confirm.periode, action: confirm.action })}
        loading={lifecycleMutation.isPending}
        tone={confirm?.action === 'tutup' ? 'danger' : 'primary'}
        icon={confirm?.action === 'tutup' ? AlertTriangle : PlayCircle}
        title={confirm?.action === 'tutup' ? 'Tutup Periode War?' : 'Aktifkan Periode War?'}
        description={
          confirm ? (
            confirm.action === 'tutup' ? (
              <>
                Periode <strong>{confirm.periode.nama}</strong> akan ditutup. Booking yang sudah ada tetap tersimpan,
                namun periode ini tidak lagi menjadi periode aktif dan tidak dapat diaktifkan kembali.
              </>
            ) : (
              <>
                Periode <strong>{confirm.periode.nama}</strong> akan diaktifkan dan seluruh slot ruangan untuk masa
                berlaku {formatDate(confirm.periode.tanggal_berlaku_mulai, 'dd MMM yyyy')} –{' '}
                {formatDate(confirm.periode.tanggal_berlaku_akhir, 'dd MMM yyyy')} akan dibangkitkan. Proses ini tidak
                dapat dibatalkan.
              </>
            )
          ) : null
        }
        confirmLabel={confirm?.action === 'tutup' ? 'Tutup Periode' : 'Aktifkan Periode'}
        cancelLabel="Batal"
      />
    </div>
  );
}
