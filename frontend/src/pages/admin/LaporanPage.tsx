import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart3,
  Building2,
  CalendarRange,
  Download,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  LayoutGrid,
  Percent,
  ShieldAlert,
  SlidersHorizontal,
  X,
} from 'lucide-react';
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
import { formatDate, formatDateTime, formatNumber, formatPercent } from '@/lib/format';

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

const STATUS_BOOKING: Record<string, string> = {
  confirmed: 'Terkonfirmasi',
  cancelled_by_prodi: 'Dibatalkan Prodi',
  cancelled_by_dekanat: 'Dibatalkan Dekanat',
};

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

const tahunLengkap = (tanggal: string) => tanggal >= '2000';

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

const MAKS_BATANG = 8;

/** Batang mendatar terurut; sisanya digabung supaya label tetap terbaca. */
function DaftarBatang({ data }: { data: { nama: string; sks: number; booking: number }[] }) {
  if (data.length === 0) {
    return <EmptyState icon={BarChart3} title="Belum ada data" description="Belum ada booking sesuai filter laporan." />;
  }
  const urut = [...data].sort((a, b) => b.sks - a.sks);
  const tampil = urut.length > MAKS_BATANG ? urut.slice(0, MAKS_BATANG - 1) : urut;
  const sisa = urut.slice(tampil.length);
  const terbesar = Math.max(1, urut[0].sks);
  return (
    <ul className="batang">
      {tampil.map((item) => (
        <li key={item.nama}>
          <span className="batang-nama">{item.nama}</span>
          <span className="batang-nilai">
            <b>{formatNumber(item.sks)} SKS</b> • {formatNumber(item.booking)} booking
          </span>
          <span className="batang-jalur">
            <span style={{ width: `${(item.sks / terbesar) * 100}%` }} />
          </span>
        </li>
      ))}
      {sisa.length > 0 ? (
        <li className="batang-sisa">
          {sisa.length} lainnya: {formatNumber(sisa.reduce((n, item) => n + item.sks, 0))} SKS. Rinciannya di tabel bawah.
        </li>
      ) : null}
    </ul>
  );
}

export default function LaporanPage() {
  const toast = useToastStore();
  const [filters, setFilters] = useState<ReportFilters>(emptyFilters);
  const [bukaFilter, setBukaFilter] = useState(false);
  const tanggalTerbalik =
    tahunLengkap(filters.tanggal_mulai) &&
    tahunLengkap(filters.tanggal_selesai) &&
    filters.tanggal_selesai < filters.tanggal_mulai;
  // Tanggal yang belum selesai diketik atau terbalik tidak ikut dikirim
  const applied = useMemo<ReportFilters>(
    () => ({
      ...filters,
      tanggal_mulai: tahunLengkap(filters.tanggal_mulai) ? filters.tanggal_mulai : '',
      tanggal_selesai: tahunLengkap(filters.tanggal_selesai) && !tanggalTerbalik ? filters.tanggal_selesai : '',
    }),
    [filters, tanggalTerbalik],
  );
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

  const report = reportQuery.data?.data ?? null;
  const meta = reportQuery.data?.meta ?? null;

  const filteredProdi = useMemo(
    () =>
      prodiList.filter(
        (prodi) => !filters.jurusan_id || String(prodi.jurusan_id) === filters.jurusan_id,
      ),
    [prodiList, filters.jurusan_id],
  );

  const filteredRuangan = useMemo(
    () =>
      ruanganList.filter((room) => {
        if (filters.gedung_id && String(room.gedung_id) !== filters.gedung_id) return false;
        return true;
      }),
    [ruanganList, filters.gedung_id],
  );

  const ubah = (isi: Partial<ReportFilters>) => {
    setFilters((lama) => ({ ...lama, ...isi }));
    setPage(1);
  };

  const namaDari = (list: { id: number; nama: string }[], id: string) =>
    list.find((item) => String(item.id) === id)?.nama ?? '…';
  const chips: { label: string; hapus: Partial<ReportFilters> }[] = [];
  if (applied.periode_war_id) chips.push({ label: namaDari(periodeList, applied.periode_war_id), hapus: { periode_war_id: '' } });
  if (applied.jurusan_id) chips.push({ label: namaDari(jurusanList, applied.jurusan_id), hapus: { jurusan_id: '', prodi_id: '' } });
  if (applied.gedung_id) chips.push({ label: namaDari(gedungList, applied.gedung_id), hapus: { gedung_id: '', ruangan_id: '' } });
  if (applied.prodi_id) {
    const prodi = prodiList.find((item) => String(item.id) === applied.prodi_id);
    chips.push({ label: prodi ? `${prodi.jenjang} ${prodi.nama}` : '…', hapus: { prodi_id: '' } });
  }
  if (applied.ruangan_id) chips.push({ label: namaDari(ruanganList, applied.ruangan_id), hapus: { ruangan_id: '' } });
  if (applied.status) chips.push({ label: STATUS_BOOKING[applied.status], hapus: { status: '' } });
  if (applied.tanggal_mulai) chips.push({ label: `Mulai ${formatDate(applied.tanggal_mulai)}`, hapus: { tanggal_mulai: '' } });
  if (applied.tanggal_selesai) chips.push({ label: `Sampai ${formatDate(applied.tanggal_selesai)}`, hapus: { tanggal_selesai: '' } });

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

  const batang = (nama: string, row: { slot_terpakai: number; total_booking: number }) => ({
    nama,
    sks: row.slot_terpakai,
    booking: row.total_booking,
  });
  // per_prodi hanya berisi satu halaman tabel, jadi batangnya memakai data grafik yang lengkap
  const prodiChart = report?.charts.pie_prodi;
  const batangProdi = (prodiChart?.labels ?? []).map((nama, i) => ({
    nama,
    sks: prodiChart?.series[i] ?? 0,
    booking: prodiChart?.booking[i] ?? 0,
  }));
  const batangJurusan = (report?.per_jurusan ?? []).map((row) => batang(row.nama, row));
  const batangGedung = (report?.per_gedung ?? []).map((row) => batang(row.nama, row));

  const isInitialLoading = reportQuery.isLoading && !report;

  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Laporan Penggunaan Ruangan</h1>
          <p className="page-desc">
            Hasil ekspor mengikuti filter yang dipilih.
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

      <SectionCard>
        <div className="lap-filter">
          <Select
            label="Periode"
            value={filters.periode_war_id}
            onChange={(event) => ubah({ periode_war_id: event.target.value })}
          >
            <option value="">Periode aktif</option>
            {periodeList.map((periode) => (
              <option key={periode.id} value={periode.id}>
                {periode.nama} ({periode.status_label ?? periode.status})
              </option>
            ))}
          </Select>
          <Select
            label="Jurusan"
            value={filters.jurusan_id}
            onChange={(event) =>
              ubah({ jurusan_id: event.target.value, prodi_id: '' })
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
            label="Gedung"
            value={filters.gedung_id}
            onChange={(event) =>
              ubah({ gedung_id: event.target.value, ruangan_id: '' })
            }
          >
            <option value="">Semua gedung</option>
            {gedungList.map((gedung) => (
              <option key={gedung.id} value={gedung.id}>
                {gedung.nama}
              </option>
            ))}
          </Select>
          <Button
            variant="secondary"
            icon={SlidersHorizontal}
            aria-expanded={bukaFilter}
            aria-controls="filter-lain"
            onClick={() => setBukaFilter(!bukaFilter)}
          >
            {bukaFilter ? 'Tutup' : 'Filter lain'}
          </Button>
        </div>
        <div id="filter-lain" className={cn('lap-lipat', bukaFilter && 'buka')}>
          <div>
            <div className="lap-filter lap-filter-lain">
              <Select
                label="Program Studi"
                value={filters.prodi_id}
                onChange={(event) => ubah({ prodi_id: event.target.value })}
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
                value={filters.ruangan_id}
                onChange={(event) => ubah({ ruangan_id: event.target.value })}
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
                value={filters.status}
                onChange={(event) => ubah({ status: event.target.value })}
              >
                <option value="">Semua status</option>
                {Object.entries(STATUS_BOOKING).map(([nilai, label]) => (
                  <option key={nilai} value={nilai}>{label}</option>
                ))}
              </Select>
              <Input
                label="Tanggal mulai"
                type="date"
                value={filters.tanggal_mulai}
                onChange={(event) => ubah({ tanggal_mulai: event.target.value })}
              />
              <Input
                label="Tanggal selesai"
                type="date"
                error={tanggalTerbalik ? 'Harus setelah tanggal mulai' : undefined}
                value={filters.tanggal_selesai}
                onChange={(event) => ubah({ tanggal_selesai: event.target.value })}
              />
            </div>
          </div>
        </div>
        {chips.length > 0 ? (
          <div className="lap-chips">
            {chips.map((chip) => (
              <button key={Object.keys(chip.hapus)[0]} type="button" onClick={() => ubah(chip.hapus)} aria-label={`Hapus filter ${chip.label}`}>
                {chip.label} <X size={14} aria-hidden />
              </button>
            ))}
            <button type="button" className="link-btn" onClick={() => ubah(emptyFilters)}>
              Hapus semua
            </button>
          </div>
        ) : null}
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
            </div>
            <span className="muted" style={{ fontSize: 13 }}>
              <CalendarRange size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 5 }} />
              Data dibuat {formatDateTime(report.generated_at)}
            </span>
          </div>

          <div className="stats-grid" style={{ marginBottom: 0 }}>
            <StatCard
              label="Total Booking"
              value={report.ringkasan.total_booking}
              hint={`${formatNumber(report.ringkasan.booking_aktif)} aktif • ${formatNumber(report.ringkasan.booking_dibatalkan)} dibatalkan`}
              icon={LayoutGrid}
              tone="accent"
            />
            <StatCard
              label="SKS Terpakai"
              value={report.ringkasan.slot_terpakai}
              hint={`dari ${formatNumber(report.ringkasan.total_slot_tersedia)} SKS tersedia`}
              icon={Building2}
              tone="success"
            />
            <StatCard
              label="Utilisasi Ruangan"
              value={formatPercent(report.ringkasan.utilisasi_persen)}
              hint="SKS terpakai dibanding seluruh SKS periode"
              icon={Percent}
              tone="warning"
            />
            <StatCard
              label="Override Dekanat"
              value={report.ringkasan.total_override}
              hint="Booking atas nama override Dekanat"
              icon={ShieldAlert}
              tone="warning"
            />
          </div>

          <div className="grid grid-2">
            <SectionCard title="SKS per Prodi" subtitle="Prodi dengan pemakaian terbanyak">
              <DaftarBatang data={batangProdi} />
            </SectionCard>
            <SectionCard title="SKS per Jurusan" subtitle="Total SKS terpakai tiap jurusan">
              <DaftarBatang data={batangJurusan} />
            </SectionCard>
          </div>

          <SectionCard title="SKS per Gedung" subtitle="Total SKS terpakai tiap gedung">
            <DaftarBatang data={batangGedung} />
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
                            <th className="num">SKS Terpakai</th>
                            <th className="num">Total SKS</th>
                            <th className="num">Override</th>
                            <th className="num">Rata² SKS/Booking</th>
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
                              <td data-label="SKS Terpakai" className="num mono">{formatNumber(row.slot_terpakai)}</td>
                              <td data-label="Total SKS" className="num mono">{formatNumber(row.total_slot)}</td>
                              <td data-label="Override" className="num mono">{formatNumber(row.total_override)}</td>
                              <td data-label="Rata² SKS/Booking" className="num mono">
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
                        <th>Lantai</th>
                        <th className="num">Kapasitas</th>
                        <th className="num">Total Booking</th>
                        <th className="num">Booking Aktif</th>
                        <th className="num">SKS Terpakai</th>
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
                          <td data-label="Lantai">{row.lantai ?? '-'}</td>
                          <td data-label="Kapasitas" className="num mono">{formatNumber(row.kapasitas)}</td>
                          <td data-label="Total Booking" className="num mono">{formatNumber(row.total_booking)}</td>
                          <td data-label="Booking Aktif" className="num mono">{formatNumber(row.booking_aktif)}</td>
                          <td data-label="SKS Terpakai" className="num mono">{formatNumber(row.slot_terpakai)}</td>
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
                        <th className="num">SKS Terpakai</th>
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
                          <td data-label="SKS Terpakai" className="num mono">{formatNumber(row.slot_terpakai)}</td>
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
                        <th className="num">SKS Terpakai</th>
                        <th className="num">Total SKS Tersedia</th>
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
                          <td data-label="SKS Terpakai" className="num mono">{formatNumber(row.slot_terpakai)}</td>
                          <td data-label="Total SKS Tersedia" className="num mono">{formatNumber(row.total_slot_tersedia)}</td>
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
