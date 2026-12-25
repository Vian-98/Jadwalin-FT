import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertCircle, ArrowLeft, CheckCircle2, Eye, EyeOff, Lock } from 'lucide-react';
import { Alert, Button, Input, ThemeToggle } from '@/components/ui';
import { useKaca } from '@/lib/gerak';
import { api, parseApiError } from '@/lib/api';

const schema = z
  .object({
    password: z.string().min(8, 'Password minimal 8 karakter'),
    password_confirmation: z.string().min(1, 'Konfirmasi password wajib diisi'),
  })
  .refine((values) => values.password === values.password_confirmation, {
    message: 'Konfirmasi password tidak sama',
    path: ['password_confirmation'],
  });

type FormValues = z.infer<typeof schema>;

export default function ResetPasswordPage() {
  const kartuRef = useKaca<HTMLDivElement>();
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const email = params.get('email') ?? '';
  const [serverError, setServerError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { password: '', password_confirmation: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      await api.post('/auth/reset-password', {
        email,
        token,
        password: values.password,
        password_confirmation: values.password_confirmation,
      });
      setSuccess(true);
    } catch (error) {
      setServerError(parseApiError(error).message);
    }
  });

  const invalidLink = !token || !email;

  return (
    <div className="auth-page">
      <div className="auth-theme-toggle">
        <ThemeToggle />
      </div>

      <div ref={kartuRef} className="auth-card kaca-kilau">
        <div className="auth-brand">
          <img src="/logo.svg" alt="Logo Jadwalin FT" />
          <div>
            <h1>Atur Ulang Password</h1>
            <p>{email ? `Untuk akun ${email}` : 'Jadwalin FT — Fakultas Teknik Unila'}</p>
          </div>
        </div>

        {success ? (
          <div className="stack">
            <Alert tone="success" icon={CheckCircle2}>
              Password berhasil diperbarui. Silakan masuk menggunakan password baru Anda.
            </Alert>
            <Link to="/login" className="btn btn-primary btn-lg btn-block">
              Masuk sekarang
            </Link>
          </div>
        ) : invalidLink ? (
          <div className="stack">
            <Alert tone="danger" icon={AlertCircle}>
              Tautan reset password tidak lengkap atau tidak valid. Minta tautan baru kepada Staff Dekanat.
            </Alert>
            <Link to="/login" className="btn btn-secondary btn-block">
              <ArrowLeft size={16} /> Kembali ke halaman masuk
            </Link>
          </div>
        ) : (
          <>
            {serverError ? (
              <div style={{ marginBottom: 16 }}>
                <Alert tone="danger" icon={AlertCircle}>
                  {serverError}
                </Alert>
              </div>
            ) : null}
            <form className="auth-form" onSubmit={onSubmit} noValidate>
              <Input
                label="Password baru"
                type={showPassword ? 'text' : 'password'}
                placeholder="Minimal 8 karakter"
                autoComplete="new-password"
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
              <Input
                label="Konfirmasi password baru"
                type={showPassword ? 'text' : 'password'}
                placeholder="Ulangi password baru"
                autoComplete="new-password"
                icon={Lock}
                error={errors.password_confirmation?.message}
                {...register('password_confirmation')}
              />
              <Button type="submit" size="lg" block loading={isSubmitting}>
                Simpan password baru
              </Button>
            </form>
            <div className="auth-footer">
              <Link to="/login" className="auth-back">
                <ArrowLeft size={15} /> Kembali ke halaman masuk
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
