import clsx from 'clsx';
import { useFeedback } from '@/components/ui/feedback';
import { Icon } from '@/components/ui/Icon';
import { syncNow, useSyncStatus } from '@/lib/sync/engine';
import { applyUpdate, useAppUpdate } from '@/lib/pwa';

/** Manuell abgleichen – mit kurzer Rückmeldung, was passiert ist. */
export function useManualSync() {
  const { toast } = useFeedback();
  const st = useSyncStatus();
  const run = async () => {
    if (st.state === 'syncing') return;
    if (!navigator.onLine) { toast('Offline – Abgleich, sobald wieder Internet da ist', { icon: 'CloudOff' }); return; }
    const n = await syncNow();
    const now = useSyncStatus.peek();
    if (now.state === 'error') toast(`Abgleich fehlgeschlagen: ${now.error || 'unbekannt'}`, { icon: 'AlertTriangle' });
    else toast(n ? `Abgeglichen – ${n} ${n === 1 ? 'Änderung' : 'Änderungen'} vom anderen Gerät` : 'Alles aktuell', { icon: 'CheckCircle2' });
  };
  return { enabled: st.enabled, syncing: st.state === 'syncing', error: st.state === 'error', run };
}

/** Hinweis „Neue Version“ – schwebt über der Tab-Leiste bzw. unten rechts auf dem Desktop. */
export function UpdateBanner() {
  const { available } = useAppUpdate();
  if (!available) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(50px+env(safe-area-inset-bottom)+10px)] z-40 flex justify-center px-4 md:inset-x-auto md:bottom-5 md:right-5" role="status">
      <div className={clsx('glass pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-2xl py-2 pl-4 pr-2 shadow-lg animate-slide-up')} style={{ boxShadow: '0 8px 30px rgba(0,0,0,.25), inset 0 0 0 0.5px var(--c-sep)' }}>
        <Icon name="Sparkles" size={20} className="shrink-0 text-accent" />
        <span className="flex-1 text-[15px] font-medium leading-tight">Neue Version verfügbar</span>
        <button className="tap rounded-full bg-accent px-4 py-2 text-[15px] font-semibold text-white" onClick={() => void applyUpdate()}>Aktualisieren</button>
      </div>
    </div>
  );
}
