import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Edit3, GraduationCap, Plus, Search, Trash2 } from 'lucide-react';
import { api, parseApiError } from '@/lib/api';
import type { Jurusan, Prodi } from '@/lib/types';
import {
  Alert,
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  Input,
  SectionCard,
  Select,
  SlideOver,
  TableSkeleton,
} from '@/components/ui';
import { useToastStore } from '@/stores/toast';
import { applyServerFieldErrors } from '@/lib/forms';

interface FormValues {
  nama: string;
  jenjang: string;
  kode: string;
  jurusan_id: string;
  is_war_eligible: boolean;
}

const jenjangOptions = ['D3', 'D4', 'S1', 'S2', 'S3', 'Profesi'];

export default function MasterProdiPage() {
  const queryClient = useQueryClient();
  const toast = useToastStore();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<Prodi | null>(null);
  const [deleting, setDeleting] = useState<Prodi | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const { data = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['prodi', 'all'],
    queryFn: async () => (await api.get('/prodi')).data.data as Prodi[],
  });

  const { data: jurusanList = [] } = useQuery({
    queryKey: ['jurusan'],
    queryFn: async () => (await api.get('/jurusan')).data.data as Jurusan[],
  });

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<FormValues>({
    defaultValues: { nama: '', jenjang: 'S1', kode: '', jurusan_id: '', is_war_eligible: true },
  });

  useEffect(() => {
    if (drawerOpen) {
      setServerError(null);
      reset({
        nama: editing?.nama ?? '',
        jenjang: editing?.jenjang ?? 'S1',
        kode: editing?.kode ?? '',
        jurusan_id: editing?.jurusan_id ? String(editing.jurusan_id) : '',
        is_war_eligible: editing?.is_war_eligible ?? true,
      });
    }
  }, [drawerOpen, editing, reset]);

  const saveMutation = useMutation({
    mutationFn: async (values: FormValues) => {
      const payload = {
        nama: values.nama,
        jenjang: values.jenjang,
        kode: values.kode,
        jurusan_id: values.jurusan_id ? Number(values.jurusan_id) : null,
        is_war_eligible: Boolean(values.is_war_eligible),
      };
      if (editing) {
        await api.put(`/prodi/${editing.id}`, payload);
      } else {
        await api.post('/prodi', payload);
      }
    },
    onSuccess: () => {
      toast.success(editing ? 'Program studi berhasil diperbarui.' : 'Program studi berhasil ditambahkan.');
      queryClient.invalidateQueries({ queryKey: ['prodi'] });
      setDrawerOpen(false);
    },
    onError: (error) => {
      const parsed = parseApiError(error);
      setServerError(parsed.message);
      applyServerFieldErrors(setError, parsed.fieldErrors);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (item: Prodi) => {
      await api.delete(`/prodi/${item.id}`);
    },
    onSuccess: () => {
      toast.success('Program studi berhasil dihapus.');
      queryClient.invalidateQueries({ queryKey: ['prodi'] });
      setDeleting(null);
    },
    onError: (error) => {
      toast.error('Gagal menghapus program studi', parseApiError(error).message);
      setDeleting(null);
    },
  });

  const filtered = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    if (!keyword) return data;
    return data.filter((item) =>
      [item.nama, item.kode, item.jenjang, item.jurusan?.nama ?? ''].some((value) =>
        value.toLowerCase().includes(keyword),
      ),
    );
  }, [data, search]);

  const submit = handleSubmit((values) => {
    setServerError(null);
    saveMutation.mutate(values);
  });

  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Master Program Studi</h1>
          <p className="page-desc">
            Kelola program studi beserta status keikutsertaan War. Hanya prodi peserta War yang dapat memiliki akun
            Staff Prodi dan melakukan booking.
          </p>
        </div>
        <div className="page-actions">
          <Button icon={Plus} onClick={() => { setEditing(null); setDrawerOpen(true); }}>
            Tambah Program Studi
          </Button>
        </div>
      </div>

      <SectionCard
        title="Daftar Program Studi"
        subtitle={isLoading ? 'Memuat…' : `${filtered.length} dari ${data.length} program studi`}
        noPad
      >
        <div className="card-pad" style={{ paddingBottom: 12 }}>
          <Input
            fieldClassName="field-search"
            icon={Search}
            placeholder="Cari nama, kode, jenjang, atau jurusan…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label="Cari program studi"
          />
        </div>
        {isLoading ? (
          <div className="card-pad"><TableSkeleton rows={7} cols={5} /></div>
        ) : isError ? (
          <EmptyState
            title="Gagal memuat program studi"
            description="Data program studi tidak dapat diambil."
            action={<Button variant="secondary" onClick={() => refetch()}>Coba lagi</Button>}
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={GraduationCap}
            title={search ? 'Program studi tidak ditemukan' : 'Belum ada program studi'}
            description={search ? 'Coba kata kunci lain.' : 'Tambahkan program studi pertama.'}
            action={
              !search ? (
                <Button size="sm" icon={Plus} onClick={() => { setEditing(null); setDrawerOpen(true); }}>
                  Tambah Program Studi
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="table-wrap table-cards" style={{ border: 0, borderRadius: 0 }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Program Studi</th>
                  <th>Jenjang</th>
                  <th>Kode</th>
                  <th>Jurusan</th>
                  <th>Peserta War</th>
                  <th style={{ textAlign: 'right' }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => (
                  <tr key={item.id}>
                    <td data-label="Program Studi">
                      <div className="cell-primary">{item.nama}</div>
                    </td>
                    <td data-label="Jenjang"><Badge tone="accent">{item.jenjang}</Badge></td>
                    <td data-label="Kode" className="mono">{item.kode}</td>
                    <td data-label="Jurusan">{item.jurusan?.nama ?? '-'}</td>
                    <td data-label="Peserta War">
                      {item.is_war_eligible ? (
                        <Badge tone="success" dot>Peserta War</Badge>
                      ) : (
                        <Badge tone="default">Tidak ikut War</Badge>
                      )}
                    </td>
                    <td data-label="">
                      <div className="table-actions">
                        <Button
                          variant="secondary"
                          size="sm"
                          className="btn-icon"
                          icon={Edit3}
                          title="Edit program studi"
                          aria-label={`Edit ${item.nama}`}
                          onClick={() => { setEditing(item); setDrawerOpen(true); }}
                        />
                        <Button
                          variant="outline-danger"
                          size="sm"
                          className="btn-icon"
                          icon={Trash2}
                          title="Hapus program studi"
                          aria-label={`Hapus ${item.nama}`}
                          onClick={() => setDeleting(item)}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <SlideOver
        open={drawerOpen}
        onClose={() => { if (!saveMutation.isPending) setDrawerOpen(false); }}
        title={editing ? 'Edit Program Studi' : 'Tambah Program Studi'}
        subtitle={editing ? `Memperbarui ${editing.jenjang} ${editing.nama}` : 'Lengkapi identitas program studi baru.'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDrawerOpen(false)} disabled={saveMutation.isPending}>
              Batal
            </Button>
            <Button onClick={submit} loading={saveMutation.isPending}>
              {editing ? 'Simpan Perubahan' : 'Simpan Program Studi'}
            </Button>
          </>
        }
      >
        <form className="stack" style={{ gap: 16 }} onSubmit={submit}>
          {serverError ? <Alert tone="danger" icon={AlertTriangle}>{serverError}</Alert> : null}
          <Input
            label="Nama Program Studi"
            required
            placeholder="Contoh: Teknik Elektro"
            error={errors.nama?.message}
            {...register('nama', { required: 'Nama program studi wajib diisi' })}
          />
          <div className="form-grid">
            <Select
              label="Jenjang"
              required
              error={errors.jenjang?.message}
              {...register('jenjang', { required: 'Jenjang wajib dipilih' })}
            >
              {jenjangOptions.map((jenjang) => (
                <option key={jenjang} value={jenjang}>{jenjang}</option>
              ))}
            </Select>
            <Input
              label="Kode"
              required
              placeholder="Contoh: TE-S1"
              error={errors.kode?.message}
              {...register('kode', { required: 'Kode wajib diisi' })}
            />
          </div>
          <Select
            label="Jurusan"
            hint="Kosongkan bila program studi tidak berada di bawah jurusan tertentu (misalnya PPI)."
            error={errors.jurusan_id?.message}
            {...register('jurusan_id')}
          >
            <option value="">— Tanpa jurusan —</option>
            {jurusanList.map((jurusan) => (
              <option key={jurusan.id} value={jurusan.id}>{jurusan.nama}</option>
            ))}
          </Select>
          <label className="checkbox-row" style={{ padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 13 }}>
            <input type="checkbox" {...register('is_war_eligible')} />
            <span>
              <strong>Peserta War</strong>
              <br />
              <span className="muted" style={{ fontSize: 12.5 }}>Dapat memiliki akun Staff Prodi dan mengajukan booking ruangan.</span>
            </span>
          </label>
          <p className="muted" style={{ fontSize: 12.5 }}>
            Program studi yang masih memiliki akun atau riwayat booking tidak dapat dihapus.
          </p>
        </form>
      </SlideOver>

      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && deleteMutation.mutate(deleting)}
        loading={deleteMutation.isPending}
        title="Hapus Program Studi?"
        description={
          deleting ? (
            <>
              Program studi <strong>{deleting.jenjang} {deleting.nama}</strong> akan dihapus permanen.
            </>
          ) : null
        }
        confirmLabel="Hapus Program Studi"
      />
    </div>
  );
}
