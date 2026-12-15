import clsx from 'clsx';
import { Icon } from '@/components/ui/Icon';
import { applyUpdate, useAppUpdate } from '@/lib/pwa';
import { useFeedback } from '@/components/ui/feedback';
import { syncNow, useSyncStatus } from '@/lib/sync/engine';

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

/** Mitteilung „Neue Version verfügbar“ mit Knopf zum Aktualisieren. */
export function UpdateNotice({ compact }: { compact?: boolean }) {
  const { available } = useAppUpdate();
  if (!available) return null;
  return (
    <div className={clsx('flex items-center gap-3', compact ? 'px-4 py-2.5' : 'card p-3.5 animate-slide-up')}>
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-ios-green text-white"><Icon name="Sparkles" size={18} /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold leading-tight">Update verfügbar</span>
        <span className="block text-[14px] leading-snug text-label2">Neue Version von Orbit</span>
      </span>
      <button className="tap shrink-0 rounded-full bg-accent px-4 py-2 text-[15px] font-semibold text-white" onClick={() => void applyUpdate()}>Aktualisieren</button>
    </div>
  );
}
