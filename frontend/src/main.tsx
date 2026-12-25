import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from '@/App';
import { pasangAnimasiTutup } from '@/lib/gerak';
import { useAuthStore } from '@/stores/auth';
import '@/styles/tokens.css';
import '@/styles/global.css';
import '@/styles/public.css';
import '@/styles/glass.css';
import '@/styles/gerak.css';

// Bootstrap sesi (refresh token HttpOnly cookie) sekali sebelum render.
void useAuthStore.getState().bootstrap();

pasangAnimasiTutup();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
