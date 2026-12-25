import { useEffect, useRef, useState } from 'react';
import { formatNumber } from '@/lib/format';
import { tanpaGerak } from '@/lib/gerak';

/** Angka yang menghitung ke nilai barunya. */
export default function Angka({ nilai }: { nilai: number }) {
  const [tampil, setTampil] = useState(() => (tanpaGerak() ? nilai : 0));
  const sekarang = useRef(tampil);

  useEffect(() => {
    const awal = sekarang.current;
    if (awal === nilai) return;
    if (tanpaGerak() || document.hidden) {
      sekarang.current = nilai;
      setTampil(nilai);
      return;
    }
    const mulai = performance.now();
    let id = requestAnimationFrame(function langkah(waktu) {
      const t = Math.min(1, Math.max(0, (waktu - mulai) / 1100));
      sekarang.current = Math.round(awal + (nilai - awal) * (1 - (1 - t) ** 4));
      setTampil(sekarang.current);
      if (t < 1) id = requestAnimationFrame(langkah);
    });
    return () => cancelAnimationFrame(id);
  }, [nilai]);

  return (
    <>
      <span aria-hidden="true">{formatNumber(tampil)}</span>
      <span className="sr-only">{formatNumber(nilai)}</span>
    </>
  );
}
