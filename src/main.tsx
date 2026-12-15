import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import { ensureHomeAtRoot } from './lib/history';
import { initSync } from './lib/sync/engine';

ensureHomeAtRoot();
void initSync();

// Service Worker für Offline-Betrieb & Installation (PWA)
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  import('virtual:pwa-register').then(({ registerSW }) => registerSW({ immediate: true })).catch(() => undefined);
}

// iOS Safari aktiviert :active (Tipp-Feedback) nur mit einem Touch-Listener
document.addEventListener('touchstart', () => undefined, { passive: true });

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
