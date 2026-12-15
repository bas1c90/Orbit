import { useState } from 'react';
import { Button, List, Segmented } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/Icon';
import { useFeedback } from '@/components/ui/feedback';
import { setSettings, useSettings } from '@/lib/settings';
import { connectSync, DEFAULT_SYNC_URL, disconnectSync, useSyncStatus } from '@/lib/sync/engine';
import { useManualSync } from '@/features/shared/AppActions';
import { timeAgo } from '@/lib/date';

/** Einstellungen → Geräte-Sync: Handy & Laptop über den eigenen, verschlüsselten Cloudflare-Speicher verbinden. */
export function SyncSettings() {
  const st = useSyncStatus();
  const manual = useManualSync();
  const s = useSettings();
  const { toast, confirm } = useFeedback();
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [url, setUrl] = useState(s.syncUrl);

  const connect = async () => {
    setErr('');
    if (pw.length < 10) { setErr('Bitte mindestens 10 Zeichen – am besten ein Satz, den du dir merken kannst.'); return; }
    setBusy(true);
    try {
      const r = await connectSync(pw);
      if (r.ok) {
        setPw('');
        toast(r.found ? `Verbunden – ${r.found} Einträge von deinen anderen Geräten übernommen` : 'Sync eingerichtet. Auf dem anderen Gerät genau dieses Passwort eingeben.', { icon: 'CheckCircle2' });
      }
      else setErr(r.error || 'Verbindung fehlgeschlagen');
    } finally { setBusy(false); }
  };

  return (
    <>
      <div className="mb-6 flex flex-col items-center px-4 pt-2 text-center">
        <span className="mb-3 grid h-16 w-16 place-items-center rounded-[18px] bg-gradient-to-br from-ios-teal to-ios-blue text-white"><Icon name="RefreshCw" size={30} /></span>
        <p className="text-[15px] leading-snug text-label2">Handy und Laptop zeigen dieselben Aufgaben, Termine, Ziele, Checklisten, Notizen, Quellen und Einstellungen. Alles wird auf dem Gerät <b className="text-label">mit deinem Sync-Passwort verschlüsselt</b>, bevor es in deinen Cloudflare-Speicher geht.</p>
      </div>

      {st.enabled ? (
        <>
          <List header="Status">
            <div className="flex items-center gap-3 px-4 py-3">
              <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${st.state === 'error' ? 'bg-ios-red' : st.state === 'syncing' ? 'animate-pulse bg-ios-orange' : 'bg-ios-green'}`} />
              <div className="min-w-0 flex-1">
                <p className="text-[16px]">{st.state === 'syncing' ? 'Wird abgeglichen …' : st.state === 'error' ? 'Abgleich fehlgeschlagen' : 'Verbunden'}</p>
                <p className={`text-[13px] ${st.state === 'error' ? 'text-ios-red' : 'text-label3'}`}>
                  {st.state === 'error' ? st.error : st.lastSync ? `Zuletzt abgeglichen ${timeAgo(new Date(st.lastSync).toISOString())}` : 'Noch nicht abgeglichen'}
                  {st.pending > 0 && st.state !== 'syncing' ? ` · ${st.pending} Änderung${st.pending === 1 ? '' : 'en'} ausstehend` : ''}
                </p>
              </div>
            </div>
            <div className="px-4 py-2.5"><Button block variant="tinted" icon="RefreshCw" disabled={st.state === 'syncing'} onClick={() => void manual.run()}>Jetzt abgleichen</Button></div>
          </List>
          <List footer="Trennen beendet nur den Abgleich auf diesem Gerät. Deine Daten hier und in der Cloud bleiben erhalten.">
            <div className="px-4 py-2.5">
              <Button block variant="gray" className="text-ios-red" onClick={async () => {
                if (await confirm({ title: 'Dieses Gerät trennen?', message: 'Änderungen werden dann nicht mehr abgeglichen.', confirmLabel: 'Trennen', destructive: true })) { await disconnectSync(); toast('Getrennt'); }
              }}>Dieses Gerät trennen</Button>
            </div>
          </List>
        </>
      ) : (
        <List header="Gerät verbinden" footer={err ? <span className="text-ios-red">{err}</span> : <>Auf <b>jedem</b> Gerät dasselbe Passwort eingeben. Es wird nirgends gespeichert oder übertragen. <b>Vergisst du es, sind die Daten in der Cloud nicht mehr lesbar</b> – die Daten auf deinen Geräten bleiben aber erhalten.</>}>
          <div className="flex items-center gap-2 px-4 py-2.5">
            <input type={show ? 'text' : 'password'} value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Sync-Passwort" aria-label="Sync-Passwort" autoComplete="new-password"
              onKeyDown={(e) => e.key === 'Enter' && connect()} className="input h-7 flex-1 text-[17px]" />
            <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? 'Passwort verbergen' : 'Passwort anzeigen'} className="grid h-8 w-8 place-items-center text-label3"><Icon name={show ? 'EyeOff' : 'Eye'} size={18} /></button>
          </div>
          <div className="px-4 py-2.5"><Button block icon="Link" disabled={busy || !pw} onClick={connect}>{busy ? 'Verbinde …' : 'Verbinden'}</Button></div>
        </List>
      )}

      <List header="Sync-Server" footer={s.syncUrlMode === 'default' ? `Dein Orbit-Sync-Worker (${DEFAULT_SYNC_URL.replace('https://', '')}) mit Cloudflare-D1-Datenbank.` : 'Eigener Server mit derselben Schnittstelle (siehe worker/sync.js).'}>
        <div className="px-4 py-2.5">
          <Segmented value={s.syncUrlMode} onChange={(v) => setSettings({ syncUrlMode: v })} options={[{ value: 'default', label: 'Standard' }, { value: 'custom', label: 'Eigener' }]} />
        </div>
        {s.syncUrlMode === 'custom' && (
          <div className="flex items-center gap-2 px-4 py-2.5">
            <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…workers.dev" aria-label="Sync-Server-Adresse" type="url" inputMode="url" className="input h-7 flex-1 text-[17px]" />
            <Button size="sm" variant="tinted" onClick={() => { setSettings({ syncUrl: url.trim() }); toast('Gespeichert'); }}>Sichern</Button>
          </div>
        )}
      </List>

      <List header="Was wird abgeglichen?">
        {[['CheckCircle2', 'Aufgaben, Termine, Ziele, Checklisten, Notizen'], ['Rss', 'Nachrichtenquellen und Interessen'], ['Palette', 'Design, Startseite und weitere Einstellungen'], ['Newspaper', 'Nicht: geladene Artikel – jedes Gerät lädt sie selbst']].map(([i, t]) => (
          <div key={t} className="flex items-center gap-3 px-4 py-2.5 text-[15px]"><Icon name={i} size={18} className="shrink-0 text-accent" />{t}</div>
        ))}
      </List>
    </>
  );
}
