import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuthStore } from '@/stores/auth';
import type { Role } from '@/lib/types';
import { Spinner } from '@/components/ui';

export default function ProtectedRoute({ roles }: { roles?: Role[] }) {
  const status = useAuthStore((state) => state.status);
  const user = useAuthStore((state) => state.user);
  const location = useLocation();

  if (status === 'loading') {
    return (
      <div style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', background: 'var(--bg)' }}>
        <div className="stack" style={{ alignItems: 'center', gap: 12 }}>
          <img src="/logo.svg" alt="Logo Jadwalin FT" style={{ width: 52, height: 52, borderRadius: 15 }} />
          <Spinner size={22} />
          <span className="muted" style={{ fontSize: 13 }}>
            Memuat sesi…
          </span>
        </div>
      </div>
    );
  }

  if (status !== 'authenticated' || !user) {
    return <Navigate to="/login" state={{ from: location.pathname + location.search }} replace />;
  }

  if (user.must_change_password && location.pathname !== '/app/ubah-password') {
    return <Navigate to="/app/ubah-password" replace />;
  }

  if (!user.must_change_password && location.pathname === '/app/ubah-password') {
    // tetap izinkan akses ubah password manual
  }

  if (roles && !roles.includes(user.role)) {
    return <Navigate to="/app" replace />;
  }

  return <Outlet />;
}
