import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, DoorOpen, Edit3, Plus, RotateCcw, Search, Trash2 } from 'lucide-react';
import { api, parseApiError } from '@/lib/api';
import type { Gedung, Jurusan, PaginationMeta, Ruangan } from '@/lib/types';
import {
  Alert,
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  Input,
  Pagination,
  SectionCard,
  Select,
  Skeleton,
  SlideOver,
  TableSkeleton,
  Textarea,
} from '@/components/ui';
import { useToastStore } from '@/stores/toast';
import { applyServerFieldErrors, nullableString } from '@/lib/forms';
import { formatNumber } from '@/lib/format';

interface FasilitasForm {
  tv: number;
  papan_tulis: number;
  ac: number;
  proyektor: number;
  gorden_layar: boolean;
  kursi_mahasiswa: number;
  meja_dosen: number;
  kipas_angin: number;
  jaringan_internet: boolean;
}

interface FormValues {
  nama: string;
  kode: string;
  gedung_id: string;
  jurusan_id: string;
  lantai: string;
  kapasitas: number;
  kondisi: 'baik' | 'rusak_ringan' | 'rusak_berat';
  is_active: boolean;
  catatan: string;
  fasilitas: FasilitasForm;
}

const defaultFasilitas: FasilitasForm = {
  tv: 0,
  papan_tulis: 0,
  ac: 0,
  proyektor: 0,
  gorden_layar: false,
  kursi_mahasiswa: 0,
  meja_dosen: 0,
  kipas_angin: 0,
  jaringan_internet: false,
};

const defaultValues: FormValues = {
  nama: '',
  kode: '',
  gedung_id: '',
  jurusan_id: '',
  lantai: '1',
  kapasitas: 30,
  kondisi: 'baik',
  is_active: true,
  catatan: '',
  fasilitas: defaultFasilitas,
};

const numberFromInput = {
  setValueAs: (value: unknown) => (value === '' || value === null || value === undefined ? 0 : Number(value)),
};

function kondisiBadge(kondisi: string) {
  if (kondisi === 'baik') return <Badge tone="success">Baik</Badge>;
  if (kondisi === 'rusak_ringan') return <Badge tone="warning">Rusak Ringan</Badge>;
  return <Badge tone="danger">Rusak Berat</Badge>;
}

function useDebounced<T>(value: T, delay = 350): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

export default function MasterRuanganPage() {
  const queryClient = useQueryClient();
  const toast = useToastStore();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [gedungFilter, setGedungFilter] = useState('');
  const [jurusanFilter, setJurusanFilter] = useState('');
  const [kondisiFilter, setKondisiFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const debouncedSearch = useDebounced(search);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<Ruangan | null>(null);
  const [deleting, setDeleting] = useState<Ruangan | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, gedungFilter, jurusanFilter, kondisiFilter, statusFilter]);

  const params = useMemo(() => {
    const query: Record<string, string | number> = { page, per_page: 25 };
    if (debouncedSearch.trim()) query.search = debouncedSearch.trim();
    if (gedungFilter) query.gedung_id = gedungFilter;
    if (jurusanFilter) query.jurusan_id = jurusanFilter;
    if (kondisiFilter) query.kondisi = kondisiFilter;
    if (statusFilter) query.is_active = statusFilter;
    return query;
  }, [page, debouncedSearch, gedungFilter, jurusanFilter, kondisiFilter, statusFilter]);

  const listQuery = useQuery({
    queryKey: ['ruangan', 'list', params],
    queryFn: async () => {
      const res = await api.get('/ruangan', { params });
      return {
        items: (res.data.data ?? []) as Ruangan[],
        meta: (res.data.meta ?? null) as PaginationMeta | null,
      };
    },
    placeholderData: (previous) => previous,
  });

  const { data: gedungList = [] } = useQuery({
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
  } = useForm<FormValues>({ defaultValues });

  useEffect(() => {
    if (!drawerOpen) return;
    setServerError(null);
    if (editing) {
      reset({
        nama: editing.nama,
        kode: editing.kode,
        gedung_id: String(editing.gedung_id),
        jurusan_id: String(editing.jurusan_id),
        lantai: editing.lantai,
        kapasitas: editing.kapasitas,
        kondisi: editing.kondisi,
        is_active: editing.is_active,
        catatan: editing.catatan ?? '',
        fasilitas: { ...defaultFasilitas, ...(editing.fasilitas as Partial<FasilitasForm>) },
      });
    } else {
      reset(defaultValues);
    }
  }, [drawerOpen, editing, reset]);

  const saveMutation = useMutation({
    mutationFn: async (values: FormValues) => {
      const payload = {
        nama: values.nama,
        kode: values.kode,
        gedung_id: Number(values.gedung_id),
        jurusan_id: Number(values.jurusan_id),
        lantai: values.lantai,
        kapasitas: Number(values.kapasitas),
        kondisi: values.kondisi,
        is_active: Boolean(values.is_active),
        catatan: nullableString(values.catatan),
        fasilitas: {
          tv: Number(values.fasilitas.tv) || 0,
          papan_tulis: Number(values.fasilitas.papan_tulis) || 0,
          ac: Number(values.fasilitas.ac) || 0,
          proyektor: Number(values.fasilitas.proyektor) || 0,
          gorden_layar: Boolean(values.fasilitas.gorden_layar),
          kursi_mahasiswa: Number(values.fasilitas.kursi_mahasiswa) || 0,
          meja_dosen: Number(values.fasilitas.meja_dosen) || 0,
          kipas_angin: Number(values.fasilitas.kipas_angin) || 0,
          jaringan_internet: Boolean(values.fasilitas.jaringan_internet),
        },
      };
      if (editing) {
        await api.put(`/ruangan/${editing.id}`, payload);
      } else {
        await api.post('/ruangan', payload);
      }
    },
    onSuccess: () => {
      toast.success(editing ? 'Ruangan berhasil diperbarui.' : 'Ruangan berhasil ditambahkan.');
      queryClient.invalidateQueries({ queryKey: ['ruangan'] });
      queryClient.invalidateQueries({ queryKey: ['gedung'] });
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
    mutationFn: async (item: Ruangan) => {
      await api.delete(`/ruangan/${item.id}`);
    },
    onSuccess: () => {
      toast.success('Ruangan berhasil dihapus.');
      queryClient.invalidateQueries({ queryKey: ['ruangan'] });
      setDeleting(null);
    },
    onError: (error) => {
      toast.error('Gagal menghapus ruangan', parseApiError(error).message);
      setDeleting(null);
    },
  });

  const submit = handleSubmit((values) => {
    setServerError(null);
    saveMutation.mutate(values);
  });

  const items = listQuery.data?.items ?? [];
  const meta = listQuery.data?.meta ?? null;
  const hasFilter = Boolean(search || gedungFilter || jurusanFilter || kondisiFilter || statusFilter);

  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Master Ruangan</h1>
          <p className="page-desc">
            Kelola data ruangan, kapasitas, kondisi, dan fasilitas. Ruangan yang sudah memiliki slot atau riwayat
            booking tidak dapat dihapus — nonaktifkan saja bila tidak digunakan.
          </p>
        </div>
        <div className="page-actions">
          <Button icon={Plus} onClick={() => { setEditing(null); setDrawerOpen(true); }}>
            Tambah Ruangan
          </Button>
        </div>
      </div>

      <SectionCard>
        <div className="toolbar" style={{ marginBottom: 0 }}>
          <Input
            fieldClassName="field-search"
            icon={Search}
            placeholder="Cari nama atau kode ruangan…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label="Cari ruangan"
          />
          <Select label="Gedung" value={gedungFilter} onChange={(event) => setGedungFilter(event.target.value)}>
            <option value="">Semua gedung</option>
            {gedungList.map((item) => (
              <option key={item.id} value={item.id}>{item.nama}</option>
            ))}
          </Select>
          <Select label="Jurusan" value={jurusanFilter} onChange={(event) => setJurusanFilter(event.target.value)}>
            <option value="">Semua jurusan</option>
            {jurusanList.map((item) => (
              <option key={item.id} value={item.id}>{item.nama}</option>
            ))}
          </Select>
          <Select label="Kondisi" value={kondisiFilter} onChange={(event) => setKondisiFilter(event.target.value)}>
            <option value="">Semua kondisi</option>
            <option value="baik">Baik</option>
            <option value="rusak_ringan">Rusak Ringan</option>
            <option value="rusak_berat">Rusak Berat</option>
          </Select>
          <Select label="Status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
            <option value="">Semua status</option>
            <option value="1">Aktif</option>
            <option value="0">Nonaktif</option>
          </Select>
          <Button
            variant="ghost"
            icon={RotateCcw}
            disabled={!hasFilter}
            onClick={() => {
              setSearch('');
              setGedungFilter('');
              setJurusanFilter('');
              setKondisiFilter('');
              setStatusFilter('');
            }}
          >
            Reset
          </Button>
        </div>
      </SectionCard>

      <SectionCard
        title="Daftar Ruangan"
        subtitle={meta ? `${formatNumber(meta.total)} ruangan ditemukan` : 'Memuat data ruangan…'}
        noPad
      >
        {listQuery.isLoading ? (
          <div className="card-pad"><TableSkeleton rows={8} cols={5} /></div>
        ) : listQuery.isError ? (
          <EmptyState
            title="Gagal memuat ruangan"
            description="Data ruangan tidak dapat diambil."
            action={<Button variant="secondary" onClick={() => listQuery.refetch()}>Coba lagi</Button>}
          />
        ) : items.length === 0 ? (
          <EmptyState
            icon={DoorOpen}
            title={hasFilter ? 'Tidak ada ruangan yang cocok' : 'Belum ada ruangan'}
            description={hasFilter ? 'Coba ubah atau reset filter.' : 'Tambahkan ruangan pertama.'}
          />
        ) : (
          <>
            <div className="table-wrap table-cards" style={{ border: 0, borderRadius: 0 }}>
              <table className="data-table" style={{ minWidth: 820 }}>
                <thead>
                  <tr>
                    <th>Ruangan</th>
                    <th>Gedung</th>
                    <th>Jurusan</th>
                    <th className="num">Kapasitas</th>
                    <th>Kondisi</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td data-label="Ruangan">
                        <div className="cell-primary">{item.nama}</div>
                        <div className="cell-sub mono">
                          {item.kode} • Lantai {item.lantai}
                        </div>
                      </td>
                      <td data-label="Gedung">{item.gedung?.nama ?? '-'}</td>
                      <td data-label="Jurusan">{item.jurusan?.nama ?? '-'}</td>
                      <td data-label="Kapasitas" className="num mono">{formatNumber(item.kapasitas)}</td>
                      <td data-label="Kondisi">{kondisiBadge(item.kondisi)}</td>
                      <td data-label="Status">
                        {item.is_active ? (
                          <Badge tone="success" dot>Aktif</Badge>
                        ) : (
                          <Badge tone="danger" dot>Nonaktif</Badge>
                        )}
                      </td>
                      <td data-label="">
                        <div className="table-actions">
                          <Button
                            variant="secondary"
                            size="sm"
                            className="btn-icon"
                            icon={Edit3}
                            title="Edit ruangan"
                            aria-label={`Edit ${item.nama}`}
                            onClick={() => { setEditing(item); setDrawerOpen(true); }}
                          />
                          <Button
                            variant="outline-danger"
                            size="sm"
                            className="btn-icon"
                            icon={Trash2}
                            title="Hapus ruangan"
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
            <div className="card-pad" style={{ paddingTop: 4 }}>
              <Pagination meta={meta} onPageChange={setPage} />
            </div>
          </>
        )}
      </SectionCard>

      <SlideOver
        open={drawerOpen}
        onClose={() => { if (!saveMutation.isPending) setDrawerOpen(false); }}
        title={editing ? 'Edit Ruangan' : 'Tambah Ruangan'}
        subtitle={editing ? `Memperbarui ${editing.nama} (${editing.kode})` : 'Lengkapi data ruangan baru.'}
        wide
        footer={
          <>
            <Button variant="secondary" onClick={() => setDrawerOpen(false)} disabled={saveMutation.isPending}>
              Batal
            </Button>
            <Button onClick={submit} loading={saveMutation.isPending}>
              {editing ? 'Simpan Perubahan' : 'Simpan Ruangan'}
            </Button>
          </>
        }
      >
        <form className="stack" style={{ gap: 18 }} onSubmit={submit}>
          {serverError ? <Alert tone="danger" icon={AlertTriangle}>{serverError}</Alert> : null}

          <div>
            <div className="field-label" style={{ marginBottom: 10 }}>Informasi Dasar</div>
            <div className="stack" style={{ gap: 14 }}>
              <div className="form-grid">
                <Input
                  label="Nama Ruangan"
                  required
                  placeholder="Contoh: Ruang Kuliah A1"
                  error={errors.nama?.message}
                  {...register('nama', { required: 'Nama ruangan wajib diisi' })}
                />
                <Input
                  label="Kode"
                  required
                  placeholder="Contoh: H.1.1"
                  error={errors.kode?.message}
                  {...register('kode', { required: 'Kode ruangan wajib diisi' })}
                />
              </div>
              <div className="form-grid">
                <Select
                  label="Gedung"
                  required
                  error={errors.gedung_id?.message}
                  {...register('gedung_id', { required: 'Gedung wajib dipilih' })}
                >
                  <option value="">Pilih gedung</option>
                  {gedungList.map((item) => (
                    <option key={item.id} value={item.id}>{item.nama}</option>
                  ))}
                </Select>
                <Select
                  label="Jurusan Pemilik"
                  required
                  hint="Jurusan pemilik menentukan pola 50% prioritas slot ruangan."
                  error={errors.jurusan_id?.message}
                  {...register('jurusan_id', { required: 'Jurusan wajib dipilih' })}
                >
                  <option value="">Pilih jurusan</option>
                  {jurusanList.map((item) => (
                    <option key={item.id} value={item.id}>{item.nama}</option>
                  ))}
                </Select>
              </div>
              <div className="form-grid-3">
                <Input
                  label="Lantai"
                  required
                  placeholder="Contoh: 1"
                  error={errors.lantai?.message}
                  {...register('lantai', { required: 'Lantai wajib diisi' })}
                />
                <Input
                  label="Kapasitas (kursi)"
                  type="number"
                  min={1}
                  max={10000}
                  required
                  error={errors.kapasitas?.message}
                  {...register('kapasitas', {
                    required: 'Kapasitas wajib diisi',
                    valueAsNumber: true,
                    min: { value: 1, message: 'Minimal 1 kursi' },
                  })}
                />
                <Select label="Kondisi" required {...register('kondisi', { required: true })}>
                  <option value="baik">Baik</option>
                  <option value="rusak_ringan">Rusak Ringan</option>
                  <option value="rusak_berat">Rusak Berat</option>
                </Select>
              </div>
              <label
                className="checkbox-row"
                style={{ padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 13 }}
              >
                <input type="checkbox" {...register('is_active')} />
                <span>
                  <strong>Ruangan aktif</strong>
                  <br />
                  <span className="muted" style={{ fontSize: 12.5 }}>
                    Ruangan nonaktif tidak ditampilkan pada kalender dan jadwal publik.
                  </span>
                </span>
              </label>
            </div>
          </div>

          <div>
            <div className="field-label" style={{ marginBottom: 10 }}>Fasilitas Ruangan</div>
            <div className="form-grid-3">
              <Input label="Jumlah TV" type="number" min={0} {...register('fasilitas.tv', numberFromInput)} />
              <Input label="Papan Tulis" type="number" min={0} {...register('fasilitas.papan_tulis', numberFromInput)} />
              <Input label="Jumlah AC" type="number" min={0} {...register('fasilitas.ac', numberFromInput)} />
              <Input label="Proyektor" type="number" min={0} {...register('fasilitas.proyektor', numberFromInput)} />
              <Input label="Kursi Mahasiswa" type="number" min={0} {...register('fasilitas.kursi_mahasiswa', numberFromInput)} />
              <Input label="Meja Dosen" type="number" min={0} {...register('fasilitas.meja_dosen', numberFromInput)} />
              <Input label="Kipas Angin" type="number" min={0} {...register('fasilitas.kipas_angin', numberFromInput)} />
            </div>
            <div className="row-wrap" style={{ gap: 18, marginTop: 12 }}>
              <label className="checkbox-row">
                <input type="checkbox" {...register('fasilitas.gorden_layar')} />
                Gorden / layar proyektor
              </label>
              <label className="checkbox-row">
                <input type="checkbox" {...register('fasilitas.jaringan_internet')} />
                Jaringan internet
              </label>
            </div>
          </div>

          <Textarea
            label="Catatan"
            placeholder="Catatan tambahan mengenai kondisi atau penggunaan ruangan (opsional)."
            error={errors.catatan?.message}
            {...register('catatan')}
          />
        </form>
      </SlideOver>

      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && deleteMutation.mutate(deleting)}
        loading={deleteMutation.isPending}
        title="Hapus Ruangan?"
        description={
          deleting ? (
            <>
              Ruangan <strong>{deleting.nama}</strong> ({deleting.kode}) akan dihapus permanen. Jika ruangan sudah
              memiliki slot atau riwayat booking, penghapusan akan ditolak — gunakan opsi nonaktifkan pada form edit.
            </>
          ) : null
        }
        confirmLabel="Hapus Ruangan"
      />
    </div>
  );
}
