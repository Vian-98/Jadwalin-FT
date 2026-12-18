import { format, parseISO } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';

export function parseLocalDate(value?: string | null): Date | null {
  if (!value) return null;
  try {
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return parseISO(`${value}T00:00:00`);
    }
    return parseISO(value);
  } catch {
    return new Date(value);
  }
}

export function formatDate(value?: string | null, pattern = 'dd MMM yyyy'): string {
  const date = parseLocalDate(value);
  if (!date || Number.isNaN(date.getTime())) return '-';
  return format(date, pattern, { locale: idLocale });
}

export function formatDateLong(value?: string | null): string {
  return formatDate(value, 'EEEE, dd MMMM yyyy');
}

export function formatDateTime(value?: string | null): string {
  const date = parseLocalDate(value);
  if (!date || Number.isNaN(date.getTime())) return '-';
  return format(date, 'dd MMM yyyy • HH:mm', { locale: idLocale });
}

export function formatDateShort(value?: string | null): string {
  return formatDate(value, 'dd/MM/yyyy');
}

export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '0';
  return new Intl.NumberFormat('id-ID').format(value);
}

export function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined) return '0%';
  return `${Number(value).toLocaleString('id-ID', { maximumFractionDigits: 1 })}%`;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function roleLabel(role: string): string {
  return role === 'staff_dekanat' ? 'Staff Dekanat' : 'Staff Prodi';
}

export function toDateInput(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

export function todayInput(): string {
  return toDateInput(new Date());
}

export function dayName(day: number): string {
  return ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'][day] ?? '-';
}

export function relativeTime(iso?: string | null): string {
  const date = parseLocalDate(iso);
  if (!date) return '-';
  const diff = Date.now() - date.getTime();
  const mins = Math.round(diff / 60000);
  if (mins < 1) return 'baru saja';
  if (mins < 60) return `${mins} menit lalu`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} jam lalu`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} hari lalu`;
  return formatDate(iso, 'dd MMM yyyy');
}

export function errorMessage(error: unknown, fallback = 'Terjadi kesalahan.'): string {
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export function formatTimeRange(start: string, end: string): string {
  return `${start}–${end}`;
}

export function countdownText(seconds: number): string {
  if (seconds <= 0) return '00:00:00';
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const hms = [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
  return d > 0 ? `${d} hari ${hms}` : hms;
}
