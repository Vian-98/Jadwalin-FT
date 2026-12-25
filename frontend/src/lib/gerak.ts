import { useEffect, useLayoutEffect, useRef } from 'react';
import { flushSync } from 'react-dom';

export const tanpaGerak = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Ganti isi halaman lewat View Transition; langsung diganti bila browser tidak mendukung. */
export function transisi(ubah: () => void, jenis: 'halaman' | 'tema' = 'halaman') {
  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => { ready: Promise<void>; finished: Promise<void> };
  };
  if (!doc.startViewTransition || tanpaGerak()) {
    ubah();
    return null;
  }
  const akar = document.documentElement;
  akar.dataset.transisi = jenis;
  const vt = doc.startViewTransition(() => flushSync(ubah));
  // Transisi yang disela transisi berikutnya menolak promise ini; bukan kesalahan.
  vt.ready.catch(() => {});
  vt.finished.catch(() => {}).finally(() => {
    if (akar.dataset.transisi === jenis) delete akar.dataset.transisi;
  });
  return vt;
}

/** Tema baru menyebar membentuk lingkaran dari tombol yang ditekan. */
export function transisiTema(tombol: HTMLElement, ubah: () => void) {
  const kotak = tombol.getBoundingClientRect();
  const x = kotak.left + kotak.width / 2;
  const y = kotak.top + kotak.height / 2;
  const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  transisi(ubah, 'tema')?.ready.then(
    () =>
      document.documentElement.animate(
        { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
        { duration: 620, easing: 'cubic-bezier(0.5, 0, 0.1, 1)', pseudoElement: '::view-transition-new(root)' },
      ),
    () => {},
  );
}

/** Penanda pilihan yang mengalir ke tombol aktif. Pasang ref pada pembungkusnya. */
export function useGeser<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const ukur = useRef(() => {
    const wadah = ref.current;
    const aktif = wadah?.querySelector<HTMLElement>('.is-active, .active');
    if (!wadah) return;
    wadah.classList.toggle('ada-pilihan', !!aktif);
    if (!aktif) return;
    const w = wadah.getBoundingClientRect();
    const a = aktif.getBoundingClientRect();
    if (!a.width) return;
    const kiri = a.left - w.left - wadah.clientLeft + wadah.scrollLeft;
    const atas = a.top - w.top - wadah.clientTop + wadah.scrollTop;
    const lama = parseFloat(wadah.style.getPropertyValue('--g-kiri') || String(kiri));
    wadah.dataset.arah = kiri < lama ? 'kiri' : 'kanan';
    wadah.style.setProperty('--g-kiri', `${kiri}px`);
    wadah.style.setProperty('--g-kanan', `${wadah.clientWidth - kiri - a.width}px`);
    wadah.style.setProperty('--g-atas', `${atas}px`);
    wadah.style.setProperty('--g-tinggi', `${a.height}px`);
  }).current;

  useLayoutEffect(ukur);
  useEffect(() => {
    const wadah = ref.current;
    if (!wadah) return;
    const pengamat = new ResizeObserver(ukur);
    pengamat.observe(wadah);
    document.fonts?.ready.then(ukur);
    // Posisi pertama tanpa animasi
    const id = requestAnimationFrame(() => requestAnimationFrame(() => wadah.classList.add('siap-geser')));
    return () => {
      cancelAnimationFrame(id);
      pengamat.disconnect();
    };
  }, [ukur]);
  return ref;
}

let nomorLensa = 0;
const TEPI = 26;

function petaLensa(w: number, h: number, r: number) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"><defs><linearGradient id="x"><stop stop-color="#000"/><stop offset="1" stop-color="red"/></linearGradient><linearGradient id="y" x2="0" y2="1"><stop stop-color="#000"/><stop offset="1" stop-color="#00f"/></linearGradient></defs><rect width="${w}" height="${h}"/><rect width="${w}" height="${h}" rx="${r}" fill="url(#x)"/><rect width="${w}" height="${h}" rx="${r}" fill="url(#y)" style="mix-blend-mode:screen"/><rect x="${TEPI / 2}" y="${TEPI / 2}" width="${w - TEPI}" height="${h - TEPI}" rx="${r}" fill="#808080" style="filter:blur(${TEPI / 3}px)"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/** Kaca: kilau mengikuti kursor, dan di Chromium tepinya membiaskan latar seperti lensa. */
export function useKaca<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const kilau = (event: PointerEvent) => {
      const kotak = el.getBoundingClientRect();
      el.style.setProperty('--kx', `${event.clientX - kotak.left}px`);
      el.style.setProperty('--ky', `${event.clientY - kotak.top}px`);
    };
    el.addEventListener('pointermove', kilau);

    // Hanya Chromium yang menerapkan filter SVG pada backdrop-filter
    const chromium = 'userAgentData' in navigator && !matchMedia('(prefers-reduced-transparency: reduce)').matches;
    if (!chromium) return () => el.removeEventListener('pointermove', kilau);

    const id = `lensa-${++nomorLensa}`;
    const wadah = document.createElement('div');
    wadah.setAttribute('aria-hidden', 'true');
    wadah.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
    document.body.append(wadah);
    const pasang = () => {
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      if (!w || !h) return;
      const r = Math.min(parseFloat(getComputedStyle(el).borderRadius) || 0, h / 2);
      wadah.innerHTML = `<svg width="0" height="0"><filter id="${id}" x="0" y="0" width="${w}" height="${h}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feImage href="${petaLensa(w, h, r)}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="peta"/><feGaussianBlur in="SourceGraphic" stdDeviation="5" result="buram"/><feDisplacementMap in="buram" in2="peta" scale="-110" xChannelSelector="R" yChannelSelector="B"/></filter></svg>`;
      el.style.backdropFilter = `url(#${id}) saturate(1.3)`;
    };
    const pengamat = new ResizeObserver(pasang);
    pengamat.observe(el);
    return () => {
      el.removeEventListener('pointermove', kilau);
      pengamat.disconnect();
      wadah.remove();
    };
  }, []);
  return ref;
}

/** Drawer dan modal dilepas React seketika; simpan sebentar supaya animasi tutupnya terlihat. */
export function pasangAnimasiTutup() {
  const lapisan = '.drawer-backdrop, .modal-backdrop, .profile-modal-backdrop';
  new MutationObserver((catatan) => {
    if (tanpaGerak()) return;
    for (const { removedNodes } of catatan) {
      for (const node of removedNodes) {
        if (!(node instanceof HTMLElement) || !node.matches(lapisan) || node.classList.contains('menutup')) continue;
        const salinan = node.cloneNode(true) as HTMLElement;
        salinan.classList.add('menutup');
        salinan.setAttribute('aria-hidden', 'true');
        salinan.setAttribute('inert', '');
        salinan.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
        document.body.append(salinan);
        window.setTimeout(() => salinan.remove(), 240);
      }
    }
  }).observe(document.body, { childList: true });
}
