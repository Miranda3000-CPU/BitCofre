import { Analytics } from '@vercel/analytics/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { BitCofreThemeProvider } from './contexts/ThemeContext.tsx';
import { registerServiceWorker } from './pwa.ts';
import './index.css';

registerServiceWorker();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BitCofreThemeProvider>
      <App />
    </BitCofreThemeProvider>
    <Analytics />
  </StrictMode>
);
