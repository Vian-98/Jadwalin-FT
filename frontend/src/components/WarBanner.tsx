import { useEffect, useState } from 'react';
import { Activity } from 'lucide-react';
import type { WarInfo } from '@/lib/types';
import { countdownText, formatDateLong } from '@/lib/format';

function useTickingSeconds(initial: number, running: boolean): number {
  const [seconds, setSeconds] = useState(initial);
  useEffect(() => {
    setSeconds(initial);
  }, [initial]);
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setSeconds((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [running]);
  return seconds;
}

export default function WarBanner({ war }: { war: WarInfo }) {
  const running = war.status === 'aktif';
  const remaining = useTickingSeconds(war.detik_tersisa, running);

  if (war.status === 'tidak_ada') {
    return (
      <div className="alert">
        <Activity size={17} />
        <div>
          <strong>Belum ada periode War aktif.</strong> Booking ruangan belum dapat dilakukan sampai Staff Dekanat
          membuat dan mengaktifkan periode War.
        </div>
      </div>
    );
  }

  return (
    <div
      className="card"
      style={{
        padding: '18px 22px',
        display: 'flex',
        alignItems: 'center',
        gap: 18,
        flexWrap: 'wrap',
        borderColor: 'var(--accent)',
        background: 'linear-gradient(120deg, var(--accent-soft), transparent 55%), var(--surface)',
      }}
    >
      <span className="stat-icon" style={{ width: 46, height: 46, borderRadius: 14 }}>
        <Activity size={21} />
      </span>
      <div style={{ minWidth: 0, flex: '1 1 240px' }}>
        <div className="row-wrap" style={{ gap: 8 }}>
          <strong style={{ fontSize: 15.5 }}>{war.nama_periode}</strong>
          {war.status === 'aktif' ? (
            <span className="badge badge-success">
              <span className="badge-dot" /> War sedang berlangsung
            </span>
          ) : war.status === 'belum_mulai' ? (
            <span className="badge badge-info">
              <span className="badge-dot" /> Menunggu jadwal War
            </span>
          ) : (
            <span className="badge badge-warning">
              <span className="badge-dot" /> War telah berakhir
            </span>
          )}
        </div>
        <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>
          {war.status === 'belum_mulai'
            ? `War dimulai ${formatDateLong(war.tanggal_mulai_war)}`
            : `Berakhir ${formatDateLong(war.tanggal_akhir_war)}`}
          {war.semester ? ` • Semester ${war.semester} ${war.tahun_akademik ?? ''}` : ''}
        </div>
      </div>
      <div style={{ textAlign: 'right' }}>
        <div
          className="muted"
          style={{ fontSize: 11.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}
        >
          {war.status === 'belum_mulai' ? 'Mulai dalam' : war.status === 'aktif' ? 'Sisa waktu War' : 'Status'}
        </div>
        <div
          className="mono"
          style={{
            fontSize: 20,
            fontWeight: 700,
            marginTop: 2,
            color: war.status === 'aktif' && remaining < 86400 ? 'var(--warning)' : 'var(--accent)',
          }}
        >
          {war.status === 'selesai' ? 'Selesai' : countdownText(remaining)}
        </div>
      </div>
    </div>
  );
}
