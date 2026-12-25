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

  const [label, kelas] = {
    aktif: ['War sedang berlangsung', 'aktif'],
    belum_mulai: ['Menunggu jadwal War', ''],
    selesai: ['War telah berakhir', ''],
  }[war.status];

  return (
    <div className="war-banner">
      <div className="war-info">
        <div className="row-wrap" style={{ gap: 10 }}>
          <strong>{war.nama_periode}</strong>
          <span className={`war-status ${kelas}`}>
            <span className="badge-dot" /> {label}
          </span>
        </div>
        <p>
          {war.status === 'belum_mulai'
            ? `War dimulai ${formatDateLong(war.tanggal_mulai_war)}`
            : `Berakhir ${formatDateLong(war.tanggal_akhir_war)}`}
          {war.semester ? ` • Semester ${war.semester} ${war.tahun_akademik ?? ''}` : ''}
        </p>
      </div>
      {war.status === 'selesai' ? null : (
        <div className="war-waktu">
          <span>{war.status === 'belum_mulai' ? 'Mulai dalam' : 'Sisa waktu War'}</span>
          <b className={running && remaining < 86400 ? 'mendesak' : undefined}>{countdownText(remaining)}</b>
        </div>
      )}
    </div>
  );
}
