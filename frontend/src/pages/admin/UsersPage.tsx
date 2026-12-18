import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Check,
  Edit3,
  KeyRound,
  Mail,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import { api, parseApiError } from '@/lib/api';
import type { PaginationMeta, Prodi, User } from '@/lib/types';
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
  SlideOver,
  TableSkeleton,
} from '@/components/ui';
import { useToastStore } from '@/stores/toast';
import { formatDate, formatDateTime, formatNumber } from '@/lib/format';

function useDebounced<T>(value: T, delay = 350): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

export default function UsersPage() {
  const queryClient = useQueryClient();
  const toast = useToastStore();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [activeFilter, setActiveFilter] = useState('');
  const debouncedSearch = useDebounced(search);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [resetTarget, setResetTarget] = useState<User | null>(null);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, roleFilter, activeFilter]);

  const params = useMemo(() => {
    const query: Record<string, string | number> = { page, per_page: 15 };
    if (debouncedSearch.trim()) query.search = debouncedSearch.trim();
    if (roleFilter) query.role = roleFilter;
    if (activeFilter) query.is_active = activeFilter;
    return query;
  }, [page, debouncedSearch, roleFilter, activeFilter]);

  const listQuery = useQuery({
    queryKey: ['users', 'list', params],
    queryFn: async () => {
      const res = await api.get('/users', { params });
      return {
        items: (res.data.data ?? []) as User[],
        meta: (res.data.meta ?? null) as PaginationMeta | null,
      };
    },
    placeholderData: (previous) => previous,
  });

  const { data: prodiList = [] } = useQuery({
    queryKey: ['prodi', 'all'],
    queryFn: async () => (await api.get('/prodi')).data.data as Prodi[],
  });

  const eligibleProdi = useMemo(() => prodiList.filter((prodi) => prodi.is_war_eligible), [prodiList]);

  const resetMutation = useMutation({
    mutationFn: async (user: User) => {
      const res = await api.post(`/users/${user.id}/reset-password`);
      return res.data.message as string;
    },
    onSuccess: (message) => {
      toast.success(message || 'Link reset password telah dikirim.');
      setResetTarget(null);
      queryClient.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (error) => {
      toast.error('Gagal mengirim link reset password', parseApiError(error).message);
      setResetTarget(null);
    },
  });

  const items = listQuery.data?.items ?? [];
  const meta = listQuery.data?.meta ?? null;
  const hasFilter = Boolean(search || roleFilter || activeFilter);
  const activeTotal = items.filter((item) => item.is_active).length;

  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Manajemen Pengguna</h1>
          <p className="page-desc">
            Kelola akun Staff Prodi peserta War. Setiap program studi hanya dapat memiliki satu akun Staff Prodi aktif.
            Password sementara dan link reset dikirim ke email terdaftar.
          </p>
        </div>
        <div className="page-actions">
          <Button
            icon={Plus}
            onClick={() => {
              setEditing(null);
              setDrawerOpen(true);
            }}
          >
            Tambah Akun Staff Prodi
          </Button>
        </div>
      </div>

      <SectionCard>
        <div className="toolbar" style={{ marginBottom: 0 }}>
          <Input
            fieldClassName="field-search"
            icon={Search}
            placeholder="Cari nama atau email…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label="Cari pengguna"
          />
          <Select label="Peran" value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)}>
            <option value="">Semua peran</option>
            <option value="staff_prodi">Staff Prodi</option>
            <option value="staff_dekanat">Staff Dekanat</option>
          </Select>
          <Select label="Status" value={activeFilter} onChange={(event) => setActiveFilter(event.target.value)}>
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
              setRoleFilter('');
              setActiveFilter('');
            }}
          >
            Reset
          </Button>
        </div>
      </SectionCard>

      <SectionCard
        title="Daftar Pengguna"
        subtitle={
          meta
            ? `${formatNumber(meta.total)} pengguna ditemukan${items.length > 0 ? ` • ${activeTotal} aktif pada halaman ini` : ''}`
            : 'Memuat data pengguna…'
        }
        noPad
      >
        {listQuery.isLoading ? (
          <div className="card-pad">
            <TableSkeleton rows={7} cols={5} />
          </div>
        ) : listQuery.isError ? (
          <EmptyState
            title="Gagal memuat pengguna"
            description="Data pengguna tidak dapat diambil saat ini."
            action={
              <Button variant="secondary" onClick={() => listQuery.refetch()}>
                Coba lagi
              </Button>
            }
          />
        ) : items.length === 0 ? (
          <EmptyState
            icon={Users}
            title={hasFilter ? 'Pengguna tidak ditemukan' : 'Belum ada pengguna'}
            description={
              hasFilter
                ? 'Coba ubah atau reset filter pencarian.'
                : 'Tambahkan akun Staff Prodi untuk prodi peserta War.'
            }
            action={
              !hasFilter ? (
                <Button
                  size="sm"
                  icon={Plus}
                  onClick={() => {
                    setEditing(null);
                    setDrawerOpen(true);
                  }}
                >
                  Tambah Akun Staff Prodi
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setSearch('');
                    setRoleFilter('');
                    setActiveFilter('');
                  }}
                >
                  Reset filter
                </Button>
              )
            }
          />
        ) : (
          <>
            <div className="table-wrap table-cards" style={{ border: 0, borderRadius: 0 }}>
              <table className="data-table" style={{ minWidth: 920 }}>
                <thead>
                  <tr>
                    <th>Pengguna</th>
                    <th>Peran</th>
                    <th>Program Studi</th>
                    <th>Status</th>
                    <th>Keterangan</th>
                    <th style={{ textAlign: 'right' }}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td data-label="Pengguna">
                        <div className="cell-primary">{item.name}</div>
                        <div className="cell-sub">{item.email}</div>
                      </td>
                      <td data-label="Peran">
                        {item.role === 'staff_dekanat' ? (
                          <Badge tone="gold">
                            <ShieldCheck size={12} /> Staff Dekanat
                          </Badge>
                        ) : (
                          <Badge tone="accent">{item.role_label ?? 'Staff Prodi'}</Badge>
                        )}
                      </td>
                      <td data-label="Program Studi">
                        {item.prodi ? (
                          <>
                            <div className="cell-primary" style={{ fontWeight: 600 }}>
                              {item.prodi.jenjang} {item.prodi.nama}
                            </div>
                            <div className="cell-sub">{item.prodi.jurusan?.nama ?? 'Tanpa jurusan'}</div>
                          </>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td data-label="Status">
                        {item.is_active ? (
                          <Badge tone="success" dot>
                            Aktif
                          </Badge>
                        ) : (
                          <Badge tone="danger" dot>
                            Nonaktif
                          </Badge>
                        )}
                      </td>
                      <td data-label="Keterangan">
                        {item.must_change_password ? (
                          <Badge tone="warning">Wajib ganti password</Badge>
                        ) : (
                          <span className="muted" style={{ fontSize: 12.5 }}>
                            Dibuat {formatDate(item.created_at, 'dd MMM yyyy')}
                          </span>
                        )}
                      </td>
                      <td data-label="">
                        <div className="table-actions">
                          <Button
                            variant="secondary"
                            size="sm"
                            className="btn-icon"
                            icon={Edit3}
                            title="Edit pengguna"
                            aria-label={`Edit ${item.name}`}
                            onClick={() => {
                              setEditing(item);
                              setDrawerOpen(true);
                            }}
                          />
                          {item.is_active ? (
                            <Button
                              variant="soft"
                              size="sm"
                              className="btn-icon"
                              icon={KeyRound}
                              title="Kirim link reset password"
                              aria-label={`Reset password ${item.name}`}
                              onClick={() => setResetTarget(item)}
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

      <UserFormDrawer
        open={drawerOpen}
        editing={editing}
        eligibleProdi={eligibleProdi}
        onClose={() => setDrawerOpen(false)}
        onSaved={() => {
          queryClient.invalidateQueries({ queryKey: ['users'] });
          setDrawerOpen(false);
        }}
      />

      <ConfirmDialog
        open={resetTarget !== null}
        onClose={() => {
          if (!resetMutation.isPending) setResetTarget(null);
        }}
        onConfirm={() => resetTarget && resetMutation.mutate(resetTarget)}
        loading={resetMutation.isPending}
        tone="primary"
        icon={KeyRound}
        title="Kirim Link Reset Password?"
        description={
          resetTarget ? (
            <>
              Link reset password akan dikirim ke email <strong>{resetTarget.email}</strong> milik{' '}
              <strong>{resetTarget.name}</strong>. Pengguna perlu mengganti password melalui tautan tersebut sebelum
              masa berlaku habis.
            </>
          ) : null
        }
        confirmLabel="Kirim Link Reset"
      />
    </div>
  );
}

/* ------------------------------- Form drawer ------------------------------- */

interface FormState {
  name: string;
  email: string;
  prodi_id: string;
  is_active: boolean;
}

function UserFormDrawer({
  open,
  editing,
  eligibleProdi,
  onClose,
  onSaved,
}: {
  open: boolean;
  editing: User | null;
  eligibleProdi: Prodi[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToastStore();
  const [form, setForm] = useState<FormState>({ name: '', email: '', prodi_id: '', is_active: true });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFieldErrors({});
    setServerError(null);
    setForm({
      name: editing?.name ?? '',
      email: editing?.email ?? '',
      prodi_id: editing?.prodi_id ? String(editing.prodi_id) : '',
      is_active: editing?.is_active ?? true,
    });
  }, [open, editing]);

  const isEdit = editing !== null;
  const isDekanatTarget = editing?.role === 'staff_dekanat';

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload: Record<string, unknown> = {
        name: form.name.trim(),
        email: form.email.trim(),
      };
      if (!isDekanatTarget) {
        payload.prodi_id = form.prodi_id ? Number(form.prodi_id) : null;
      }
      if (isEdit) {
        payload.is_active = form.is_active;
        await api.put(`/users/${editing!.id}`, payload);
      } else {
        await api.post('/users', payload);
      }
    },
    onSuccess: () => {
      toast.success(
        isEdit ? 'Data pengguna berhasil diperbarui.' : 'Akun Staff Prodi berhasil dibuat.',
        isEdit ? undefined : 'Password sementara telah dikirim ke email terdaftar.',
      );
      onSaved();
    },
    onError: (error) => {
      const parsed = parseApiError(error);
      setServerError(parsed.message);
      setFieldErrors(parsed.fieldErrors ?? {});
    },
  });

  const submit = () => {
    setServerError(null);
    const errors: Record<string, string> = {};
    if (!form.name.trim()) errors.name = 'Nama lengkap wajib diisi.';
    if (!form.email.trim()) errors.email = 'Email wajib diisi.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errors.email = 'Format email tidak valid.';
    if (!isDekanatTarget && !form.prodi_id) errors.prodi_id = 'Program studi wajib dipilih.';
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;
    saveMutation.mutate();
  };

  return (
    <SlideOver
      open={open}
      onClose={() => {
        if (!saveMutation.isPending) onClose();
      }}
      title={isEdit ? 'Edit Pengguna' : 'Tambah Akun Staff Prodi'}
      subtitle={
        isEdit
          ? `Memperbarui akun ${editing?.email ?? ''}`
          : 'Akun baru dibuat dengan password sementara yang dikirim ke email terdaftar dan wajib diganti saat login pertama.'
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saveMutation.isPending}>
            Batal
          </Button>
          <Button onClick={submit} loading={saveMutation.isPending} icon={Check}>
            {isEdit ? 'Simpan Perubahan' : 'Buat Akun'}
          </Button>
        </>
      }
    >
      <div className="stack" style={{ gap: 16 }}>
        {serverError ? (
          <Alert tone="danger" icon={AlertTriangle}>
            {serverError}
          </Alert>
        ) : null}

        {!isEdit ? (
          <Alert tone="info" icon={Mail}>
            Password sementara akan dibuat otomatis dan dikirim ke email pengguna. Pengguna wajib mengganti password
            saat pertama kali masuk.
          </Alert>
        ) : null}

        <Input
          label="Nama Lengkap"
          required
          placeholder="Contoh: Budi Santoso"
          value={form.name}
          onChange={(event) => setForm({ ...form, name: event.target.value })}
          error={fieldErrors.name}
          maxLength={255}
          autoFocus
        />
        <Input
          label="Email"
          type="email"
          required
          placeholder="Contoh: staff.elektro@ft.unila.ac.id"
          value={form.email}
          onChange={(event) => setForm({ ...form, email: event.target.value })}
          error={fieldErrors.email}
          maxLength={255}
        />

        {!isDekanatTarget ? (
          <Select
            label="Program Studi"
            required
            value={form.prodi_id}
            onChange={(event) => setForm({ ...form, prodi_id: event.target.value, email: form.email })}
            error={fieldErrors.prodi_id}
            hint={
              isEdit
                ? 'Mengganti prodi hanya dapat dilakukan ke prodi peserta War yang belum memiliki akun aktif.'
                : 'Hanya prodi peserta War yang dapat memiliki akun Staff Prodi.'
            }
          >
            <option value="">Pilih program studi</option>
            {eligibleProdi.map((prodi) => (
              <option key={prodi.id} value={prodi.id}>
                {prodi.jenjang} {prodi.nama}
                {prodi.jurusan ? ` — ${prodi.jurusan.nama}` : ''}
              </option>
            ))}
          </Select>
        ) : (
          <div className="detail-list">
            <div className="detail-row">
              <span className="detail-key">Peran</span>
              <span className="detail-val">Staff Dekanat</span>
            </div>
            <div className="detail-row">
              <span className="detail-key">Program Studi</span>
              <span className="detail-val">Tidak terikat prodi</span>
            </div>
          </div>
        )}

        {isEdit ? (
          <label
            className="checkbox-row"
            style={{ padding: '11px 13px', border: '1px solid var(--border)', borderRadius: 13 }}
          >
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(event) => setForm({ ...form, is_active: event.target.checked })}
            />
            <span>
              <strong>{form.is_active ? 'Akun aktif' : 'Akun nonaktif'}</strong>
              <br />
              <span className="muted" style={{ fontSize: 12.5 }}>
                {form.is_active ? (
                  <>
                    <UserCheck size={12} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }} />
                    Pengguna dapat login dan menggunakan sistem.
                  </>
                ) : (
                  <>
                    <UserX size={12} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }} />
                    Pengguna tidak dapat login. Riwayat booking tetap tersimpan.
                  </>
                )}
              </span>
            </span>
          </label>
        ) : null}

        {isEdit ? (
          <p className="muted" style={{ fontSize: 12.5 }}>
            Terakhir diperbarui {formatDateTime(editing?.created_at)} • Gunakan tombol reset password pada tabel untuk
            mengirim tautan reset ke email pengguna.
          </p>
        ) : null}
      </div>
    </SlideOver>
  );
}
