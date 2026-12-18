import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, BookOpenCheck, Edit3, Plus, Search, Trash2 } from 'lucide-react';
import { api, parseApiError } from '@/lib/api';
import type { Jurusan } from '@/lib/types';
import {
  Alert,
  Button,
  ConfirmDialog,
  EmptyState,
  Input,
  SectionCard,
  SlideOver,
  TableSkeleton,
} from '@/components/ui';
import { useToastStore } from '@/stores/toast';
import { applyServerFieldErrors, nullableString } from '@/lib/forms';

interface FormValues {
  nama: string;
  nama_singkat: string;
  kode: string;
  gedung_utama: string;
}

export default function MasterJurusanPage() {
  const queryClient = useQueryClient();
  const toast = useToastStore();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<Jurusan | null>(null);
  const [deleting, setDeleting] = useState<Jurusan | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const { data = [], isLoading, isError, refetch } = useQuery({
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
    defaultValues: { nama: '', nama_singkat: '', kode: '', gedung_utama: '' },
  });

  useEffect(() => {
    if (drawerOpen) {
      setServerError(null);
      reset({
        nama: editing?.nama ?? '',
        nama_singkat: editing?.nama_singkat ?? '',
        kode: editing?.kode ?? '',
        gedung_utama: editing?.gedung_utama ?? '',
      });
    }
  }, [drawerOpen, editing, reset]);

  const saveMutation = useMutation({
    mutationFn: async (values: FormValues) => {
      const payload = { ...values, gedung_utama: nullableString(values.gedung_utama) };
      if (editing) {
        await api.put(`/jurusan/${editing.id}`, payload);
      } else {
        await api.post('/jurusan', payload);
      }
    },
    onSuccess: () => {
      toast.success(editing ? 'Jurusan berhasil diperbarui.' : 'Jurusan berhasil ditambahkan.');
      queryClient.invalidateQueries({ queryKey: ['jurusan'] });
      setDrawerOpen(false);
    },
    onError: (error) => {
      const parsed = parseApiError(error);
      setServerError(parsed.message);
      applyServerFieldErrors(setError, parsed.fieldErrors);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (item: Jurusan) => {
      await api.delete(`/jurusan/${item.id}`);
    },
    onSuccess: () => {
      toast.success('Jurusan berhasil dihapus.');
      queryClient.invalidateQueries({ queryKey: ['jurusan'] });
      setDeleting(null);
    },
    onError: (error) => {
      toast.error('Gagal menghapus jurusan', parseApiError(error).message);
      setDeleting(null);
    },
  });

  const filtered = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    if (!keyword) return data;
    return data.filter((item) =>
      [item.nama, item.nama_singkat, item.kode, item.gedung_utama ?? ''].some((value) =>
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
          <h1 className="page-title">Master Jurusan</h1>
          <p className="page-desc">Kelola data jurusan Fakultas Teknik yang menjadi induk program studi dan ruangan.</p>
        </div>
        <div className="page-actions">
          <Button
            icon={Plus}
            onClick={() => {
              setEditing(null);
              setDrawerOpen(true);
            }}
          >
            Tambah Jurusan
          </Button>
        </div>
      </div>

      <SectionCard
        title="Daftar Jurusan"
        subtitle={isLoading ? 'Memuat…' : `${filtered.length} dari ${data.length} jurusan`}
        noPad
      >
        <div className="card-pad" style={{ paddingBottom: 12 }}>
          <Input
            fieldClassName="field-search"
            icon={Search}
            placeholder="Cari nama, kode, atau gedung utama…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label="Cari jurusan"
          />
        </div>
        {isLoading ? (
          <div className="card-pad">
            <TableSkeleton rows={6} cols={5} />
          </div>
        ) : isError ? (
          <EmptyState
            title="Gagal memuat jurusan"
            description="Data jurusan tidak dapat diambil."
            action={<Button variant="secondary" onClick={() => refetch()}>Coba lagi</Button>}
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={BookOpenCheck}
            title={search ? 'Jurusan tidak ditemukan' : 'Belum ada jurusan'}
            description={search ? 'Coba kata kunci lain.' : 'Tambahkan jurusan pertama untuk memulai.'}
            action={
              !search ? (
                <Button size="sm" icon={Plus} onClick={() => { setEditing(null); setDrawerOpen(true); }}>
                  Tambah Jurusan
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="table-wrap table-cards" style={{ border: 0, borderRadius: 0 }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Nama Jurusan</th>
                  <th>Kode</th>
                  <th>Gedung Utama</th>
                  <th className="num">Prodi</th>
                  <th className="num">Ruangan</th>
                  <th style={{ textAlign: 'right' }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => (
                  <tr key={item.id}>
                    <td data-label="Nama Jurusan">
                      <div className="cell-primary">{item.nama}</div>
                      <div className="cell-sub">{item.nama_singkat}</div>
                    </td>
                    <td data-label="Kode" className="mono">{item.kode}</td>
                    <td data-label="Gedung Utama">{item.gedung_utama ?? '-'}</td>
                    <td data-label="Prodi" className="num mono">{item.jumlah_prodi ?? 0}</td>
                    <td data-label="Ruangan" className="num mono">{item.jumlah_ruangan ?? 0}</td>
                    <td data-label="">
                      <div className="table-actions">
                        <Button
                          variant="secondary"
                          size="sm"
                          className="btn-icon"
                          icon={Edit3}
                          title="Edit jurusan"
                          aria-label={`Edit ${item.nama}`}
                          onClick={() => { setEditing(item); setDrawerOpen(true); }}
                        />
                        <Button
                          variant="outline-danger"
                          size="sm"
                          className="btn-icon"
                          icon={Trash2}
                          title="Hapus jurusan"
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
        title={editing ? 'Edit Jurusan' : 'Tambah Jurusan'}
        subtitle={editing ? `Memperbarui data ${editing.nama}` : 'Lengkapi identitas jurusan baru.'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDrawerOpen(false)} disabled={saveMutation.isPending}>
              Batal
            </Button>
            <Button onClick={submit} loading={saveMutation.isPending}>
              {editing ? 'Simpan Perubahan' : 'Simpan Jurusan'}
            </Button>
          </>
        }
      >
        <form className="stack" style={{ gap: 16 }} onSubmit={submit}>
          {serverError ? (
            <Alert tone="danger" icon={AlertTriangle}>{serverError}</Alert>
          ) : null}
          <Input
            label="Nama Jurusan"
            required
            placeholder="Contoh: Teknik Elektro"
            error={errors.nama?.message}
            {...register('nama', { required: 'Nama jurusan wajib diisi' })}
          />
          <div className="form-grid">
            <Input
              label="Nama Singkat"
              required
              placeholder="Contoh: Elektro"
              error={errors.nama_singkat?.message}
              {...register('nama_singkat', { required: 'Nama singkat wajib diisi' })}
            />
            <Input
              label="Kode"
              required
              placeholder="Contoh: TE"
              error={errors.kode?.message}
              {...register('kode', { required: 'Kode wajib diisi' })}
            />
          </div>
          <Input
            label="Gedung Utama"
            placeholder="Contoh: Gedung H Fakultas Teknik"
            error={errors.gedung_utama?.message}
            {...register('gedung_utama')}
          />
          <p className="muted" style={{ fontSize: 12.5 }}>
            Jurusan yang masih memiliki prodi, gedung, atau ruangan terkait tidak dapat dihapus.
          </p>
        </form>
      </SlideOver>

      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && deleteMutation.mutate(deleting)}
        loading={deleteMutation.isPending}
        title="Hapus Jurusan?"
        description={
          deleting ? (
            <>
              Jurusan <strong>{deleting.nama}</strong> akan dihapus permanen. Tindakan ini tidak dapat dibatalkan.
            </>
          ) : null
        }
        confirmLabel="Hapus Jurusan"
      />
    </div>
  );
}
