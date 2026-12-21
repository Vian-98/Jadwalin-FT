import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CalendarCheck2,
  CalendarX2,
  DoorOpen,
  FileBarChart2,
  LayoutGrid,
  ShieldAlert,
  Trophy,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '@/lib/api';
import type { DekanatDashboard } from '@/lib/types';
import { Badge, Button, EmptyState, SectionCard, Skeleton, StatCard, StatCardSkeleton } from '@/components/ui';
import WarBanner from '@/components/WarBanner';
import { formatDate, formatDateTime, formatNumber, formatPercent } from '@/lib/format';

const PIE_COLORS = ['#1a2d54', '#d4af37', '#0f766e', '#b45309', '#be123c', '#1d4ed8', '#64748b', '#7c3aed'];

export default function DekanatDashboardPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['dashboard', 'dekanat'],
    queryFn: async () => {
      const res = await api.get('/dashboard/dekanat');
      return res.data.data as DekanatDashboard;
    },
  });

  if (isLoading) {
    return (
      <div className="stack" style={{ gap: 22 }}>
        <div className="stack" style={{ gap: 8 }}>
          <Skeleton style={{ height: 28, width: 240 }} />
          <Skeleton style={{ height: 14, width: '52%' }} />
        </div>
        <Skeleton style={{ height: 88, borderRadius: 20 }} />
        <div className="stats-grid" style={{ marginBottom: 0 }}>
          {Array.from({ length: 4 }).map((_, index) => (
            <StatCardSkeleton key={index} />
          ))}
        </div>
        <div className="grid grid-2-1">
          <Skeleton style={{ height: 340, borderRadius: 20 }} />
          <Skeleton style={{ height: 340, borderRadius: 20 }} />
        </div>
        <Skeleton style={{ height: 280, borderRadius: 20 }} />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <EmptyState
        title="Gagal memuat dashboard dekanat"
        description="Data dashboard tidak dapat diambil saat ini."
        action={
          <Button variant="secondary" onClick={() => refetch()}>
            Coba lagi
          </Button>
        }
      />
    );
  }

  const barData = data.utilisasi_gedung.map((row) => ({
    nama: row.nama.length > 22 ? `${row.nama.slice(0, 21)}…` : row.nama,
    persen: row.utilisasi_persen,
    terbooking: row.terbooking,
    total: row.total_slot,
  }));

  const pieData = data.per_jurusan
    .filter((row) => row.slot_terpakai > 0)
    .map((row) => ({ name: row.nama_singkat, value: row.slot_terpakai }));

  return (
    <div className="stack" style={{ gap: 22 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Dashboard Dekanat</h1>
          <p className="page-desc">
            Pantau aktivitas pemesanan, utilisasi ruangan, dan anomali jadwal Fakultas Teknik secara terpusat.
          </p>
        </div>
        <div className="page-actions">
          <Link to="/app/kalender" className="btn btn-secondary">
            <DoorOpen size={16} /> Kalender Ruangan
          </Link>
          <Link to="/app/laporan" className="btn btn-primary">
            <FileBarChart2 size={16} /> Lihat Laporan
          </Link>
        </div>
      </div>

      <WarBanner war={data.war} />

      <div className="stats-grid" style={{ marginBottom: 0 }}>
        <StatCard
          label="Booking Aktif"
          value={formatNumber(data.stats.booking_aktif)}
          hint={`Total ${formatNumber(data.stats.total_booking)} booking • ${formatNumber(data.stats.total_booking_dibatalkan)} dibatalkan`}
          icon={CalendarCheck2}
          tone="accent"
        />
        <StatCard
          label="Slot Terpakai"
          value={formatNumber(data.stats.total_slot_terpakai)}
          hint="Akumulasi slot pada booking aktif"
          icon={LayoutGrid}
          tone="success"
        />
        <StatCard
          label="Override Dekanat"
          value={formatNumber(data.stats.total_override)}
          hint="Booking dengan override oleh Staff Dekanat"
          icon={ShieldAlert}
          tone="warning"
        />
        <StatCard
          label="Ruangan Aktif"
          value={formatNumber(data.stats.total_ruangan)}
          hint="Ruangan berstatus aktif di sistem"
          icon={Building2}
          tone="info"
        />
      </div>

      <div className="grid grid-2-1">
        <SectionCard
          title="Utilisasi Ruangan per Gedung"
          subtitle="Persentase slot terbooking terhadap total slot pada periode aktif"
        >
          {barData.length === 0 ? (
            <EmptyState
              icon={Building2}
              title="Belum ada data utilisasi"
              description="Utilisasi gedung dihitung setelah periode War aktif dan memiliki slot."
            />
          ) : (
            <div className="chart-box">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={barData} margin={{ top: 8, right: 12, left: -14, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis
                    dataKey="nama"
                    tick={{ fontSize: 11.5, fill: 'var(--text-muted)' }}
                    interval={0}
                    angle={-16}
                    textAnchor="end"
                    height={54}
                  />
                  <YAxis
                    tick={{ fontSize: 11.5, fill: 'var(--text-muted)' }}
                    tickFormatter={(value: number) => `${value}%`}
                    domain={[0, 100]}
                  />
                  <Tooltip
                    formatter={(value: number, _name, item) => [
                      `${formatPercent(value)} (${formatNumber((item?.payload as { terbooking?: number })?.terbooking ?? 0)} / ${formatNumber((item?.payload as { total?: number })?.total ?? 0)} slot)`,
                      'Utilisasi',
                    ]}
                  />
                  <Bar dataKey="persen" radius={[8, 8, 0, 0]} fill="var(--accent)" maxBarSize={46} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </SectionCard>

        <SectionCard title="Distribusi Slot per Jurusan" subtitle="Jurusan dengan slot terpakai terbanyak">
          {pieData.length === 0 ? (
            <EmptyState
              icon={LayoutGrid}
              title="Belum ada slot terpakai"
              description="Distribusi slot per jurusan akan muncul setelah ada booking aktif."
            />
          ) : (
            <>
              <div style={{ width: '100%', height: 200 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={pieData} dataKey="value" nameKey="name" innerRadius={48} outerRadius={82} paddingAngle={2}>
                      {pieData.map((_entry, index) => (
                        <Cell key={index} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value: number) => [`${formatNumber(value)} slot`, 'Terpakai']} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="stack" style={{ gap: 8, marginTop: 10 }}>
                {pieData.map((entry, index) => (
                  <div key={entry.name} className="row-between" style={{ fontSize: 13 }}>
                    <span className="row" style={{ gap: 8 }}>
                      <span
                        style={{
                          width: 10,
                          height: 10,
                          borderRadius: 3,
                          background: PIE_COLORS[index % PIE_COLORS.length],
                          flex: 'none',
                        }}
                      />
                      {entry.name}
                    </span>
                    <span className="mono" style={{ fontWeight: 600 }}>
                      {formatNumber(entry.value)} slot
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </SectionCard>
      </div>

      <div className="grid grid-2-1">
        <SectionCard
          title="Ringkasan per Jurusan"
          subtitle="Statistik booking aktif dan slot terpakai seluruh jurusan"
          noPad
        >
          <div className="table-wrap table-cards" style={{ border: 0, borderRadius: 0 }}>
            <table className="data-table" style={{ minWidth: 520 }}>
              <thead>
                <tr>
                  <th>Jurusan</th>
                  <th className="num">Total Booking</th>
                  <th className="num">Booking Aktif</th>
                  <th className="num">Slot Terpakai</th>
                </tr>
              </thead>
              <tbody>
                {data.per_jurusan.map((row) => (
                  <tr key={row.jurusan_id}>
                    <td data-label="Jurusan">
                      <div className="cell-primary">{row.nama}</div>
                      <div className="cell-sub mono">{row.nama_singkat}</div>
                    </td>
                    <td data-label="Total Booking" className="num mono">
                      {formatNumber(row.total_booking)}
                    </td>
                    <td data-label="Booking Aktif" className="num mono">
                      {formatNumber(row.booking_aktif)}
                    </td>
                    <td data-label="Slot Terpakai" className="num mono">
                      {formatNumber(row.slot_terpakai)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>

        <div className="stack" style={{ gap: 20 }}>
          <SectionCard title="Ruangan Terpopuler" subtitle="Top 5 berdasarkan booking aktif">
            {data.top_ruangan.length === 0 ? (
              <EmptyState icon={Trophy} title="Belum ada data" description="Belum ada booking aktif pada periode ini." />
            ) : (
              <div className="stack" style={{ gap: 12 }}>
                {data.top_ruangan.map((room, index) => (
                  <div key={room.ruangan_id} className="row" style={{ gap: 12 }}>
                    <span
                      className="mono"
                      style={{
                        width: 26,
                        height: 26,
                        borderRadius: 8,
                        background: index === 0 ? 'var(--highlight-gold-soft)' : 'var(--surface-subtle)',
                        color: index === 0 ? 'var(--warning)' : 'var(--text-secondary)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 12,
                        fontWeight: 700,
                        flex: 'none',
                      }}
                    >
                      {index + 1}
                    </span>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontWeight: 700, fontSize: 13.5 }}>{room.nama}</div>
                      <div className="muted" style={{ fontSize: 12 }}>
                        {room.gedung ?? '-'} • {room.kode}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div className="mono" style={{ fontWeight: 700, fontSize: 13.5 }}>
                        {formatNumber(room.total_booking)} booking
                      </div>
                      <div className="muted" style={{ fontSize: 11.5 }}>
                        {formatNumber(room.total_slot)} slot
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>

          <SectionCard
            title="Anomali Terbaru"
            subtitle="Override dan pembatalan oleh Dekanat"
            actions={
              <Link to="/app/booking" className="link-btn row" style={{ gap: 4 }}>
                Semua <ArrowRight size={14} />
              </Link>
            }
          >
            {data.anomali_terbaru.length === 0 ? (
              <EmptyState
                icon={AlertTriangle}
                title="Tidak ada anomali"
                description="Belum ada override atau pembatalan oleh Dekanat."
              />
            ) : (
              <div className="stack" style={{ gap: 10 }}>
                {data.anomali_terbaru.map((item) => (
                  <Link
                    key={item.id}
                    to="/app/booking"
                    style={{
                      display: 'block',
                      padding: '11px 13px',
                      borderRadius: 13,
                      border: '1px solid var(--border)',
                      background: 'var(--surface-subtle)',
                    }}
                  >
                    <div className="row-between" style={{ alignItems: 'flex-start', gap: 8 }}>
                      <div style={{ fontWeight: 700, fontSize: 13.5, minWidth: 0 }}>{item.nama_kegiatan}</div>
                      {item.status === 'cancelled_by_dekanat' ? (
                        <Badge tone="danger">
                          <CalendarX2 size={11} /> Dibatalkan
                        </Badge>
                      ) : (
                        <Badge tone="warning">Override</Badge>
                      )}
                    </div>
                    <div className="muted" style={{ fontSize: 12, marginTop: 3 }}>
                      {item.ruangan ?? '-'} • {item.prodi ?? '-'} • {formatDate(item.tanggal, 'dd MMM yyyy')}
                    </div>
                    {item.alasan ? (
                      <div className="muted" style={{ fontSize: 12, marginTop: 4, fontStyle: 'italic' }}>
                        “{item.alasan}”
                      </div>
                    ) : null}
                    <div className="muted" style={{ fontSize: 11.5, marginTop: 4 }}>
                      {formatDateTime(item.updated_at)}
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
