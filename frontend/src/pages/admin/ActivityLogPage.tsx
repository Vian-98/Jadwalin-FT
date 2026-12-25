import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Clock3,
  Globe,
  RotateCcw,
  Search,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { api } from '@/lib/api';
import type { ActivityLog, PaginationMeta } from '@/lib/types';
import {
  Badge,
  Button,
  EmptyState,
  Input,
  Pagination,
  SectionCard,
  Select,
  TableSkeleton,
  cn,
} from '@/components/ui';
import { formatDateTime, relativeTime } from '@/lib/format';

function useDebounced<T>(value: T, delay = 350): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

interface LogFilters {
  search: string;
  action: string;
  date_from: string;
  date_to: string;
}

const emptyFilters: LogFilters = { search: '', action: '', date_from: '', date_to: '' };

function actionTone(action: string): 'default' | 'success' | 'warning' | 'danger' | 'info' | 'accent' {
  if (action.includes('deleted') || action.includes('cancelled') || action.includes('nonaktif')) return 'danger';
  if (action.includes('override') || action.includes('reset') || action.includes('deactivated')) return 'warning';
  if (action.includes('created') || action.includes('activated')) return 'success';
  if (action.includes('login') || action.includes('logout')) return 'info';
  if (action.includes('updated') || action.includes('slot') || action.includes('closed')) return 'accent';
  return 'default';
}

function actionLabel(action: string): string {
  const map: Record<string, string> = {
    'auth.login': 'Login',
    'auth.logout': 'Logout',
    'auth.password_changed': 'Ganti password',
    'auth.password_reset_requested': 'Minta reset password',
    'auth.password_reset_completed': 'Reset password selesai',
    'booking.created': 'Booking dibuat',
    'booking.cancelled_by_prodi': 'Booking dibatalkan prodi',
    'booking.cancelled_by_dekanat': 'Booking dibatalkan dekanat',
    'booking.students_updated': 'Jumlah mahasiswa disesuaikan',
    'booking.override_moved': 'Booking dipindah (override)',
    'periode.created': 'Periode dibuat',
    'periode.updated': 'Periode diperbarui',
    'periode.activated': 'Periode diaktifkan',
    'periode.closed': 'Periode ditutup',
    'slot.updated': 'Slot diperbarui',
    'user.created': 'Pengguna dibuat',
    'user.updated': 'Pengguna diperbarui',
    'user.reset_password': 'Reset password pengguna',
    'jurusan.created': 'Jurusan dibuat',
    'jurusan.updated': 'Jurusan diperbarui',
    'jurusan.deleted': 'Jurusan dihapus',
    'prodi.created': 'Prodi dibuat',
    'prodi.updated': 'Prodi diperbarui',
    'prodi.deleted': 'Prodi dihapus',
    'gedung.created': 'Gedung dibuat',
    'gedung.updated': 'Gedung diperbarui',
    'gedung.deleted': 'Gedung dihapus',
    'ruangan.created': 'Ruangan dibuat',
    'ruangan.updated': 'Ruangan diperbarui',
    'ruangan.deleted': 'Ruangan dihapus',
  };
  return map[action] ?? action;
}

function formatMetadataValue(value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value);
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function MetadataViewer({ metadata }: { metadata: Record<string, unknown> | null }) {
  if (!metadata || Object.keys(metadata).length === 0) {
    return <span className="muted">Tidak ada metadata.</span>;
  }
  return (
    <div className="detail-list">
      {Object.entries(metadata).map(([key, value]) => (
        <div className="detail-row" key={key}>
          <span className="detail-key mono">{key}</span>
          <span className="detail-val" style={{ wordBreak: 'break-word' }}>
            {formatMetadataValue(value)}
          </span>
        </div>
      ))}
    </div>
  );
}

export default function ActivityLogPage() {
  const [filters, setFilters] = useState<LogFilters>(emptyFilters);
  const [applied, setApplied] = useState<LogFilters>(emptyFilters);
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState<number | null>(null);
  const debouncedSearch = useDebounced(filters.search);

  const { data: actions = [] } = useQuery({
    queryKey: ['laporan', 'log-actions'],
    queryFn: async () => (await api.get('/laporan/log-actions')).data.data as string[],
  });

  useEffect(() => {
    setApplied((previous) => ({ ...previous, search: debouncedSearch }));
  }, [debouncedSearch]);

  useEffect(() => {
    setPage(1);
  }, [applied]);

  const params = useMemo(() => {
    const query: Record<string, string | number> = { page, per_page: 25 };
    if (applied.search.trim()) query.search = applied.search.trim();
    if (applied.action) query.action = applied.action;
    if (applied.date_from) query.date_from = applied.date_from;
    if (applied.date_to) query.date_to = applied.date_to;
    return query;
  }, [page, applied]);

  const listQuery = useQuery({
    queryKey: ['laporan', 'log-aktivitas', params],
    queryFn: async () => {
      const res = await api.get('/laporan/log-aktivitas', { params });
      return {
        items: (res.data.data ?? []) as ActivityLog[],
        meta: (res.data.meta ?? null) as PaginationMeta | null,
      };
    },
    placeholderData: (previous) => previous,
  });

  const items = listQuery.data?.items ?? [];
  const meta = listQuery.data?.meta ?? null;
  const hasActiveFilters = Object.values(applied).some((value) => value !== '');

  const terbalik = filters.date_from >= '2000' && filters.date_to >= '2000' && filters.date_to < filters.date_from;

  const ubahTanggal = (isi: { date_from?: string; date_to?: string }) => {
    const baru = { ...filters, ...isi };
    setFilters(baru);
    // Tanggal yang belum selesai diketik atau terbalik tidak ikut dikirim
    const dari = baru.date_from >= '2000' ? baru.date_from : '';
    const sampai = baru.date_to >= '2000' && baru.date_to >= dari ? baru.date_to : '';
    setApplied((previous) => ({ ...previous, date_from: dari, date_to: sampai }));
  };

  const resetFilters = () => {
    setFilters(emptyFilters);
    setApplied(emptyFilters);
    setPage(1);
  };

  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Log Aktivitas</h1>
          <p className="page-desc">
            Jejak audit seluruh aksi penting di sistem — autentikasi, booking, pembatalan, override, perubahan master
            data, dan pengelolaan pengguna.
          </p>
        </div>
      </div>

      <SectionCard>
        <div className="filter-rapi empat">
          <Input
            label="Cari"
            icon={Search}
            placeholder="Aksi atau entitas"
            value={filters.search}
            onChange={(event) => setFilters({ ...filters, search: event.target.value })}
          />
          <Select
            label="Jenis Aksi"
            value={filters.action}
            onChange={(event) => {
              const action = event.target.value;
              setFilters({ ...filters, action });
              setApplied((previous) => ({ ...previous, action }));
            }}
          >
            <option value="">Semua aksi</option>
            {actions.map((action) => (
              <option key={action} value={action}>
                {actionLabel(action)} ({action})
              </option>
            ))}
          </Select>
          <Input
            label="Dari tanggal"
            type="date"
            value={filters.date_from}
            onChange={(event) => ubahTanggal({ date_from: event.target.value })}
          />
          <Input
            label="Sampai tanggal"
            type="date"
            error={terbalik ? 'Harus setelah tanggal awal' : undefined}
            value={filters.date_to}
            onChange={(event) => ubahTanggal({ date_to: event.target.value })}
          />
        </div>
        {hasActiveFilters || Object.values(filters).some(Boolean) ? (
          <Button variant="ghost" size="sm" icon={RotateCcw} onClick={resetFilters}>
            Hapus filter
          </Button>
        ) : null}
      </SectionCard>

      <SectionCard
        title="Riwayat Aktivitas"
        subtitle={meta ? `${meta.total} aktivitas tercatat` : 'Memuat log aktivitas…'}
        noPad
      >
        {listQuery.isLoading ? (
          <div className="card-pad">
            <TableSkeleton rows={8} cols={5} />
          </div>
        ) : listQuery.isError ? (
          <EmptyState
            title="Gagal memuat log aktivitas"
            description="Data log aktivitas tidak dapat diambil saat ini."
            action={
              <Button variant="secondary" onClick={() => listQuery.refetch()}>
                Coba lagi
              </Button>
            }
          />
        ) : items.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title={hasActiveFilters ? 'Tidak ada aktivitas yang cocok' : 'Belum ada aktivitas'}
            description={
              hasActiveFilters
                ? 'Coba ubah filter aksi, kata kunci, atau rentang tanggal.'
                : 'Aktivitas pengguna akan tercatat di sini setelah sistem digunakan.'
            }
            action={
              hasActiveFilters ? (
                <Button variant="secondary" size="sm" onClick={resetFilters}>
                  Reset filter
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <div className="table-wrap table-cards" style={{ border: 0, borderRadius: 0 }}>
              <table className="data-table" style={{ minWidth: 900 }}>
                <thead>
                  <tr>
                    <th style={{ width: 44 }} aria-label="Buka detail" />
                    <th>Waktu</th>
                    <th>Pengguna</th>
                    <th>Aksi</th>
                    <th>Entitas</th>
                    <th>IP</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((log) => {
                    const open = expanded === log.id;
                    const hasMetadata = Boolean(log.metadata && Object.keys(log.metadata).length > 0);
                    return (
                      <FragmentRow
                        key={log.id}
                        log={log}
                        open={open}
                        hasMetadata={hasMetadata}
                        onToggle={() => setExpanded(open ? null : log.id)}
                      />
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="card-pad" style={{ paddingTop: 4 }}>
              <Pagination meta={meta} onPageChange={setPage} />
            </div>
          </>
        )}
      </SectionCard>
    </div>
  );
}

function FragmentRow({
  log,
  open,
  hasMetadata,
  onToggle,
}: {
  log: ActivityLog;
  open: boolean;
  hasMetadata: boolean;
  onToggle: () => void;
}) {
  return (
    <>
      <tr className={cn(open && 'row-open')}>
        <td data-label="">
          <button
            type="button"
            className="icon-btn"
            style={{ width: 30, height: 30 }}
            onClick={onToggle}
            aria-expanded={open}
            aria-label={open ? 'Tutup detail aktivitas' : 'Buka detail aktivitas'}
          >
            {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          </button>
        </td>
        <td data-label="Waktu">
          <div className="cell-primary" style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
            <Clock3 size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 5 }} />
            {formatDateTime(log.created_at)}
          </div>
          <div className="cell-sub">{relativeTime(log.created_at)}</div>
        </td>
        <td data-label="Pengguna">
          {log.user_name ? (
            <>
              <div className="cell-primary" style={{ fontWeight: 600 }}>
                <UserIcon size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 5 }} />
                {log.user_name}
              </div>
              {log.role ? <div className="cell-sub">{log.role === 'staff_dekanat' ? 'Staff Dekanat' : 'Staff Prodi'}</div> : null}
            </>
          ) : (
            <span className="muted">Sistem</span>
          )}
        </td>
        <td data-label="Aksi">
          <div className="row-wrap" style={{ gap: 6 }}>
            <Badge tone={actionTone(log.action)}>{actionLabel(log.action)}</Badge>
            {hasMetadata ? (
              <span className="muted" style={{ fontSize: 13 }}>
                <Activity size={11} style={{ display: 'inline', verticalAlign: '-1px', marginRight: 3 }} />
                metadata
              </span>
            ) : null}
          </div>
          <div className="cell-sub mono" style={{ marginTop: 4 }}>
            {log.action}
          </div>
        </td>
        <td data-label="Entitas">
          {log.entity_type ? (
            <>
              <div className="cell-primary" style={{ fontWeight: 600, fontSize: 14 }}>
                {log.entity_type}
              </div>
              <div className="cell-sub mono">
                {log.entity_id !== null && log.entity_id !== undefined ? `#${log.entity_id}` : '—'}
              </div>
            </>
          ) : (
            <span className="muted">—</span>
          )}
        </td>
        <td data-label="IP">
          <span className="mono" style={{ fontSize: 13 }}>
            <Globe size={12} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }} />
            {log.ip_address ?? '—'}
          </span>
        </td>
      </tr>
      {open ? (
        <tr>
          <td colSpan={6} style={{ background: 'var(--surface-subtle)', borderTop: 0 }}>
            <div className="stack" style={{ gap: 12, padding: '4px 0' }}>
              <div className="row-wrap" style={{ gap: 16, fontSize: 13 }}>
                <span className="muted">
                  <ShieldCheck size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }} />
                  Log ID: <strong className="mono">#{log.id}</strong>
                </span>
                {log.user_agent ? (
                  <span className="muted" style={{ wordBreak: 'break-all' }}>
                    User Agent: {log.user_agent}
                  </span>
                ) : null}
              </div>
              <MetadataViewer metadata={log.metadata} />
            </div>
          </td>
        </tr>
      ) : null}
    </>
  );
}
