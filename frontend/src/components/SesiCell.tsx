import type { SesiSlot } from '@/lib/types';
import { cn } from '@/components/ui';

/** Satu sel ruangan × sesi; dipakai di kalender dan saat memindahkan booking. */
export default function SesiCell({
  slot,
  selected,
  disabled,
  onClick,
}: {
  slot?: SesiSlot;
  selected?: boolean;
  disabled?: boolean;
  onClick?: () => void;
}) {
  if (!slot) return <div className="slot-btn slot-none">Tidak tersedia</div>;

  const { booking } = slot;
  const prodi = booking ? `${booking.prodi_jenjang ?? ''} ${booking.prodi_nama ?? ''}`.trim() : '';
  const title = selected
    ? 'Dipilih'
    : slot.status === 'terbooking'
      ? (booking?.nama_kegiatan ?? 'Terisi')
      : slot.status === 'ditutup'
        ? 'Ditutup'
        : 'Kosong';

  return (
    <button
      type="button"
      className={cn(
        'slot-btn',
        slot.status === 'terbooking' ? (booking?.milik_sendiri ? 'slot-own' : 'slot-terisi') : slot.status === 'ditutup' ? 'slot-ditutup' : 'slot-kosong',
        selected && 'slot-selected',
      )}
      disabled={disabled}
      onClick={onClick}
      aria-label={`${slot.jam_mulai}–${slot.jam_selesai}: ${title}`}
    >
      <span className="slot-sub sesi-inline mono">
        {slot.jam_mulai}–{slot.jam_selesai} <b>{slot.sks} SKS</b>
      </span>
      <span className="slot-title">{title}</span>
      {slot.status === 'terbooking' && !selected ? <span className="slot-sub">{prodi || 'Prodi lain'}</span> : null}
    </button>
  );
}
