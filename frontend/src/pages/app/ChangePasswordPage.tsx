import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertCircle, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { Alert, Button, Input, ThemeToggle } from '@/components/ui';
import { useKaca } from '@/lib/gerak';
import { useAuthStore } from '@/stores/auth';
import { api, parseApiError } from '@/lib/api';
import { useToastStore } from '@/stores/toast';
import type { User } from '@/lib/types';

const schema = z
  .object({
    current_password: z.string().min(1, 'Password saat ini wajib diisi'),
    password: z.string().min(8, 'Password baru minimal 8 karakter'),
    password_confirmation: z.string().min(1, 'Konfirmasi password wajib diisi'),
  })
  .refine((values) => values.password === values.password_confirmation, {
    message: 'Konfirmasi password tidak sama',
    path: ['password_confirmation'],
  });

type FormValues = z.infer<typeof schema>;

export default function ChangePasswordPage() {
  const kartuRef = useKaca<HTMLDivElement>();
  const user = useAuthStore((state) => state.user);
  const setSession = useAuthStore((state) => state.setSession);
  const logout = useAuthStore((state) => state.logout);
  const navigate = useNavigate();
  const toast = useToastStore();
  const [serverError, setServerError] = useState<string | null>(null);

  const forced = Boolean(user?.must_change_password);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { current_password: '', password: '', password_confirmation: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      const res = await api.post('/auth/change-password', values);
      const data = res.data.data;
      setSession(data.access_token, data.user as User);
      toast.success('Password berhasil diperbarui.');
      navigate('/app', { replace: true });
    } catch (error) {
      setServerError(parseApiError(error).message);
    }
  });

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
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
            <h1>{forced ? 'Ganti Password Sementara' : 'Ubah Password'}</h1>
            <p>
              {forced
                ? 'Demi keamanan akun, Anda wajib mengganti password sementara sebelum melanjutkan.'
                : 'Perbarui password akun Jadwalin FT Anda.'}
            </p>
          </div>
        </div>

        {forced ? (
          <div style={{ marginBottom: 16 }}>
            <Alert tone="warning" icon={ShieldCheck}>
              Halo <strong>{user?.name}</strong>, gunakan password sementara dari email Anda sebagai password saat ini,
              lalu buat password baru minimal 8 karakter.
            </Alert>
          </div>
        ) : null}

        {serverError ? (
          <div style={{ marginBottom: 16 }}>
            <Alert tone="danger" icon={AlertCircle}>
              {serverError}
            </Alert>
          </div>
        ) : null}

        <form className="auth-form" onSubmit={onSubmit} noValidate>
          <Input
            label="Password saat ini"
            type="password"
            placeholder={forced ? 'Password sementara dari email' : 'Password saat ini'}
            autoComplete="current-password"
            icon={Lock}
            error={errors.current_password?.message}
            {...register('current_password')}
          />
          <Input
            label="Password baru"
            type="password"
            placeholder="Minimal 8 karakter"
            autoComplete="new-password"
            icon={KeyRound}
            error={errors.password?.message}
            {...register('password')}
          />
          <Input
            label="Konfirmasi password baru"
            type="password"
            placeholder="Ulangi password baru"
            autoComplete="new-password"
            icon={KeyRound}
            error={errors.password_confirmation?.message}
            {...register('password_confirmation')}
          />
          <Button type="submit" size="lg" block loading={isSubmitting}>
            Simpan password baru
          </Button>
        </form>

        <div className="auth-footer">
          <button type="button" className="link-btn" onClick={handleLogout}>
            Keluar dari akun
          </button>
        </div>
      </div>
    </div>
  );
}
