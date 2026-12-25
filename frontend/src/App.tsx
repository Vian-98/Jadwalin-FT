import { useEffect, useRef, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastHost } from '@/components/ui';
import ProtectedRoute from '@/components/layout/ProtectedRoute';
import AppShell from '@/components/layout/AppShell';
import { transisi } from '@/lib/gerak';
import { useAuthStore, isDekanat } from '@/stores/auth';

import PublicLandingPage from '@/pages/public/PublicLandingPage';
import LoginPage from '@/pages/public/LoginPage';
import ResetPasswordPage from '@/pages/public/ResetPasswordPage';
import ChangePasswordPage from '@/pages/app/ChangePasswordPage';
import ProdiDashboardPage from '@/pages/app/ProdiDashboardPage';
import DekanatDashboardPage from '@/pages/app/DekanatDashboardPage';
import KalenderPage from '@/pages/app/KalenderPage';
import BookingListPage from '@/pages/app/BookingListPage';
import MasterJurusanPage from '@/pages/admin/MasterJurusanPage';
import MasterProdiPage from '@/pages/admin/MasterProdiPage';
import MasterGedungPage from '@/pages/admin/MasterGedungPage';
import MasterRuanganPage from '@/pages/admin/MasterRuanganPage';
import PeriodeWarPage from '@/pages/admin/PeriodeWarPage';
import UsersPage from '@/pages/admin/UsersPage';
import LaporanPage from '@/pages/admin/LaporanPage';
import ActivityLogPage from '@/pages/admin/ActivityLogPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      staleTime: 15_000,
      retry: (failureCount, error) => {
        const status = (error as { response?: { status?: number } } | null)?.response?.status;
        if (status && status < 500) return false;
        return failureCount < 1;
      },
    },
    mutations: {
      retry: false,
    },
  },
});

function DashboardIndex() {
  const user = useAuthStore((state) => state.user);
  return isDekanat(user) ? <DekanatDashboardPage /> : <ProdiDashboardPage />;
}

function FallbackRedirect() {
  const status = useAuthStore((state) => state.status);
  return <Navigate to={status === 'authenticated' ? '/app' : '/'} replace />;
}

/** Rute yang tampil menyusul alamat, supaya pergantian halaman bisa dianimasikan. */
function Halaman() {
  const lokasi = useLocation();
  const terbaru = useRef(lokasi);
  terbaru.current = lokasi;
  const [tampil, setTampil] = useState(lokasi);
  useEffect(() => {
    if (lokasi === tampil) return;
    if (lokasi.pathname === tampil.pathname) {
      setTampil(lokasi);
      return;
    }
    transisi(() => {
      setTampil(terbaru.current);
      window.scrollTo({ top: 0, behavior: 'instant' });
    });
    // Hanya alamat baru yang memicu pergantian
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lokasi]);

  return (
    <Routes location={tampil}>
      <Route path="/" element={<PublicLandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />

      <Route element={<ProtectedRoute />}>
        <Route path="/app/ubah-password" element={<ChangePasswordPage />} />

        <Route element={<AppShell />}>
          <Route path="/app" element={<DashboardIndex />} />
          <Route path="/app/kalender" element={<KalenderPage />} />
          <Route path="/app/booking" element={<BookingListPage />} />

          <Route element={<ProtectedRoute roles={['staff_dekanat']} />}>
            <Route path="/app/master/jurusan" element={<MasterJurusanPage />} />
            <Route path="/app/master/prodi" element={<MasterProdiPage />} />
            <Route path="/app/master/gedung" element={<MasterGedungPage />} />
            <Route path="/app/master/ruangan" element={<MasterRuanganPage />} />
            <Route path="/app/periode-war" element={<PeriodeWarPage />} />
            <Route path="/app/users" element={<UsersPage />} />
            <Route path="/app/laporan" element={<LaporanPage />} />
            <Route path="/app/log-aktivitas" element={<ActivityLogPage />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<FallbackRedirect />} />
    </Routes>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Halaman />
        <ToastHost />
      </BrowserRouter>
    </QueryClientProvider>
  );
}
