import { useCallback, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

/**
 * Navigation wie in einer nativen App:
 * - Ganz unten im Verlauf liegt immer die Startseite → „Zurück“ endet dort (Android: danach schließt die App).
 * - Tab-Wechsel stapeln sich nicht: Von einem Tab zurück geht es direkt zur Startseite.
 */
const idx = () => (window.history.state && typeof window.history.state.idx === 'number' ? window.history.state.idx : 0);

/** Beim Start: Wird die App direkt auf einer Unterseite geöffnet, die Startseite darunter legen. */
export function ensureHomeAtRoot() {
  const h = window.location.hash.replace(/^#/, '');
  if (h && h !== '/' && idx() === 0) {
    const state = window.history.state || {};
    window.history.replaceState({ usr: null, key: 'home', idx: 0 }, '', '#/');
    window.history.pushState({ ...state, usr: state.usr ?? null, key: state.key ?? 'start', idx: 1 }, '', `#${h}`);
  }
}

/** Merkt sich, welche Seite an welcher Verlaufsposition liegt (für „Zurück“ zur übergeordneten Seite). */
const KEY = 'pcc.nav';
function readMap(): Record<number, string> { try { return JSON.parse(sessionStorage.getItem(KEY) || '{}'); } catch { return {}; } }
export function useTrackHistory() {
  const loc = useLocation();
  useEffect(() => {
    const m = readMap();
    m[idx()] = loc.pathname;
    try { sessionStorage.setItem(KEY, JSON.stringify(m)); } catch { /* ignore */ }
  }, [loc.pathname, loc.key]);
}

export function useAppNav() {
  const nav = useNavigate();
  const loc = useLocation();
  const goHome = useCallback(() => { const i = idx(); if (i > 0) nav(-i); else nav('/', { replace: true }); }, [nav]);
  const goTab = useCallback((to: string) => {
    if (to === '/') return goHome();
    nav(to, { replace: loc.pathname !== '/' });
  }, [nav, loc.pathname, goHome]);
  /**
   * Zurück: zur übergeordneten Seite `parent` (falls angegeben), sonst einen Schritt im Verlauf.
   * Liegt die übergeordnete Seite direkt darunter, wird einfach zurückgegangen – sonst ersetzt, damit sich nichts stapelt.
   */
  const back = useCallback((parent?: string) => {
    const i = idx();
    if (i === 0) return nav(parent ?? '/', { replace: true });
    if (!parent) return nav(-1);
    const prev = readMap()[i - 1];
    if (prev === parent) nav(-1);
    else nav(parent, { replace: true });
  }, [nav]);
  return { goHome, goTab, back };
}
