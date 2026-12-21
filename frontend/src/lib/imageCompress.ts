/**
 * Kompresi & center-crop foto profil di sisi klien sebelum dikirim ke server.
 * Hemat bandwidth hingga >95% (foto kamera 8 MB -> ~30-90 KB WebP/JPEG) sekaligus
 * memvalidasi resolusi minimum 100x100 piksel secara instan.
 */
const MAX_TARGET_BYTES = 145 * 1024; // 145 KB agar selalu di bawah batas 150 KB server
const MIN_DIMENSION = 100;

export async function compressAvatarFile(file: File): Promise<File> {
  const bitmap = await loadImage(file);
  const { width, height } = bitmap;

  if (width < MIN_DIMENSION || height < MIN_DIMENSION) {
    throw new Error('Resolusi foto terlalu kecil. Gunakan foto minimal 100×100 piksel agar tidak buram.');
  }

  const side = Math.min(width, height);
  const sx = Math.floor((width - side) / 2);
  const sy = Math.floor((height - side) / 2);

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return file;

  const sizes = Array.from(new Set([Math.min(side, 512), Math.min(side, 384), Math.min(side, 256)]));
  const qualities = [0.85, 0.75, 0.65, 0.55];
  const preferWebp = supportsWebpEncode();
  const mime = preferWebp ? 'image/webp' : 'image/jpeg';
  const ext = preferWebp ? 'webp' : 'jpg';

  let bestBlob: Blob | null = null;

  for (const target of sizes) {
    canvas.width = target;
    canvas.height = target;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, target, target);
    ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, target, target);

    for (const q of qualities) {
      const blob = await canvasToBlob(canvas, mime, q);
      if (!blob) continue;
      bestBlob = blob;
      if (blob.size <= MAX_TARGET_BYTES) {
        return new File([blob], `avatar.${ext}`, { type: mime });
      }
    }
  }

  if (bestBlob) {
    return new File([bestBlob], `avatar.${ext}`, { type: mime });
  }
  return file;
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('File gambar rusak atau tidak dapat dibaca.'));
    };
    img.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), type, quality));
}

function supportsWebpEncode(): boolean {
  try {
    const c = document.createElement('canvas');
    c.width = 1;
    c.height = 1;
    return c.toDataURL('image/webp').startsWith('data:image/webp');
  } catch {
    return false;
  }
}
