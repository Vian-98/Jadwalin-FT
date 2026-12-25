import type { Ruangan } from '@/lib/types';
import { Badge, SlideOver } from '@/components/ui';

export type RoomInfo = Pick<
  Ruangan,
  'nama' | 'kode' | 'lantai' | 'kapasitas' | 'minimal_mahasiswa' | 'fasilitas' | 'kondisi' | 'catatan' | 'gedung'
>;

const KONDISI = {
  baik: { label: 'Baik', tone: 'success' },
  rusak_ringan: { label: 'Rusak ringan', tone: 'warning' },
  rusak_berat: { label: 'Rusak berat', tone: 'danger' },
} as const;

const JUMLAH = [
  ['ac', 'AC'],
  ['kipas_angin', 'Kipas angin'],
  ['proyektor', 'Proyektor'],
  ['tv', 'TV'],
  ['papan_tulis', 'Papan tulis'],
  ['meja_dosen', 'Meja dosen'],
] as const;

export function lokasiRuangan(room?: { lantai?: string | null; gedung?: { nama: string } | null } | null): string {
  if (!room) return '-';
  const lantai = room.lantai ? (/lantai/i.test(room.lantai) ? room.lantai : `Lantai ${room.lantai}`) : null;
  return [room.gedung?.nama, lantai].filter(Boolean).join(' • ') || '-';
}

/** Fasilitas, lokasi, dan jumlah kursi satu ruangan. */
export default function RoomDetail({ room, onClose }: { room: RoomInfo | null; onClose: () => void }) {
  const f = room?.fasilitas ?? {};
  const fasilitas = [
    ...JUMLAH.filter(([key]) => Number(f[key]) > 0).map(([key, label]) => `${f[key]} ${label}`),
    f.jaringan_internet ? 'Internet' : null,
    f.gorden_layar ? 'Gorden/layar' : null,
  ].filter(Boolean) as string[];

  const rows: [string, string][] = room
    ? [
        ['Lokasi', lokasiRuangan(room)],
        ['Kapasitas', `${room.kapasitas} mahasiswa`],
        ['Jumlah kursi', f.kursi_mahasiswa ? `${f.kursi_mahasiswa} kursi` : 'Belum didata'],
        ['Minimal mahasiswa', room.minimal_mahasiswa ? `${room.minimal_mahasiswa} mahasiswa` : 'Tidak dibatasi'],
      ]
    : [];

  return (
    <SlideOver open={room !== null} onClose={onClose} title={room?.nama ?? ''} subtitle={room && room.kode !== room.nama ? `Kode ${room.kode}` : undefined}>
      {room ? (
        <div className="stack" style={{ gap: 22 }}>
          <div className="detail-list">
            {rows.map(([key, value]) => (
              <div className="detail-row" key={key}>
                <span className="detail-key">{key}</span>
                <span className="detail-val">{value}</span>
              </div>
            ))}
            <div className="detail-row">
              <span className="detail-key">Kondisi</span>
              <Badge tone={KONDISI[room.kondisi]?.tone ?? 'default'}>{KONDISI[room.kondisi]?.label ?? room.kondisi}</Badge>
            </div>
          </div>
          <div>
            <div className="field-label" style={{ marginBottom: 10 }}>Fasilitas</div>
            {fasilitas.length > 0 ? (
              <div className="row-wrap" style={{ gap: 8 }}>
                {fasilitas.map((item) => <span className="chip" key={item}>{item}</span>)}
              </div>
            ) : (
              <p className="muted">Belum ada data fasilitas.</p>
            )}
          </div>
          {room.catatan ? (
            <div>
              <div className="field-label" style={{ marginBottom: 6 }}>Catatan</div>
              <p className="secondary">{room.catatan}</p>
            </div>
          ) : null}
        </div>
      ) : null}
    </SlideOver>
  );
}
