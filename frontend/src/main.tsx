import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from '@/App';
import { useAuthStore } from '@/stores/auth';
import '@/styles/tokens.css';
import '@/styles/global.css';
import '@/styles/public.css';
import '@/styles/glass.css';

// Bootstrap sesi (refresh token HttpOnly cookie) sekali sebelum render.
void useAuthStore.getState().bootstrap();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
