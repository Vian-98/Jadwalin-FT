import { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  Bell,
  Building2,
  CalendarDays,
  ClipboardList,
  DoorOpen,
  FileBarChart2,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  BookOpenCheck,
  Settings,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import { api, parseApiError } from '@/lib/api';
import Geser from '@/components/Geser';
import { cn, NotificationListSkeleton, Spinner, ThemeToggle } from '@/components/ui';
import UserAvatar from '@/components/UserAvatar';
import UserSettingsModal from '@/components/UserSettingsModal';
import { useAuthStore, isDekanat } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { formatDateTime, relativeTime } from '@/lib/format';
import type { NotificationsPayload, User } from '@/lib/types';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
  section?: string;
  mobile?: boolean;
}

function navFor(user: User): NavItem[] {
  if (isDekanat(user)) {
    return [
      { to: '/app', label: 'Dashboard', icon: LayoutDashboard, end: true, section: 'Utama', mobile: true },
      { to: '/app/kalender', label: 'Kalender Ruangan', icon: CalendarDays, section: 'Utama', mobile: true },
      { to: '/app/booking', label: 'Semua Booking', icon: ClipboardList, section: 'Utama', mobile: true },
      { to: '/app/master/jurusan', label: 'Jurusan', icon: BookOpenCheck, section: 'Master Data' },
      { to: '/app/master/prodi', label: 'Program Studi', icon: GraduationCap, section: 'Master Data' },
      { to: '/app/master/gedung', label: 'Gedung', icon: Building2, section: 'Master Data' },
      { to: '/app/master/ruangan', label: 'Ruangan', icon: DoorOpen, section: 'Master Data' },
      { to: '/app/periode-war', label: 'Periode WAR', icon: Activity, section: 'Master Data' },
      { to: '/app/users', label: 'Manajemen Pengguna', icon: Users, section: 'Administrasi' },
      { to: '/app/laporan', label: 'Laporan Penggunaan', icon: FileBarChart2, section: 'Administrasi', mobile: true },
      { to: '/app/log-aktivitas', label: 'Log Aktivitas', icon: ClipboardList, section: 'Administrasi' },
    ];
  }

  return [
    { to: '/app', label: 'Dashboard', icon: LayoutDashboard, end: true, section: 'Utama', mobile: true },
    { to: '/app/kalender', label: 'Kalender Ruangan', icon: CalendarDays, section: 'Utama', mobile: true },
    { to: '/app/booking', label: 'Booking Saya', icon: ClipboardList, section: 'Utama', mobile: true },
  ];
}

const PAGE_TITLES: { prefix: string; title: string; exact?: boolean }[] = [
  { prefix: '/app', title: 'Dashboard', exact: true },
  { prefix: '/app/kalender', title: 'Kalender Ruangan' },
  { prefix: '/app/booking', title: 'Daftar Booking' },
  { prefix: '/app/master/jurusan', title: 'Master Jurusan' },
  { prefix: '/app/master/prodi', title: 'Master Program Studi' },
  { prefix: '/app/master/gedung', title: 'Master Gedung' },
  { prefix: '/app/master/ruangan', title: 'Master Ruangan' },
  { prefix: '/app/periode-war', title: 'Periode WAR' },
  { prefix: '/app/users', title: 'Manajemen Pengguna' },
  { prefix: '/app/laporan', title: 'Laporan Penggunaan' },
  { prefix: '/app/log-aktivitas', title: 'Log Aktivitas' },
];

export default function AppShell() {
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'photo' | 'password'>('photo');

  const openProfileSettings = (tab: 'photo' | 'password' = 'photo') => {
    setSettingsTab(tab);
    setSettingsOpen(true);
  };

  const items = useMemo(() => (user ? navFor(user) : []), [user]);
  const mobileItems = items.filter((item) => item.mobile);
  const pageTitle =
    PAGE_TITLES.find((entry) =>
      entry.exact ? location.pathname === entry.prefix : location.pathname.startsWith(entry.prefix),
    )?.title ?? 'Jadwalin FT';

  const handleLogout = async () => {
    await logout();
    queryClient.clear();
    navigate('/login', { replace: true });
  };

  if (!user) return null;

  const grouped = items.reduce<Record<string, NavItem[]>>((acc, item) => {
    const key = item.section ?? 'Utama';
    acc[key] = acc[key] ?? [];
    acc[key].push(item);
    return acc;
  }, {});

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <img src="/logo.svg" alt="Logo Jadwalin FT" />
          <div>
            <div className="brand-name">Jadwalin FT</div>
            <div className="brand-sub">Fakultas Teknik Unila</div>
          </div>
        </div>

        <Geser as="nav" className="sidebar-nav" aria-label="Navigasi utama">
          {Object.entries(grouped).map(([section, sectionItems]) => (
            <div key={section}>
              <div className="nav-section-label">{section}</div>
              {sectionItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => cn('nav-item', isActive && 'active')}
                >
                  <item.icon size={18} />
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </Geser>

        <div className="sidebar-footer">
          <button
            type="button"
            className="user-chip user-chip-btn"
            onClick={() => openProfileSettings('photo')}
            title="Pengaturan Foto Profil & Password"
          >
            <UserAvatar name={user.name} photoUrl={user.profile_photo_url} size="md" />
            <div className="user-chip-info">
              <div className="user-chip-name">{user.name}</div>
              <div className="user-chip-role">
                {user.role_label}
                {user.prodi ? ` • ${user.prodi.jenjang} ${user.prodi.nama}` : ''}
              </div>
            </div>
            <Settings size={15} className="user-chip-gear" />
          </button>
          <ButtonLogout onClick={handleLogout} />
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="topbar-mobile-brand">
            <img src="/logo.svg" alt="Logo Jadwalin FT" />
            <div>
              <div className="brand-name" style={{ fontSize: 16 }}>
                Jadwalin FT
              </div>
            </div>
          </div>
          <div className="topbar-title">{pageTitle}</div>
          <NotificationBell />
          <ThemeToggle />
          <button
            type="button"
            className="topbar-profile-btn"
            onClick={() => openProfileSettings('photo')}
            title="Pengaturan Foto Profil & Password"
            aria-label="Buka pengaturan profil dan password"
          >
            <UserAvatar name={user.name} photoUrl={user.profile_photo_url} size="sm" />
            <div className="topbar-profile-text">
              <div style={{ fontSize: 14, fontWeight: 700 }}>{user.name}</div>
              <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>{user.role_label}</div>
            </div>
          </button>
        </header>

        <main className="content">
          <Outlet />
        </main>
      </div>

      <UserSettingsModal
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        user={user}
        initialTab={settingsTab}
        onLogout={handleLogout}
      />

      <nav className="mobile-nav" aria-label="Navigasi bawah">
        {mobileItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) => cn('mobile-nav-item', isActive && 'active')}
          >
            <item.icon size={20} />
            <span>{item.label === 'Kalender Ruangan' ? 'Kalender' : item.label === 'Laporan Penggunaan' ? 'Laporan' : item.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

function ButtonLogout({ onClick }: { onClick: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-secondary btn-sm btn-block"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await onClick();
        setBusy(false);
      }}
    >
      {busy ? <Spinner size={15} /> : <LogOut size={15} />}
      Keluar
    </button>
  );
}

function NotificationBell() {
  const [open, setOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();
  const toast = useToastStore();

  const { data, isLoading } = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => {
      const res = await api.get('/notifications');
      return res.data.data as NotificationsPayload;
    },
    refetchInterval: 30000,
  });

  useEffect(() => {
    if (!open) return;
    const handler = (event: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const markRead = useMutation({
    mutationFn: async (id: string) => {
      await api.post(`/notifications/${id}/read`);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const readAll = useMutation({
    mutationFn: async () => {
      await api.post('/notifications/read-all');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      toast.success('Semua notifikasi ditandai sudah dibaca.');
    },
    onError: (error) => toast.error('Gagal menandai notifikasi', parseApiError(error).message),
  });

  const unread = data?.unread_count ?? 0;
  const items = data?.items ?? [];

  return (
    <div className="popover-wrap" ref={popoverRef}>
      <button
        type="button"
        className="icon-btn"
        onClick={() => setOpen((value) => !value)}
        aria-label={`Notifikasi${unread > 0 ? `, ${unread} belum dibaca` : ''}`}
        aria-expanded={open}
      >
        <Bell size={18} />
        {unread > 0 ? <span className="dot">{unread > 9 ? '9+' : unread}</span> : null}
      </button>

      {open ? (
        <div className="popover" role="dialog" aria-label="Notifikasi">
          <div className="popover-header">
            <span>Notifikasi</span>
            <div className="row" style={{ gap: 4 }}>
              {unread > 0 ? (
                <button type="button" className="link-btn" onClick={() => readAll.mutate()} disabled={readAll.isPending}>
                  Tandai semua dibaca
                </button>
              ) : null}
              <button type="button" className="toast-close" onClick={() => setOpen(false)} aria-label="Tutup notifikasi">
                <X size={16} />
              </button>
            </div>
          </div>
          <div className="notif-list">
            {isLoading ? (
              <NotificationListSkeleton rows={3} />
            ) : items.length === 0 ? (
              <div className="empty-state" style={{ padding: '28px 16px' }}>
                <div className="empty-desc">Belum ada notifikasi.</div>
              </div>
            ) : (
              items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={cn('notif-item', !item.read_at && 'unread')}
                  onClick={() => {
                    if (!item.read_at) markRead.mutate(item.id);
                  }}
                >
                  {!item.read_at ? <span className="notif-dot" /> : <span style={{ width: 8, flex: 'none' }} />}
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>{item.title || 'Notifikasi'}</div>
                    <div style={{ fontSize: 14, color: 'var(--text-secondary)', marginTop: 2 }}>{item.message}</div>
                    <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 5 }} title={formatDateTime(item.created_at)}>
                      {relativeTime(item.created_at)}
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
