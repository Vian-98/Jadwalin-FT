import { create } from 'zustand';
import { api, parseApiError, refreshSession, setAccessToken, setAuthExpiredHandler, type ParsedApiError } from '@/lib/api';
import type { User } from '@/lib/types';

interface AuthState {
  user: User | null;
  status: 'loading' | 'authenticated' | 'guest';
  bootstrap: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  updateUser: (user: User) => void;
  setSession: (token: string, user: User) => void;
  clear: () => void;
}

export const SESSION_HINT_KEY = 'jadwalin-session';

/** Penanda non-sensitif (bukan token) agar percobaan refresh awal tidak dilakukan jika belum pernah login. */
function setSessionHint(active: boolean): void {
  try {
    if (active) localStorage.setItem(SESSION_HINT_KEY, '1');
    else localStorage.removeItem(SESSION_HINT_KEY);
  } catch {
    // localStorage tidak tersedia (mode privat ketat) — abaikan.
  }
}

function hasSessionHint(): boolean {
  try {
    return localStorage.getItem(SESSION_HINT_KEY) === '1';
  } catch {
    return false;
  }
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  status: 'loading',

  bootstrap: async () => {
    if (!hasSessionHint()) {
      setAccessToken(null);
      set({ user: null, status: 'guest' });
      return;
    }
    const session = await refreshSession();
    if (session?.access_token && session.user) {
      setAccessToken(session.access_token);
      setSessionHint(true);
      set({ user: session.user as User, status: 'authenticated' });
    } else {
      setAccessToken(null);
      setSessionHint(false);
      set({ user: null, status: 'guest' });
    }
  },

  login: async (email, password) => {
    try {
      const res = await api.post('/auth/login', { email, password });
      const data = res.data?.data;
      setAccessToken(data.access_token);
      setSessionHint(true);
      set({ user: data.user as User, status: 'authenticated' });
    } catch (error) {
      const parsed = parseApiError(error);
      throw Object.assign(new Error(parsed.message), parsed) as Error & ParsedApiError;
    }
  },

  logout: async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // abaikan kegagalan jaringan saat logout
    }
    setAccessToken(null);
    setSessionHint(false);
    set({ user: null, status: 'guest' });
  },

  updateUser: (user) => set({ user }),

  setSession: (token, user) => {
    setAccessToken(token);
    setSessionHint(true);
    set({ user, status: 'authenticated' });
  },

  clear: () => {
    setAccessToken(null);
    setSessionHint(false);
    set({ user: null, status: 'guest' });
  },
}));

// Saat refresh gagal di tengah sesi, arahkan ke halaman login.
setAuthExpiredHandler(() => {
  const state = useAuthStore.getState();
  if (state.status === 'authenticated') {
    state.clear();
  }
});

export function isDekanat(user: User | null | undefined): boolean {
  return user?.role === 'staff_dekanat';
}
