import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import { ensureHomeAtRoot } from './lib/history';
import { initSync } from './lib/sync/engine';
import { initPwa } from './lib/pwa';

ensureHomeAtRoot();
void initSync();

// Service Worker für Offline-Betrieb, Installation und Updates (PWA)
void initPwa().catch(() => undefined);

// iOS Safari aktiviert :active (Tipp-Feedback) nur mit einem Touch-Listener
document.addEventListener('touchstart', () => undefined, { passive: true });

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
