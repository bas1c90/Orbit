import { useSyncExternalStore } from 'react';

/**
 * App-Updates: Eine neue Version wird im Hintergrund geladen, aber erst übernommen,
 * wenn du auf „Aktualisieren“ tippst (keine Unterbrechung beim Tippen).
 */
interface UpdateState { available: boolean; checking: boolean; supported: boolean }
let state: UpdateState = { available: false, checking: false, supported: false };
const listeners = new Set<() => void>();
const set = (p: Partial<UpdateState>) => { state = { ...state, ...p }; listeners.forEach((l) => l()); };
export function useAppUpdate() { return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => state); }

let reg: ServiceWorkerRegistration | undefined;
let updateSW: ((reload?: boolean) => Promise<void>) | undefined;

export async function initPwa() {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;
  const { registerSW } = await import('virtual:pwa-register');
  updateSW = registerSW({
    immediate: true,
    onNeedRefresh: () => set({ available: true }),
    onRegisteredSW: (_url, r) => {
      reg = r;
      set({ supported: !!r });
      if (r?.waiting) set({ available: true });
      // Regelmäßig und beim Zurückkehren in die App nach einer neuen Version schauen
      setInterval(() => { void r?.update().catch(() => undefined); }, 30 * 60 * 1000);
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void r?.update().catch(() => undefined); });
    },
  });
}

/** Sofort nach einer neuen Version suchen. Liefert true, wenn eine bereitsteht. */
export async function checkForUpdate(): Promise<boolean> {
  if (!reg) return false;
  set({ checking: true });
  try {
    await reg.update();
    const sw = reg.installing;
    if (sw) {
      await new Promise<void>((resolve) => {
        const t = setTimeout(resolve, 15000);
        sw.addEventListener('statechange', () => { if (sw.state === 'installed' || sw.state === 'redundant') { clearTimeout(t); resolve(); } });
      });
    }
    const found = !!reg.waiting;
    if (found) set({ available: true });
    return found;
  } catch {
    return false;
  } finally {
    set({ checking: false });
  }
}

/** Neue Version übernehmen und neu laden. */
export async function applyUpdate() {
  if (updateSW && reg?.waiting) await updateSW(true);
  else location.reload();
}
