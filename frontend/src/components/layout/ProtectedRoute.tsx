import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuthStore } from '@/stores/auth';
import type { Role } from '@/lib/types';
import { AppShellSkeleton } from '@/components/ui';

export default function ProtectedRoute({ roles }: { roles?: Role[] }) {
  const status = useAuthStore((state) => state.status);
  const user = useAuthStore((state) => state.user);
  const location = useLocation();

  if (status === 'loading') {
    return <AppShellSkeleton />;
  }

  if (status !== 'authenticated' || !user) {
    return <Navigate to="/login" state={{ from: location.pathname + location.search }} replace />;
  }

  if (user.must_change_password && location.pathname !== '/app/ubah-password') {
    return <Navigate to="/app/ubah-password" replace />;
  }

  if (roles && !roles.includes(user.role)) {
    return <Navigate to="/app" replace />;
  }

  return <Outlet />;
}
