import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  CalendarCheck2,
  CalendarClock,
  CalendarDays,
  Clock3,
  DoorOpen,
  LayoutGrid,
  MapPin,
  Plus,
} from 'lucide-react';
import { api } from '@/lib/api';
import type { Booking, ProdiDashboard } from '@/lib/types';
import { BookingStatusBadge, Button, EmptyState, SectionCard, Skeleton, StatCard, StatCardSkeleton } from '@/components/ui';
import { useAuthStore } from '@/stores/auth';
import { formatDate, formatDateLong, formatNumber, formatTimeRange } from '@/lib/format';
import WarBanner from '@/components/WarBanner';

function BookingRow({ booking }: { booking: Booking }) {
  return (
    <div
      style={{
        display: 'flex',
        gap: 12,
        alignItems: 'flex-start',
        padding: '12px 0',
        borderBottom: '1px dashed var(--border)',
      }}
    >
      <div
        style={{
          width: 44,
          height: 44,
          borderRadius: 12,
          background: 'var(--accent-soft)',
          color: 'var(--accent)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flex: 'none',
        }}
      >
        <CalendarDays size={19} />
      </div>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ fontWeight: 700, fontSize: 14 }}>{booking.nama_kegiatan}</div>
        <div className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>
          {formatDate(booking.tanggal, 'EEEE, dd MMM yyyy')} • {formatTimeRange(booking.jam_mulai, booking.jam_selesai)}
        </div>
        <div className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>
          <MapPin size={12} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }} />
          {booking.ruangan?.nama ?? '-'} — {booking.ruangan?.gedung?.nama ?? '-'} • {booking.jumlah_slot} slot
        </div>
      </div>
      <BookingStatusBadge status={booking.status} label={booking.status_label} />
    </div>
  );
}

export default function ProdiDashboardPage() {
  const user = useAuthStore((state) => state.user);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['dashboard', 'prodi'],
    queryFn: async () => {
      const res = await api.get('/dashboard/prodi');
      return res.data.data as ProdiDashboard;
    },
  });

  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="stack" style={{ gap: 22 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Halo, {user?.name?.split(' ')[0] ?? 'Staff Prodi'}</h1>
          <p className="page-desc">
            {data?.prodi
              ? `Ringkasan aktivitas pemesanan ruangan ${data.prodi.jenjang} ${data.prodi.nama}${
                  data.prodi.jurusan ? ` — ${data.prodi.jurusan.nama}` : ''
                }.`
              : 'Ringkasan aktivitas pemesanan ruangan program studi Anda.'}
          </p>
        </div>
        <div className="page-actions">
          <Link to="/app/kalender" className="btn btn-primary">
            <Plus size={16} /> Pesan Ruangan
          </Link>
        </div>
      </div>

      {isLoading ? (
        <>
          <Skeleton style={{ height: 88, borderRadius: 20 }} />
          <div className="stats-grid" style={{ marginBottom: 0 }}>
            {Array.from({ length: 4 }).map((_, index) => (
              <StatCardSkeleton key={index} />
            ))}
          </div>
          <div className="grid grid-2-1">
            <Skeleton style={{ height: 320, borderRadius: 20 }} />
            <Skeleton style={{ height: 320, borderRadius: 20 }} />
          </div>
        </>
      ) : isError || !data ? (
        <EmptyState
          title="Gagal memuat dashboard"
          description="Data dashboard tidak dapat diambil saat ini."
          action={
            <Button variant="secondary" onClick={() => refetch()}>
              Coba lagi
            </Button>
          }
        />
      ) : (
        <>
          <WarBanner war={data.war} />

          <div className="stats-grid" style={{ marginBottom: 0 }}>
            <StatCard
              label="Booking Aktif"
              value={formatNumber(data.stats.total_booking_aktif)}
              hint="Total booking terkonfirmasi pada periode aktif"
              icon={CalendarCheck2}
              tone="accent"
            />
            <StatCard
              label="Jadwal Hari Ini"
              value={formatNumber(data.stats.jadwal_hari_ini)}
              hint={formatDate(today, 'EEEE, dd MMM yyyy')}
              icon={CalendarDays}
              tone="success"
            />
            <StatCard
              label="Jadwal Mendatang"
              value={formatNumber(data.stats.jadwal_mendatang)}
              hint="Booking aktif yang belum selesai"
              icon={CalendarClock}
              tone="info"
            />
            <StatCard
              label="Slot Terpakai"
              value={formatNumber(data.stats.total_slot_terpakai)}
              hint="Akumulasi slot pada booking aktif"
              icon={LayoutGrid}
              tone="warning"
            />
          </div>

          <div className="grid grid-2-1">
            <SectionCard
              title="Jadwal Hari Ini"
              subtitle={formatDateLong(today)}
              actions={
                <Link to="/app/booking" className="link-btn row" style={{ gap: 4 }}>
                  Semua booking <ArrowRight size={14} />
                </Link>
              }
            >
              {data.jadwal_hari_ini.length === 0 ? (
                <EmptyState
                  icon={CalendarDays}
                  title="Tidak ada jadwal hari ini"
                  description="Program studi Anda belum memiliki booking aktif untuk hari ini. Gunakan kalender untuk mencari slot yang tersedia."
                  action={
                    <Link to="/app/kalender" className="btn btn-soft btn-sm">
                      <DoorOpen size={15} /> Buka Kalender Ruangan
                    </Link>
                  }
                />
              ) : (
                <div>
                  {data.jadwal_hari_ini.map((booking) => (
                    <BookingRow key={booking.id} booking={booking} />
                  ))}
                </div>
              )}
            </SectionCard>

            <SectionCard
              title="Booking Aktif Terbaru"
              subtitle="5 booking aktif dalam periode berjalan"
            >
              {data.booking_aktif.length === 0 ? (
                <EmptyState
                  icon={CalendarCheck2}
                  title="Belum ada booking aktif"
                  description="Booking yang Anda buat pada periode aktif akan tampil di sini."
                />
              ) : (
                <div className="stack" style={{ gap: 12 }}>
                  {data.booking_aktif.map((booking) => (
                    <div
                      key={booking.id}
                      style={{
                        padding: '12px 14px',
                        border: '1px solid var(--border)',
                        borderRadius: 14,
                        background: 'var(--surface-subtle)',
                      }}
                    >
                      <div className="row-between" style={{ alignItems: 'flex-start' }}>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 700, fontSize: 13.5 }}>{booking.nama_kegiatan}</div>
                          <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
                            {booking.ruangan?.nama ?? '-'}
                          </div>
                        </div>
                        <span className="chip mono">
                          <Clock3 size={12} /> {formatTimeRange(booking.jam_mulai, booking.jam_selesai)}
                        </span>
                      </div>
                      <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>
                        {formatDate(booking.tanggal, 'EEEE, dd MMM yyyy')} • {booking.jumlah_slot} slot
                      </div>
                    </div>
                  ))}
                  {data.periode_aktif ? (
                    <div className="muted" style={{ fontSize: 12, textAlign: 'center', paddingTop: 4 }}>
                      Periode aktif: {data.periode_aktif.nama}
                    </div>
                  ) : null}
                </div>
              )}
            </SectionCard>
          </div>
        </>
      )}
    </div>
  );
}
