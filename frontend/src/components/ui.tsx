import {
  forwardRef,
  useEffect,
  useId,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Info,
  Inbox,
  Loader2,
  Moon,
  Sun,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useThemeStore } from '@/stores/theme';
import { useToastStore, type ToastItem } from '@/stores/toast';

export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

/* --------------------------------- Spinner -------------------------------- */

export function Spinner({ size = 18, className }: { size?: number; className?: string }) {
  return <Loader2 size={size} className={cn('spin', className)} aria-hidden="true" />;
}

/* --------------------------------- Button --------------------------------- */

type ButtonVariant = 'primary' | 'secondary' | 'soft' | 'ghost' | 'danger' | 'outline-danger';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  icon?: LucideIcon;
  block?: boolean;
}

const variantClass: Record<ButtonVariant, string> = {
  primary: 'btn-primary',
  secondary: 'btn-secondary',
  soft: 'btn-soft',
  ghost: 'btn-ghost',
  danger: 'btn-danger',
  'outline-danger': 'btn-outline-danger',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading = false, icon: Icon, block, className, children, disabled, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type="button"
      className={cn(
        'btn',
        variantClass[variant],
        size === 'sm' && 'btn-sm',
        size === 'lg' && 'btn-lg',
        block && 'btn-block',
        className,
      )}
      disabled={disabled || loading}
      {...rest}
    >
      {loading ? <span className="btn-spinner" aria-hidden="true" /> : Icon ? <Icon size={16} /> : null}
      {children}
    </button>
  );
});

/* --------------------------------- Fields --------------------------------- */

interface FieldProps {
  label?: ReactNode;
  htmlFor?: string;
  error?: string | null;
  hint?: ReactNode;
  required?: boolean;
  className?: string;
  children: ReactNode;
}

export function Field({ label, htmlFor, error, hint, required, className, children }: FieldProps) {
  return (
    <div className={cn('field', className)}>
      {label ? (
        <label className="field-label" htmlFor={htmlFor}>
          {label}
          {required ? <span className="req">*</span> : null}
        </label>
      ) : null}
      {children}
      {error ? (
        <span className="field-error" role="alert">
          {error}
        </span>
      ) : hint ? (
        <span className="field-hint">{hint}</span>
      ) : null}
    </div>
  );
}

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: ReactNode;
  error?: string | null;
  hint?: ReactNode;
  icon?: LucideIcon;
  action?: ReactNode;
  fieldClassName?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, error, hint, icon: Icon, action, fieldClassName, className, id, required, ...rest },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;

  const control = Icon || action ? (
    <div className={cn('input-wrap', !label && !error && !hint ? fieldClassName : undefined)}>
      {Icon ? (
        <span className="input-icon">
          <Icon size={17} />
        </span>
      ) : null}
      <input
        ref={ref}
        id={inputId}
        className={cn('input', className)}
        aria-invalid={error ? 'true' : undefined}
        {...rest}
      />
      {action ? <span className="input-action-wrap">{action}</span> : null}
    </div>
  ) : (
    <input
      ref={ref}
      id={inputId}
      className={cn('input', className)}
      aria-invalid={error ? 'true' : undefined}
      {...rest}
    />
  );

  if (!label && !error && !hint) return control;

  return (
    <Field label={label} htmlFor={inputId} error={error} hint={hint} required={required} className={fieldClassName}>
      {control}
    </Field>
  );
});

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: ReactNode;
  error?: string | null;
  hint?: ReactNode;
  fieldClassName?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, error, hint, fieldClassName, className, id, required, children, ...rest },
  ref,
) {
  const generatedId = useId();
  const selectId = id ?? generatedId;
  const control = (
    <select
      ref={ref}
      id={selectId}
      className={cn('select', className)}
      aria-invalid={error ? 'true' : undefined}
      {...rest}
    >
      {children}
    </select>
  );

  if (!label && !error && !hint) return control;

  return (
    <Field label={label} htmlFor={selectId} error={error} hint={hint} required={required} className={fieldClassName}>
      {control}
    </Field>
  );
});

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: ReactNode;
  error?: string | null;
  hint?: ReactNode;
  fieldClassName?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, error, hint, fieldClassName, className, id, required, ...rest },
  ref,
) {
  const generatedId = useId();
  const textareaId = id ?? generatedId;
  const control = (
    <textarea
      ref={ref}
      id={textareaId}
      className={cn('textarea', className)}
      aria-invalid={error ? 'true' : undefined}
      {...rest}
    />
  );

  if (!label && !error && !hint) return control;

  return (
    <Field label={label} htmlFor={textareaId} error={error} hint={hint} required={required} className={fieldClassName}>
      {control}
    </Field>
  );
});

/* --------------------------------- Badges --------------------------------- */

export function Badge({
  children,
  tone = 'default',
  dot = false,
  className,
}: {
  children: ReactNode;
  tone?: 'default' | 'success' | 'warning' | 'danger' | 'info' | 'accent' | 'gold';
  dot?: boolean;
  className?: string;
}) {
  return (
    <span className={cn('badge', tone !== 'default' && `badge-${tone}`, className)}>
      {dot ? <span className="badge-dot" /> : null}
      {children}
    </span>
  );
}

export function BookingStatusBadge({ status, label }: { status: string; label?: string }) {
  const tone = status === 'confirmed' ? 'success' : status === 'cancelled_by_dekanat' ? 'danger' : 'warning';
  const text = label ?? (status === 'confirmed' ? 'Terkonfirmasi' : status === 'cancelled_by_dekanat' ? 'Dibatalkan Dekanat' : 'Dibatalkan Prodi');
  return (
    <Badge tone={tone} dot>
      {text}
    </Badge>
  );
}

export function PeriodeStatusBadge({ status, label }: { status: string; label?: string }) {
  const tone = status === 'aktif' ? 'success' : status === 'draft' ? 'info' : status === 'tutup' ? 'warning' : 'default';
  return <Badge tone={tone} dot>{label ?? status}</Badge>;
}

/* --------------------------------- Alerts --------------------------------- */

export function Alert({
  tone = 'info',
  children,
  icon: Icon,
}: {
  tone?: 'info' | 'warning' | 'danger' | 'success';
  children: ReactNode;
  icon?: LucideIcon;
}) {
  const defaultIcon = tone === 'danger' || tone === 'warning' ? AlertTriangle : tone === 'success' ? CheckCircle2 : Info;
  const IconComp = Icon ?? defaultIcon;
  return (
    <div className={cn('alert', tone !== 'info' && `alert-${tone}`)} role={tone === 'danger' ? 'alert' : undefined}>
      <IconComp size={17} />
      <div>{children}</div>
    </div>
  );
}

/* ------------------------------ Cards / stats ----------------------------- */

export function SectionCard({
  title,
  subtitle,
  actions,
  children,
  className,
  bodyClassName,
  noPad,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  noPad?: boolean;
}) {
  return (
    <section className={cn('card', className)}>
      {title || actions ? (
        <div className={cn('card-header', noPad ? 'card-pad' : 'card-pad', 'mb-0')} style={noPad ? undefined : { paddingBottom: 14 }}>
          <div style={{ minWidth: 0 }}>
            {title ? <h2 className="card-title">{title}</h2> : null}
            {subtitle ? <p className="card-subtitle">{subtitle}</p> : null}
          </div>
          {actions ? <div className="row-wrap">{actions}</div> : null}
        </div>
      ) : null}
      <div className={cn(!noPad && 'card-pad', !noPad && Boolean(title || actions) && 'pt-0', bodyClassName)} style={!noPad && (title || actions) ? { paddingTop: 0 } : undefined}>
        {children}
      </div>
    </section>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'accent',
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: LucideIcon;
  tone?: 'accent' | 'success' | 'warning' | 'danger' | 'info';
}) {
  const toneStyle: Record<string, { background: string; color: string }> = {
    accent: { background: 'var(--accent-soft)', color: 'var(--accent)' },
    success: { background: 'var(--success-bg)', color: 'var(--success)' },
    warning: { background: 'var(--warning-bg)', color: 'var(--warning)' },
    danger: { background: 'var(--danger-bg)', color: 'var(--danger)' },
    info: { background: 'var(--info-bg)', color: 'var(--info)' },
  };
  return (
    <div className="stat-card">
      <div className="stat-head">
        <span className="stat-label">{label}</span>
        {Icon ? (
          <span className="stat-icon" style={toneStyle[tone]}>
            <Icon size={18} />
          </span>
        ) : null}
      </div>
      <div className="stat-value">{value}</div>
      {hint ? <div className="stat-hint">{hint}</div> : null}
    </div>
  );
}

/* ------------------------------ Empty / skeleton -------------------------- */

export function EmptyState({
  title,
  description,
  icon: Icon = Inbox,
  action,
}: {
  title: string;
  description?: string;
  icon?: LucideIcon;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon">
        <Icon size={24} />
      </span>
      <div className="empty-title">{title}</div>
      {description ? <div className="empty-desc">{description}</div> : null}
      {action ? <div style={{ marginTop: 8 }}>{action}</div> : null}
    </div>
  );
}

export function Skeleton({ style, className }: { style?: React.CSSProperties; className?: string }) {
  return <div className={cn('skeleton', className)} style={style} aria-hidden="true" />;
}

export function TableSkeleton({ rows = 5, cols = 4 }: { rows?: number; cols?: number }) {
  const widths = ['82%', '68%', '56%', '74%', '48%', '64%'];
  return (
    <div className="stack" style={{ gap: 12 }} role="status" aria-label="Memuat data tabel">
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
          gap: 14,
          paddingBottom: 10,
          borderBottom: '1px solid var(--border)',
        }}
      >
        {Array.from({ length: cols }).map((_, c) => (
          <Skeleton key={c} style={{ height: 12, width: '52%' }} />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, r) => (
        <div
          key={r}
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
            gap: 14,
            alignItems: 'center',
            padding: '6px 0',
          }}
        >
          {Array.from({ length: cols }).map((__, c) => (
            <div key={c} className="stack" style={{ gap: 6 }}>
              <Skeleton style={{ height: 14, width: widths[(r + c) % widths.length] }} />
              {c === 0 ? <Skeleton style={{ height: 10, width: '44%' }} /> : null}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

export function StatCardSkeleton() {
  return (
    <div className="stat-card" aria-hidden="true">
      <div className="stat-head">
        <Skeleton style={{ height: 13, width: '54%' }} />
        <Skeleton style={{ width: 38, height: 38, borderRadius: 12 }} />
      </div>
      <Skeleton style={{ height: 30, width: '42%', marginTop: 10 }} />
      <Skeleton style={{ height: 11, width: '76%', marginTop: 8 }} />
    </div>
  );
}

export function CalendarGridSkeleton({ rooms = 5, slots = 7 }: { rooms?: number; slots?: number }) {
  return (
    <div className="stack" style={{ gap: 10 }} role="status" aria-label="Memuat kalender ruangan">
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `92px repeat(${rooms}, minmax(0, 1fr))`,
          gap: 8,
          paddingBottom: 8,
          borderBottom: '1px solid var(--border)',
        }}
      >
        <Skeleton style={{ height: 42, borderRadius: 10 }} />
        {Array.from({ length: rooms }).map((_, c) => (
          <div key={c} className="stack" style={{ gap: 5 }}>
            <Skeleton style={{ height: 14, width: '72%' }} />
            <Skeleton style={{ height: 10, width: '52%' }} />
            <Skeleton style={{ height: 16, width: '64%', borderRadius: 999 }} />
          </div>
        ))}
      </div>
      {Array.from({ length: slots }).map((_, r) => (
        <div
          key={r}
          style={{
            display: 'grid',
            gridTemplateColumns: `92px repeat(${rooms}, minmax(0, 1fr))`,
            gap: 8,
          }}
        >
          <Skeleton style={{ height: 46, borderRadius: 10 }} />
          {Array.from({ length: rooms }).map((__, c) => (
            <Skeleton key={c} style={{ height: 46, borderRadius: 10 }} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function ScheduleListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="public-schedule-list" role="status" aria-label="Memuat jadwal">
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="public-schedule-item" aria-hidden="true">
          <Skeleton style={{ height: 58, borderRadius: 11 }} />
          <div className="stack" style={{ gap: 8 }}>
            <Skeleton style={{ height: 15, width: '58%' }} />
            <div className="row" style={{ gap: 10 }}>
              <Skeleton style={{ height: 11, width: 110 }} />
              <Skeleton style={{ height: 11, width: 90 }} />
            </div>
          </div>
          <div className="stack" style={{ gap: 6, alignItems: 'flex-end' }}>
            <Skeleton style={{ height: 14, width: '68%' }} />
            <Skeleton style={{ height: 11, width: '84%' }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function NotificationListSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="stack" style={{ gap: 12, padding: '14px 16px' }} role="status" aria-label="Memuat notifikasi">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="row" style={{ gap: 10, alignItems: 'flex-start' }} aria-hidden="true">
          <Skeleton style={{ width: 8, height: 8, borderRadius: 999, marginTop: 5, flex: 'none' }} />
          <div className="stack" style={{ gap: 6, flex: 1 }}>
            <Skeleton style={{ height: 13, width: '62%' }} />
            <Skeleton style={{ height: 11, width: '92%' }} />
            <Skeleton style={{ height: 10, width: '34%' }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function AppShellSkeleton() {
  return (
    <div className="app-shell" role="status" aria-label="Memuat aplikasi Jadwalin FT">
      <aside className="sidebar" aria-hidden="true">
        <div className="sidebar-brand">
          <img src="/logo.svg" alt="Logo Jadwalin FT" />
          <div className="stack" style={{ gap: 6, flex: 1 }}>
            <Skeleton className="skeleton-dark" style={{ height: 14, width: '70%' }} />
            <Skeleton className="skeleton-dark" style={{ height: 10, width: '88%' }} />
          </div>
        </div>
        <div className="stack" style={{ gap: 10, padding: '14px 4px', flex: 1 }}>
          {Array.from({ length: 7 }).map((_, i) => (
            <Skeleton key={i} className="skeleton-dark" style={{ height: 34, borderRadius: 10 }} />
          ))}
        </div>
        <div className="sidebar-footer">
          <Skeleton className="skeleton-dark" style={{ height: 52, borderRadius: 14 }} />
        </div>
      </aside>
      <div className="main" aria-hidden="true">
        <header className="topbar">
          <Skeleton style={{ height: 20, width: 160, marginRight: 'auto' }} />
          <Skeleton style={{ width: 36, height: 36, borderRadius: 10 }} />
          <Skeleton style={{ width: 36, height: 36, borderRadius: 10 }} />
          <Skeleton style={{ width: 120, height: 36, borderRadius: 12 }} />
        </header>
        <main className="content">
          <div className="stack" style={{ gap: 20 }}>
            <div className="stack" style={{ gap: 8 }}>
              <Skeleton style={{ height: 26, width: 220 }} />
              <Skeleton style={{ height: 14, width: '48%' }} />
            </div>
            <Skeleton style={{ height: 86, borderRadius: 20 }} />
            <div className="stats-grid">
              {Array.from({ length: 4 }).map((_, i) => (
                <StatCardSkeleton key={i} />
              ))}
            </div>
            <div className="grid grid-2-1">
              <Skeleton style={{ height: 300, borderRadius: 20 }} />
              <Skeleton style={{ height: 300, borderRadius: 20 }} />
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

/* ------------------------------- Pagination ------------------------------- */

export function Pagination({
  meta,
  onPageChange,
}: {
  meta?: { current_page: number; last_page: number; per_page: number; total: number } | null;
  onPageChange: (page: number) => void;
}) {
  if (!meta || meta.total === 0) return null;
  const start = (meta.current_page - 1) * meta.per_page + 1;
  const end = Math.min(meta.total, meta.current_page * meta.per_page);
  const pages: number[] = [];
  const current = meta.current_page;
  const last = meta.last_page;
  const from = Math.max(1, Math.min(current - 1, last - 2));
  const to = Math.min(last, Math.max(current + 1, from + 2));
  for (let p = Math.max(1, from); p <= to; p++) pages.push(p);

  return (
    <div className="pagination">
      <span>
        Menampilkan <strong>{start}</strong>–<strong>{end}</strong> dari <strong>{meta.total}</strong> data
      </span>
      <div className="pagination-controls">
        <button
          type="button"
          className="page-num"
          disabled={current <= 1}
          onClick={() => onPageChange(current - 1)}
          aria-label="Halaman sebelumnya"
        >
          <ChevronLeft size={16} />
        </button>
        {from > 1 ? <span className="muted">…</span> : null}
        {pages.map((page) => (
          <button
            key={page}
            type="button"
            className={cn('page-num', page === current && 'active')}
            onClick={() => onPageChange(page)}
            aria-current={page === current ? 'page' : undefined}
          >
            {page}
          </button>
        ))}
        {to < last ? <span className="muted">…</span> : null}
        <button
          type="button"
          className="page-num"
          disabled={current >= last}
          onClick={() => onPageChange(current + 1)}
          aria-label="Halaman berikutnya"
        >
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
}

/* -------------------------------- SlideOver ------------------------------- */

export function SlideOver({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  wide = false,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      className="drawer-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside className={cn('drawer-panel', wide && 'drawer-wide')} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="drawer-header">
          <div style={{ minWidth: 0 }}>
            <h2 className="drawer-title" id={titleId}>
              {title}
            </h2>
            {subtitle ? <p className="drawer-subtitle">{subtitle}</p> : null}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Tutup panel" style={{ width: 38, height: 38 }}>
            <X size={18} />
          </button>
        </div>
        <div className="drawer-body">{children}</div>
        {footer ? <div className="drawer-footer">{footer}</div> : null}
      </aside>
    </div>,
    document.body,
  );
}

/* ------------------------------ ConfirmDialog ----------------------------- */

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Konfirmasi',
  cancelLabel = 'Batal',
  tone = 'danger',
  loading = false,
  icon: Icon,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  loading?: boolean;
  icon?: LucideIcon;
}) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !loading) onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose, loading]);

  if (!open) return null;
  const IconComp = Icon ?? (tone === 'danger' ? AlertTriangle : Info);

  return createPortal(
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !loading) onClose();
      }}
    >
      <div className="modal-panel" role="alertdialog" aria-modal="true" aria-labelledby={titleId}>
        <div className={cn('modal-icon', tone === 'danger' && 'danger')}>
          <IconComp size={22} />
        </div>
        <h2 className="modal-title" id={titleId}>
          {title}
        </h2>
        {description ? <div className="modal-desc">{description}</div> : null}
        <div className="modal-actions">
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/* --------------------------------- Toast ---------------------------------- */

const toastIcon: Record<ToastItem['kind'], LucideIcon> = {
  success: CheckCircle2,
  error: AlertTriangle,
  info: Info,
};

export function ToastHost() {
  const items = useToastStore((s) => s.items);
  const remove = useToastStore((s) => s.remove);

  if (items.length === 0) return null;

  return createPortal(
    <div className="toast-host" aria-live="polite" aria-atomic="false">
      {items.map((toast) => {
        const Icon = toastIcon[toast.kind];
        return (
          <div key={toast.id} className={cn('toast', `toast-${toast.kind}`)} role="status">
            <Icon size={18} style={{ flex: 'none', marginTop: 1 }} />
            <div className="toast-content">
              <div className="toast-title">{toast.title}</div>
              {toast.message ? <div className="secondary">{toast.message}</div> : null}
            </div>
            <button type="button" className="toast-close" onClick={() => remove(toast.id)} aria-label="Tutup notifikasi">
              <X size={16} />
            </button>
          </div>
        );
      })}
    </div>,
    document.body,
  );
}

/* ------------------------------ Theme toggle ------------------------------ */

export function ThemeToggle({ className }: { className?: string }) {
  const theme = useThemeStore((s) => s.theme);
  const toggle = useThemeStore((s) => s.toggle);
  return (
    <button
      type="button"
      className={cn('icon-btn', className)}
      onClick={toggle}
      aria-label={theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
      title={theme === 'dark' ? 'Mode terang' : 'Mode gelap'}
    >
      {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  );
}
