import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart3,
  Building2,
  CalendarRange,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  GraduationCap,
  LayoutGrid,
  Percent,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api, parseApiError } from '@/lib/api';
import type {
  Gedung,
  Jurusan,
  LaporanData,
  PaginationMeta,
  PeriodeWar,
  Prodi,
  Ruangan,
} from '@/lib/types';
import {
  Badge,
  Button,
  EmptyState,
  Input,
  Pagination,
  SectionCard,
  Select,
  Skeleton,
  StatCard,
  StatCardSkeleton,
  TableSkeleton,
  cn,
} from '@/components/ui';
import { useToastStore } from '@/stores/toast';
import { formatDateTime, formatNumber, formatPercent } from '@/lib/format';

interface ReportFilters {
  periode_war_id: string;
  gedung_id: string;
  jurusan_id: string;
  prodi_id: string;
  ruangan_id: string;
  tanggal_mulai: string;
  tanggal_selesai: string;
  status: string;
}

const emptyFilters: ReportFilters = {
  periode_war_id: '',
  gedung_id: '',
  jurusan_id: '',
  prodi_id: '',
  ruangan_id: '',
  tanggal_mulai: '',
  tanggal_selesai: '',
  status: '',
};

const CHART_COLORS = [
  '#1a2d54',
  '#d4af37',
  '#0f766e',
  '#b45309',
  '#be123c',
  '#1d4ed8',
  '#7c3aed',
  '#0891b2',
  '#64748b',
  '#a16207',
];

const tooltipStyle = {
  background: 'var(--surface)',
  border: '1px solid var(--border)',
  borderRadius: 12,
  fontSize: 12.5,
  color: 'var(--text-primary)',
  boxShadow: 'var(--shadow-pop)',
};

function shortLabel(value: string, max = 18): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

function parseFilename(disposition: string | undefined, fallback: string): string {
  if (!disposition) return fallback;
  const match = /filename\*?=(?:UTF-8''|")?([^";]+)/i.exec(disposition);
  if (!match?.[1]) return fallback;
  try {
    return decodeURIComponent(match[1].replace(/"/g, '').trim());
  } catch {
    return match[1];
  }
}

export default function LaporanPage() {
  const toast = useToastStore();
  const [draft, setDraft] = useState<ReportFilters>(emptyFilters);
  const [applied, setApplied] = useState<ReportFilters>(emptyFilters);
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState<'csv' | 'pdf' | null>(null);
  const [activeTab, setActiveTab] = useState<'prodi' | 'ruangan' | 'jurusan' | 'gedung'>('prodi');

  const { data: periodeList = [] } = useQuery({
    queryKey: ['periode-war'],
    queryFn: async () => (await api.get('/periode-war')).data.data as PeriodeWar[],
  });
  const { data: gedungList = [] } = useQuery({
    queryKey: ['gedung'],
    queryFn: async () => (await api.get('/gedung')).data.data as Gedung[],
  });
  const { data: jurusanList = [] } = useQuery({
    queryKey: ['jurusan'],
    queryFn: async () => (await api.get('/jurusan')).data.data as Jurusan[],
  });
  const { data: prodiList = [] } = useQuery({
    queryKey: ['prodi', 'all'],
    queryFn: async () => (await api.get('/prodi')).data.data as Prodi[],
  });
  const { data: ruanganList = [] } = useQuery({
    queryKey: ['ruangan', 'options'],
    queryFn: async () =>
      ((await api.get('/ruangan', { params: { per_page: 100 } })).data.data ?? []) as Ruangan[],
  });

  const params = useMemo(() => {
    const query: Record<string, string | number> = { page, per_page: 10 };
    Object.entries(applied).forEach(([key, value]) => {
      if (value) query[key] = value;
    });
    return query;
  }, [applied, page]);

  const reportQuery = useQuery({
    queryKey: ['laporan', 'penggunaan', params],
    queryFn: async () => {
      const res = await api.get('/laporan/penggunaan', { params });
      return {
        data: res.data.data as LaporanData,
        meta: (res.data.meta ?? null) as PaginationMeta | null,
      };
    },
    placeholderData: (previous) => previous,
  });

  useEffect(() => {
    setPage(1);
  }, [applied]);

  const report = reportQuery.data?.data ?? null;
  const meta = reportQuery.data?.meta ?? null;

  const filteredProdi = useMemo(
    () =>
      prodiList.filter(
        (prodi) => !draft.jurusan_id || String(prodi.jurusan_id) === draft.jurusan_id,
      ),
    [prodiList, draft.jurusan_id],
  );

  const filteredRuangan = useMemo(
    () =>
      ruanganList.filter((room) => {
        if (draft.gedung_id && String(room.gedung_id) !== draft.gedung_id) return false;
        if (draft.jurusan_id && String(room.jurusan_id) !== draft.jurusan_id) return false;
        return true;
      }),
    [ruanganList, draft.gedung_id, draft.jurusan_id],
  );

  const applyFilters = () => {
    setApplied(draft);
    setPage(1);
  };

  const resetFilters = () => {
    setDraft(emptyFilters);
    setApplied(emptyFilters);
    setPage(1);
  };

  const hasActiveFilters = Object.values(applied).some((value) => value !== '');

  const handleExport = async (format: 'csv' | 'pdf') => {
    setExporting(format);
    try {
      const exportParams: Record<string, string | number> = { format };
      Object.entries(applied).forEach(([key, value]) => {
        if (value) exportParams[key] = value;
      });
      const res = await api.get('/laporan/penggunaan/export', {
        params: exportParams,
        responseType: 'blob',
      });
      const blob = new Blob([res.data as BlobPart], {
        type: format === 'csv' ? 'text/csv;charset=utf-8' : 'application/pdf',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = parseFilename(
        res.headers['content-disposition'] as string | undefined,
        `laporan-penggunaan-ruangan.${format}`,
      );
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);
      toast.success(`Laporan ${format.toUpperCase()} berhasil diunduh.`);
    } catch (error) {
      // Response error untuk responseType blob berupa Blob JSON — coba baca pesannya.
      let message = 'Terjadi kesalahan saat mengekspor laporan.';
      const responseData = (error as { response?: { data?: unknown } })?.response?.data;
      if (responseData instanceof Blob) {
        try {
          const text = await responseData.text();
          const parsed = JSON.parse(text) as { error?: { message?: string } };
          if (parsed?.error?.message) message = parsed.error.message;
        } catch {
          // biarkan pesan default
        }
      } else {
        const parsed = parseApiError(error);
        if (parsed.message) message = parsed.message;
      }
      toast.error('Gagal mengekspor laporan', message);
    } finally {
      setExporting(null);
    }
  };

  const barGedung = useMemo(() => {
    if (!report) return [];
    return report.charts.bar_gedung.labels.map((label, index) => ({
      name: shortLabel(label, 20),
      fullName: label,
      total: report.charts.bar_gedung.series[index] ?? 0,
      slot: report.per_gedung.find((row) => row.nama === label)?.slot_terpakai ?? 0,
    }));
  }, [report]);

  const barJurusan = useMemo(() => {
    if (!report) return [];
    return report.charts.bar_jurusan.labels.map((label, index) => ({
      name: shortLabel(label, 16),
      fullName: label,
      value: report.charts.bar_jurusan.series[index] ?? 0,
    }));
  }, [report]);

  const pieProdi = useMemo(() => {
    if (!report) return [];
    return report.charts.pie_prodi.labels
      .map((label, index) => ({ name: label, value: report.charts.pie_prodi.series[index] ?? 0 }))
      .filter((entry) => entry.value > 0);
  }, [report]);

  const isInitialLoading = reportQuery.isLoading && !report;

  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Laporan Penggunaan Ruangan</h1>
          <p className="page-desc">
            Analisis pemanfaatan ruangan, jumlah booking, dan utilisasi per program studi, jurusan, dan gedung. Ekspor
            laporan dalam format CSV atau PDF.
          </p>
        </div>
        <div className="page-actions">
          <Button
            variant="secondary"
            icon={FileSpreadsheet}
            loading={exporting === 'csv'}
            disabled={exporting !== null || isInitialLoading}
            onClick={() => handleExport('csv')}
          >
            Ekspor CSV
          </Button>
          <Button
            icon={FileText}
            loading={exporting === 'pdf'}
            disabled={exporting !== null || isInitialLoading}
            onClick={() => handleExport('pdf')}
          >
            Ekspor PDF
          </Button>
        </div>
      </div>

      <SectionCard title="Filter Laporan" subtitle="Filter berlaku untuk data laporan dan hasil ekspor.">
        <div className="toolbar" style={{ marginBottom: 0 }}>
          <Select
            label="Periode"
            value={draft.periode_war_id}
            onChange={(event) => setDraft({ ...draft, periode_war_id: event.target.value })}
          >
            <option value="">Periode aktif</option>
            {periodeList.map((periode) => (
              <option key={periode.id} value={periode.id}>
                {periode.nama} ({periode.status_label ?? periode.status})
              </option>
            ))}
          </Select>
          <Select
            label="Gedung"
            value={draft.gedung_id}
            onChange={(event) =>
              setDraft({ ...draft, gedung_id: event.target.value, ruangan_id: '' })
            }
          >
            <option value="">Semua gedung</option>
            {gedungList.map((gedung) => (
              <option key={gedung.id} value={gedung.id}>
                {gedung.nama}
              </option>
            ))}
          </Select>
          <Select
            label="Jurusan"
            value={draft.jurusan_id}
            onChange={(event) =>
              setDraft({ ...draft, jurusan_id: event.target.value, prodi_id: '', ruangan_id: '' })
            }
          >
            <option value="">Semua jurusan</option>
            {jurusanList.map((jurusan) => (
              <option key={jurusan.id} value={jurusan.id}>
                {jurusan.nama}
              </option>
            ))}
          </Select>
          <Select
            label="Program Studi"
            value={draft.prodi_id}
            onChange={(event) => setDraft({ ...draft, prodi_id: event.target.value })}
          >
            <option value="">Semua prodi</option>
            {filteredProdi.map((prodi) => (
              <option key={prodi.id} value={prodi.id}>
                {prodi.jenjang} {prodi.nama}
              </option>
            ))}
          </Select>
          <Select
            label="Ruangan"
            value={draft.ruangan_id}
            onChange={(event) => setDraft({ ...draft, ruangan_id: event.target.value })}
          >
            <option value="">Semua ruangan</option>
            {filteredRuangan.map((room) => (
              <option key={room.id} value={room.id}>
                {room.nama} — {room.gedung?.nama ?? ''}
              </option>
            ))}
          </Select>
          <Select
            label="Status Booking"
            value={draft.status}
            onChange={(event) => setDraft({ ...draft, status: event.target.value })}
          >
            <option value="">Semua status</option>
            <option value="confirmed">Terkonfirmasi</option>
            <option value="cancelled_by_prodi">Dibatalkan Prodi</option>
            <option value="cancelled_by_dekanat">Dibatalkan Dekanat</option>
          </Select>
          <Input
            label="Tanggal mulai"
            type="date"
            value={draft.tanggal_mulai}
            onChange={(event) => setDraft({ ...draft, tanggal_mulai: event.target.value })}
          />
          <Input
            label="Tanggal selesai"
            type="date"
            value={draft.tanggal_selesai}
            onChange={(event) => setDraft({ ...draft, tanggal_selesai: event.target.value })}
          />
          <div className="row" style={{ gap: 8, alignItems: 'flex-end' }}>
            <Button icon={Filter} onClick={applyFilters} loading={reportQuery.isFetching && !isInitialLoading}>
              Terapkan
            </Button>
            <Button variant="ghost" icon={RotateCcw} onClick={resetFilters} disabled={!hasActiveFilters && !Object.values(draft).some(Boolean)}>
              Reset
            </Button>
          </div>
        </div>
      </SectionCard>

      {isInitialLoading ? (
        <>
          <div className="stats-grid" style={{ marginBottom: 0 }}>
            {Array.from({ length: 4 }).map((_, index) => (
              <StatCardSkeleton key={index} />
            ))}
          </div>
          <div className="grid grid-2">
            <Skeleton style={{ height: 320, borderRadius: 20 }} />
            <Skeleton style={{ height: 320, borderRadius: 20 }} />
          </div>
          <div className="card card-pad">
            <TableSkeleton rows={6} cols={5} />
          </div>
        </>
      ) : reportQuery.isError || !report ? (
        <EmptyState
          title="Gagal memuat laporan"
          description="Data laporan penggunaan ruangan tidak dapat diambil saat ini."
          action={
            <Button variant="secondary" onClick={() => reportQuery.refetch()}>
              Coba lagi
            </Button>
          }
        />
      ) : (
        <>
          <div className="row-between" style={{ flexWrap: 'wrap', gap: 10 }}>
            <div className="row-wrap" style={{ gap: 8 }}>
              <Badge tone={report.periode ? 'accent' : 'default'} dot>
                {report.periode
                  ? `${report.periode.nama} • ${report.periode.semester} ${report.periode.tahun_akademik}`
                  : 'Tidak ada periode aktif'}
              </Badge>
              {hasActiveFilters ? <Badge tone="info">Filter aktif</Badge> : null}
            </div>
            <span className="muted" style={{ fontSize: 12.5 }}>
              <CalendarRange size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 5 }} />
              Data dibuat {formatDateTime(report.generated_at)}
            </span>
          </div>

          <div className="stats-grid" style={{ marginBottom: 0 }}>
            <StatCard
              label="Total Booking"
              value={formatNumber(report.ringkasan.total_booking)}
              hint={`${formatNumber(report.ringkasan.booking_aktif)} aktif • ${formatNumber(report.ringkasan.booking_dibatalkan)} dibatalkan`}
              icon={LayoutGrid}
              tone="accent"
            />
            <StatCard
              label="Slot Terpakai"
              value={formatNumber(report.ringkasan.slot_terpakai)}
              hint={`dari ${formatNumber(report.ringkasan.total_slot_tersedia)} slot tersedia`}
              icon={Building2}
              tone="success"
            />
            <StatCard
              label="Utilisasi Ruangan"
              value={formatPercent(report.ringkasan.utilisasi_persen)}
              hint="Rasio slot terpakai terhadap total slot periode"
              icon={Percent}
              tone="warning"
            />
            <StatCard
              label="Override Dekanat"
              value={formatNumber(report.ringkasan.total_override)}
              hint="Booking atas nama override Dekanat"
              icon={ShieldAlert}
              tone="warning"
            />
          </div>

          <div className="grid grid-2">
            <SectionCard title="Booking per Gedung" subtitle="Jumlah booking berdasarkan gedung ruangan">
              {barGedung.length === 0 ? (
                <EmptyState icon={BarChart3} title="Belum ada data" description="Belum ada booking sesuai filter laporan." />
              ) : (
                <div className="chart-box">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={barGedung} margin={{ top: 8, right: 12, left: -16, bottom: 26 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                      <XAxis
                        dataKey="name"
                        tick={{ fontSize: 11.5, fill: 'var(--text-muted)' }}
                        interval={0}
                        angle={-18}
                        textAnchor="end"
                        height={52}
                      />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11.5, fill: 'var(--text-muted)' }} />
                      <Tooltip
                        contentStyle={tooltipStyle}
                        formatter={(value: number, name) => [formatNumber(value), name === 'total' ? 'Booking' : 'Slot']}
                        labelFormatter={(_label, payload) =>
                          (payload?.[0]?.payload as { fullName?: string })?.fullName ?? ''
                        }
                      />
                      <Bar dataKey="total" name="Total Booking" fill="#1a2d54" radius={[8, 8, 0, 0]} maxBarSize={44} />
                      <Bar dataKey="slot" name="Slot Terpakai" fill="#d4af37" radius={[8, 8, 0, 0]} maxBarSize={44} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </SectionCard>

            <SectionCard title="Distribusi Slot per Prodi" subtitle="Program studi dengan slot terpakai terbanyak">
              {pieProdi.length === 0 ? (
                <EmptyState icon={GraduationCap} title="Belum ada slot terpakai" description="Distribusi akan muncul setelah ada booking aktif." />
              ) : (
                <div className="chart-box">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={pieProdi}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={54}
                        outerRadius={92}
                        paddingAngle={2}
                      >
                        {pieProdi.map((_entry, index) => (
                          <Cell key={index} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={tooltipStyle}
                        formatter={(value: number) => [`${formatNumber(value)} slot`, 'Terpakai']}
                      />
                      <Legend
                        wrapperStyle={{ fontSize: 12, color: 'var(--text-secondary)' }}
                        formatter={(value: string) => shortLabel(value, 22)}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </SectionCard>
          </div>

          <SectionCard title="Booking per Jurusan" subtitle="Total booking dan slot terpakai tiap jurusan">
            {barJurusan.length === 0 ? (
              <EmptyState icon={BarChart3} title="Belum ada data" description="Belum ada booking sesuai filter laporan." />
            ) : (
              <div className="chart-box" style={{ height: 280 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={barJurusan} margin={{ top: 8, right: 12, left: -16, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 11.5, fill: 'var(--text-muted)' }}
                      interval={0}
                      height={42}
                    />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11.5, fill: 'var(--text-muted)' }} />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(value: number) => [formatNumber(value), 'Total Booking']}
                      labelFormatter={(_label, payload) =>
                        (payload?.[0]?.payload as { fullName?: string })?.fullName ?? ''
                      }
                    />
                    <Bar dataKey="value" name="Total Booking" radius={[8, 8, 0, 0]} maxBarSize={46}>
                      {barJurusan.map((_entry, index) => (
                        <Cell key={index} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </SectionCard>

          <SectionCard title="Rincian Data" subtitle="Rekap penggunaan ruangan dalam tabel" noPad>
            <div className="card-pad" style={{ paddingBottom: 0 }}>
              <div className="tabs" role="tablist" aria-label="Rincian laporan">
                {(
                  [
                    { key: 'prodi', label: `Per Prodi (${report.per_prodi.length})` },
                    { key: 'ruangan', label: `Per Ruangan (${report.per_ruangan.length})` },
                    { key: 'jurusan', label: `Per Jurusan (${report.per_jurusan.length})` },
                    { key: 'gedung', label: `Per Gedung (${report.per_gedung.length})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === tab.key}
                    className={cn('tab-btn', activeTab === tab.key && 'active')}
                    onClick={() => setActiveTab(tab.key)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {activeTab === 'prodi' ? (
              <>
                {report.per_prodi.length === 0 ? (
                  <EmptyState icon={GraduationCap} title="Belum ada data prodi" description="Tidak ada booking sesuai filter laporan." />
                ) : (
                  <>
                    <div className="table-wrap table-cards" style={{ border: 0, borderRadius: 0, marginTop: 14 }}>
                      <table className="data-table" style={{ minWidth: 960 }}>
                        <thead>
                          <tr>
                            <th>Program Studi</th>
                            <th>Jurusan</th>
                            <th className="num">Total Booking</th>
                            <th className="num">Aktif</th>
                            <th className="num">Dibatalkan</th>
                            <th className="num">Slot Terpakai</th>
                            <th className="num">Total Slot</th>
                            <th className="num">Override</th>
                            <th className="num">Rata² Slot/Booking</th>
                          </tr>
                        </thead>
                        <tbody>
                          {report.per_prodi.map((row) => (
                            <tr key={row.prodi_id}>
                              <td data-label="Program Studi">
                                <div className="cell-primary">
                                  {row.jenjang} {row.prodi ?? '-'}
                                </div>
                              </td>
                              <td data-label="Jurusan">{row.jurusan ?? '-'}</td>
                              <td data-label="Total Booking" className="num mono">{formatNumber(row.total_booking)}</td>
                              <td data-label="Aktif" className="num mono">{formatNumber(row.booking_aktif)}</td>
                              <td data-label="Dibatalkan" className="num mono">{formatNumber(row.booking_dibatalkan)}</td>
                              <td data-label="Slot Terpakai" className="num mono">{formatNumber(row.slot_terpakai)}</td>
                              <td data-label="Total Slot" className="num mono">{formatNumber(row.total_slot)}</td>
                              <td data-label="Override" className="num mono">{formatNumber(row.total_override)}</td>
                              <td data-label="Rata² Slot/Booking" className="num mono">
                                {Number(row.rata_slot_per_booking).toLocaleString('id-ID', { maximumFractionDigits: 2 })}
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
              </>
            ) : null}

            {activeTab === 'ruangan' ? (
              report.per_ruangan.length === 0 ? (
                <EmptyState icon={Building2} title="Belum ada data ruangan" description="Tidak ada booking sesuai filter laporan." />
              ) : (
                <div className="table-wrap table-cards" style={{ border: 0, borderRadius: 0, marginTop: 14 }}>
                  <table className="data-table" style={{ minWidth: 820 }}>
                    <thead>
                      <tr>
                        <th>Ruangan</th>
                        <th>Gedung</th>
                        <th>Jurusan</th>
                        <th className="num">Kapasitas</th>
                        <th className="num">Total Booking</th>
                        <th className="num">Booking Aktif</th>
                        <th className="num">Slot Terpakai</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.per_ruangan.map((row) => (
                        <tr key={row.ruangan_id}>
                          <td data-label="Ruangan">
                            <div className="cell-primary">{row.nama}</div>
                            <div className="cell-sub mono">{row.kode}</div>
                          </td>
                          <td data-label="Gedung">{row.gedung ?? '-'}</td>
                          <td data-label="Jurusan">{row.jurusan ?? '-'}</td>
                          <td data-label="Kapasitas" className="num mono">{formatNumber(row.kapasitas)}</td>
                          <td data-label="Total Booking" className="num mono">{formatNumber(row.total_booking)}</td>
                          <td data-label="Booking Aktif" className="num mono">{formatNumber(row.booking_aktif)}</td>
                          <td data-label="Slot Terpakai" className="num mono">{formatNumber(row.slot_terpakai)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : null}

            {activeTab === 'jurusan' ? (
              report.per_jurusan.length === 0 ? (
                <EmptyState icon={GraduationCap} title="Belum ada data jurusan" description="Tidak ada booking sesuai filter laporan." />
              ) : (
                <div className="table-wrap table-cards" style={{ border: 0, borderRadius: 0, marginTop: 14 }}>
                  <table className="data-table" style={{ minWidth: 640 }}>
                    <thead>
                      <tr>
                        <th>Jurusan</th>
                        <th className="num">Total Booking</th>
                        <th className="num">Booking Aktif</th>
                        <th className="num">Slot Terpakai</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.per_jurusan.map((row) => (
                        <tr key={row.jurusan_id}>
                          <td data-label="Jurusan">
                            <div className="cell-primary">{row.nama}</div>
                          </td>
                          <td data-label="Total Booking" className="num mono">{formatNumber(row.total_booking)}</td>
                          <td data-label="Booking Aktif" className="num mono">{formatNumber(row.booking_aktif)}</td>
                          <td data-label="Slot Terpakai" className="num mono">{formatNumber(row.slot_terpakai)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : null}

            {activeTab === 'gedung' ? (
              report.per_gedung.length === 0 ? (
                <EmptyState icon={Building2} title="Belum ada data gedung" description="Tidak ada booking sesuai filter laporan." />
              ) : (
                <div className="table-wrap table-cards" style={{ border: 0, borderRadius: 0, marginTop: 14 }}>
                  <table className="data-table" style={{ minWidth: 720 }}>
                    <thead>
                      <tr>
                        <th>Gedung</th>
                        <th className="num">Total Booking</th>
                        <th className="num">Slot Terpakai</th>
                        <th className="num">Total Slot Tersedia</th>
                        <th className="num">Utilisasi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.per_gedung.map((row) => (
                        <tr key={row.gedung_id}>
                          <td data-label="Gedung">
                            <div className="cell-primary">{row.nama}</div>
                          </td>
                          <td data-label="Total Booking" className="num mono">{formatNumber(row.total_booking)}</td>
                          <td data-label="Slot Terpakai" className="num mono">{formatNumber(row.slot_terpakai)}</td>
                          <td data-label="Total Slot Tersedia" className="num mono">{formatNumber(row.total_slot_tersedia)}</td>
                          <td data-label="Utilisasi" className="num">
                            <Badge tone={row.utilisasi_persen >= 50 ? 'success' : row.utilisasi_persen > 0 ? 'info' : 'default'}>
                              {formatPercent(row.utilisasi_persen)}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : null}
          </SectionCard>
        </>
      )}
    </div>
  );
}
