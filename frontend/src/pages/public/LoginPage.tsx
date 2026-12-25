import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertCircle, ArrowLeft, Eye, EyeOff, KeyRound, Lock, Mail, ShieldCheck, UserCheck } from 'lucide-react';
import { Alert, Button, Input, ThemeToggle } from '@/components/ui';
import { useKaca } from '@/lib/gerak';
import { useAuthStore } from '@/stores/auth';
import { parseApiError } from '@/lib/api';

const schema = z.object({
  email: z.string().min(1, 'Email wajib diisi').email('Format email tidak valid'),
  password: z.string().min(1, 'Password wajib diisi'),
});

type FormValues = z.infer<typeof schema>;

const QUICK_ACCOUNTS = [
  {
    label: 'Staff Dekanat',
    sub: 'Admin Fakultas',
    email: 'dekanat@ft.unila.ac.id',
    password: 'JadwalinFT2026!',
    isAdmin: true,
  },
  {
    label: 'Prodi Teknik Elektro S1',
    sub: 'Jurusan Teknik Elektro',
    email: 'prodi.te@ft.unila.ac.id',
    password: 'JadwalinFT2026!',
    isAdmin: false,
  },
  {
    label: 'Prodi Teknik Sipil S1',
    sub: 'Jurusan Teknik Sipil',
    email: 'prodi.ts@ft.unila.ac.id',
    password: 'JadwalinFT2026!',
    isAdmin: false,
  },
] as const;

export default function LoginPage() {
  const kartuRef = useKaca<HTMLDivElement>();
  const login = useAuthStore((state) => state.login);
  const navigate = useNavigate();
  const location = useLocation();
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [quickBusy, setQuickBusy] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '' },
  });

  const from = (location.state as { from?: string } | null)?.from;

  const performLogin = async (email: string, password: string) => {
    setServerError(null);
    try {
      await login(email.trim(), password);
      navigate(from && from.startsWith('/app') ? from : '/app', { replace: true });
    } catch (error) {
      const parsed = parseApiError(error);
      setServerError(parsed.message);
    }
  };

  const onSubmit = handleSubmit(async (values) => {
    await performLogin(values.email, values.password);
  });

  const handleQuickLogin = async (acc: (typeof QUICK_ACCOUNTS)[number]) => {
    setValue('email', acc.email);
    setValue('password', acc.password);
    setQuickBusy(acc.email);
    await performLogin(acc.email, acc.password);
    setQuickBusy(null);
  };

  return (
    <div className="auth-page">
      <div className="auth-theme-toggle">
        <ThemeToggle />
      </div>

      <div ref={kartuRef} className="auth-card kaca-kilau">
        <div className="auth-brand">
          <img src="/logo.svg" alt="Logo Jadwalin FT" />
          <div>
            <h1>Masuk ke Jadwalin FT</h1>
            <p>Sistem Penjadwalan Ruangan Fakultas Teknik Unila</p>
          </div>
        </div>

        {serverError ? (
          <div style={{ marginBottom: 16 }}>
            <Alert tone="danger" icon={AlertCircle}>
              {serverError}
            </Alert>
          </div>
        ) : null}

        <form className="auth-form" onSubmit={onSubmit} noValidate>
          <Input
            label="Email"
            type="email"
            placeholder="nama@unila.ac.id"
            autoComplete="email"
            icon={Mail}
            error={errors.email?.message}
            {...register('email')}
          />
          <Input
            label="Password"
            type={showPassword ? 'text' : 'password'}
            placeholder="Masukkan password Anda"
            autoComplete="current-password"
            icon={Lock}
            error={errors.password?.message}
            action={
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
              >
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            }
            {...register('password')}
          />

          <Button type="submit" size="lg" block loading={isSubmitting}>
            {isSubmitting ? 'Memeriksa…' : 'Masuk'}
          </Button>
        </form>

        <div
          style={{
            marginTop: 20,
            paddingTop: 18,
            borderTop: '1px solid var(--border)',
          }}
        >
          <div
            style={{
              fontSize: 13,
              fontWeight: 700,
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
              color: 'var(--text-muted)',
              marginBottom: 10,
              textAlign: 'center',
            }}
          >
            Login Cepat
          </div>
          <div className="stack" style={{ gap: 8 }}>
            {QUICK_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                className="btn btn-secondary btn-sm btn-block"
                style={{ justifyContent: 'space-between', padding: '8px 12px', minHeight: 42 }}
                disabled={isSubmitting || quickBusy !== null}
                onClick={() => handleQuickLogin(acc)}
              >
                <span className="row" style={{ gap: 8, minWidth: 0 }}>
                  {acc.isAdmin ? <ShieldCheck size={15} /> : <UserCheck size={15} />}
                  <span style={{ fontWeight: 700, fontSize: 14 }}>{acc.label}</span>
                </span>
                <span className="muted" style={{ fontSize: 13 }}>
                  {quickBusy === acc.email ? 'Masuk…' : acc.sub}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div style={{ marginTop: 16, textAlign: 'center' }}>
          <button type="button" className="link-btn" onClick={() => setForgotOpen((value) => !value)}>
            Lupa password?
          </button>
        </div>

        {forgotOpen ? (
          <div style={{ marginTop: 12 }}>
            <Alert tone="info" icon={KeyRound}>
              Lupa password hanya dapat direset oleh Staff Dekanat. Hubungi Staff Dekanat Fakultas Teknik untuk
              menerima tautan reset melalui email terdaftar Anda.
            </Alert>
          </div>
        ) : null}

        <div className="auth-footer">
          Jadwal ruangan dapat dilihat tanpa login.
          <br />
          <Link to="/" className="auth-back" style={{ marginTop: 10 }}>
            <ArrowLeft size={15} /> Kembali ke halaman jadwal publik
          </Link>
        </div>
      </div>
    </div>
  );
}
