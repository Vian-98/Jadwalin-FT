import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Building2, Edit3, Plus, Search, Trash2 } from 'lucide-react';
import { api, parseApiError } from '@/lib/api';
import type { Gedung, Jurusan } from '@/lib/types';
import {
  Alert,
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
  kode: string;
  jurusan_id: string;
}

export default function MasterGedungPage() {
  const queryClient = useQueryClient();
  const toast = useToastStore();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<Gedung | null>(null);
  const [deleting, setDeleting] = useState<Gedung | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const { data = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['gedung'],
    queryFn: async () => (await api.get('/gedung')).data.data as Gedung[],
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
  } = useForm<FormValues>({ defaultValues: { nama: '', kode: '', jurusan_id: '' } });

  useEffect(() => {
    if (drawerOpen) {
      setServerError(null);
      reset({
        nama: editing?.nama ?? '',
        kode: editing?.kode ?? '',
        jurusan_id: editing?.jurusan_id ? String(editing.jurusan_id) : '',
      });
    }
  }, [drawerOpen, editing, reset]);

  const saveMutation = useMutation({
    mutationFn: async (values: FormValues) => {
      const payload = {
        nama: values.nama,
        kode: values.kode,
        jurusan_id: values.jurusan_id ? Number(values.jurusan_id) : null,
      };
      if (editing) {
        await api.put(`/gedung/${editing.id}`, payload);
      } else {
        await api.post('/gedung', payload);
      }
    },
    onSuccess: () => {
      toast.success(editing ? 'Gedung berhasil diperbarui.' : 'Gedung berhasil ditambahkan.');
      queryClient.invalidateQueries({ queryKey: ['gedung'] });
      queryClient.invalidateQueries({ queryKey: ['ruangan'] });
      setDrawerOpen(false);
    },
    onError: (error) => {
      const parsed = parseApiError(error);
      setServerError(parsed.message);
      applyServerFieldErrors(setError, parsed.fieldErrors);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (item: Gedung) => {
      await api.delete(`/gedung/${item.id}`);
    },
    onSuccess: () => {
      toast.success('Gedung berhasil dihapus.');
      queryClient.invalidateQueries({ queryKey: ['gedung'] });
      setDeleting(null);
    },
    onError: (error) => {
      toast.error('Gagal menghapus gedung', parseApiError(error).message);
      setDeleting(null);
    },
  });

  const filtered = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    if (!keyword) return data;
    return data.filter((item) =>
      [item.nama, item.kode, item.jurusan?.nama ?? ''].some((value) => value.toLowerCase().includes(keyword)),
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
          <h1 className="page-title">Master Gedung</h1>
          <p className="page-desc">Kelola daftar gedung Fakultas Teknik yang menaungi ruangan-ruangan perkuliahan.</p>
        </div>
        <div className="page-actions">
          <Button icon={Plus} onClick={() => { setEditing(null); setDrawerOpen(true); }}>
            Tambah Gedung
          </Button>
        </div>
      </div>

      <SectionCard
        title="Daftar Gedung"
        subtitle={isLoading ? 'Memuat…' : `${filtered.length} dari ${data.length} gedung`}
        noPad
      >
        <div className="card-pad" style={{ paddingBottom: 12 }}>
          <Input
            fieldClassName="field-search"
            icon={Search}
            placeholder="Cari nama gedung, kode, atau jurusan…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label="Cari gedung"
          />
        </div>
        {isLoading ? (
          <div className="card-pad"><TableSkeleton rows={6} cols={4} /></div>
        ) : isError ? (
          <EmptyState
            title="Gagal memuat gedung"
            description="Data gedung tidak dapat diambil."
            action={<Button variant="secondary" onClick={() => refetch()}>Coba lagi</Button>}
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Building2}
            title={search ? 'Gedung tidak ditemukan' : 'Belum ada gedung'}
            description={search ? 'Coba kata kunci lain.' : 'Tambahkan gedung pertama.'}
            action={
              !search ? (
                <Button size="sm" icon={Plus} onClick={() => { setEditing(null); setDrawerOpen(true); }}>
                  Tambah Gedung
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="table-wrap table-cards" style={{ border: 0, borderRadius: 0 }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Nama Gedung</th>
                  <th>Kode</th>
                  <th>Jurusan Terkait</th>
                  <th className="num">Jumlah Ruangan</th>
                  <th style={{ textAlign: 'right' }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => (
                  <tr key={item.id}>
                    <td data-label="Nama Gedung"><div className="cell-primary">{item.nama}</div></td>
                    <td data-label="Kode" className="mono">{item.kode}</td>
                    <td data-label="Jurusan Terkait">{item.jurusan?.nama ?? '-'}</td>
                    <td data-label="Jumlah Ruangan" className="num mono">{item.jumlah_ruangan ?? 0}</td>
                    <td data-label="">
                      <div className="table-actions">
                        <Button
                          variant="secondary"
                          size="sm"
                          className="btn-icon"
                          icon={Edit3}
                          title="Edit gedung"
                          aria-label={`Edit ${item.nama}`}
                          onClick={() => { setEditing(item); setDrawerOpen(true); }}
                        />
                        <Button
                          variant="outline-danger"
                          size="sm"
                          className="btn-icon"
                          icon={Trash2}
                          title="Hapus gedung"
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
        title={editing ? 'Edit Gedung' : 'Tambah Gedung'}
        subtitle={editing ? `Memperbarui ${editing.nama}` : 'Lengkapi identitas gedung baru.'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDrawerOpen(false)} disabled={saveMutation.isPending}>
              Batal
            </Button>
            <Button onClick={submit} loading={saveMutation.isPending}>
              {editing ? 'Simpan Perubahan' : 'Simpan Gedung'}
            </Button>
          </>
        }
      >
        <form className="stack" style={{ gap: 16 }} onSubmit={submit}>
          {serverError ? <Alert tone="danger" icon={AlertTriangle}>{serverError}</Alert> : null}
          <Input
            label="Nama Gedung"
            required
            placeholder="Contoh: Gedung H Fakultas Teknik"
            error={errors.nama?.message}
            {...register('nama', { required: 'Nama gedung wajib diisi' })}
          />
          <Input
            label="Kode"
            required
            placeholder="Contoh: H"
            error={errors.kode?.message}
            {...register('kode', { required: 'Kode gedung wajib diisi' })}
          />
          <Select label="Jurusan Terkait" hint="Opsional." {...register('jurusan_id')}>
            <option value="">— Tidak terkait jurusan tertentu —</option>
            {jurusanList.map((jurusan) => (
              <option key={jurusan.id} value={jurusan.id}>{jurusan.nama}</option>
            ))}
          </Select>
          <p className="muted" style={{ fontSize: 12.5 }}>
            Gedung yang masih memiliki ruangan tidak dapat dihapus.
          </p>
        </form>
      </SlideOver>

      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && deleteMutation.mutate(deleting)}
        loading={deleteMutation.isPending}
        title="Hapus Gedung?"
        description={
          deleting ? (
            <>
              Gedung <strong>{deleting.nama}</strong> akan dihapus permanen.
            </>
          ) : null
        }
        confirmLabel="Hapus Gedung"
      />
    </div>
  );
}
