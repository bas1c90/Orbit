import { useState } from 'react';
import clsx from 'clsx';
import { useLiveQuery } from 'dexie-react-hooks';
import { Sheet } from '@/components/ui/Sheet';
import { Button, List, Toggle } from '@/components/ui/primitives';
import { TextField, SelectField } from '@/components/ui/fields';
import { Icon } from '@/components/ui/Icon';
import { useFeedback } from '@/components/ui/feedback';
import { db } from '@/db/db';
import { addSource, deleteSource, fetchSource, addManualArticle } from '@/lib/news/service';
import { SOURCE_SUGGESTIONS } from '@/lib/news/sources';
import { useSettings } from '@/lib/settings';
import { timeAgo } from '@/lib/date';
import { Link } from 'react-router-dom';

export function SourcesSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const sources = useLiveQuery(() => db.sources.toArray(), [], []);
  const { interests, newsProxy } = useSettings();
  const { toast, confirm } = useFeedback();
  const [url, setUrl] = useState('');
  const [name, setName] = useState('');
  const [type, setType] = useState<'rss' | 'json'>('rss');
  const [topics, setTopics] = useState<string[]>([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [manual, setManual] = useState({ url: '', title: '', summary: '', sourceName: '', publishedAt: '' });
  const [manualErr, setManualErr] = useState('');

  const add = async () => {
    setErr('');
    try { const u = new URL(url.trim()); if (!/^https?:$/.test(u.protocol)) throw 0; } catch { setErr('Bitte eine gültige http(s)-URL eingeben.'); return; }
    if (sources.some((s) => s.url === url.trim())) { setErr('Diese Quelle ist bereits vorhanden.'); return; }
    const src = await addSource({ name: name.trim() || new URL(url).hostname, url: url.trim(), type, topicIds: topics });
    setUrl(''); setName(''); setTopics([]);
    test(src.id);
  };
  const test = async (id: string) => {
    const s = await db.sources.get(id);
    if (!s) return;
    setBusy(id);
    try {
      const r = await fetchSource(s);
      await db.sources.update(id, { lastFetchedAt: new Date().toISOString(), lastError: undefined, lastCount: r.total });
      toast(`${s.name}: ${r.total} Artikel`, { icon: 'CheckCircle2' });
    } catch (e) {
      await db.sources.update(id, { lastFetchedAt: new Date().toISOString(), lastError: (e as Error).message });
      toast(`${s.name}: Abruf fehlgeschlagen`, { icon: 'AlertCircle' });
    } finally { setBusy(null); }
  };
  const saveManual = async () => {
    setManualErr('');
    try { new URL(manual.url); } catch { setManualErr('Gültigen Link angeben.'); return; }
    if (!manual.title.trim() || !manual.sourceName.trim()) { setManualErr('Titel und Quelle sind Pflichtfelder.'); return; }
    await addManualArticle({ ...manual, publishedAt: manual.publishedAt ? new Date(manual.publishedAt).toISOString() : undefined });
    setManual({ url: '', title: '', summary: '', sourceName: '', publishedAt: '' });
    toast('Artikel gespeichert', { icon: 'Bookmark' });
  };

  return (
    <Sheet open={open} onClose={onClose} title="Nachrichtenquellen" size="lg" right={<Button size="sm" variant="plain" onClick={onClose}>Fertig</Button>}>
      <div className="mb-5 rounded-card bg-accent/10 p-3.5 text-[14px] leading-snug">
        <p className="mb-1 flex items-center gap-1.5 font-semibold text-accent"><Icon name="ShieldCheck" size={16} />Transparenz</p>
        Nachrichten stammen ausschließlich aus den hier eingetragenen Quellen. Es werden keine Inhalte erfunden oder simuliert. Beim Abruf werden nur die Feed-URLs
        {newsProxy ? ' über deinen Proxy' : ''} angefragt – keine persönlichen Daten.
        {!newsProxy && <> Viele Feeds blockieren direkte Browser-Abrufe (CORS). Dafür kannst du in den <Link to="/einstellungen/news" className="text-accent underline" onClick={onClose}>Einstellungen</Link> einen eigenen Proxy- oder Server-Endpunkt hinterlegen.</>}
      </div>

      <List header={`Deine Quellen (${sources.length})`}>
        {sources.length === 0 && <p className="px-4 py-3 text-[15px] text-label3">Noch keine Quellen. Wähle unten Vorschläge oder füge einen eigenen Feed hinzu.</p>}
        {sources.map((s) => (
          <div key={s.id} className="px-4 py-2.5">
            <div className="flex items-center gap-3">
              <span className={clsx('h-2.5 w-2.5 shrink-0 rounded-full', s.lastError ? 'bg-ios-red' : s.lastFetchedAt ? 'bg-ios-green' : 'bg-ios-gray')} aria-label={s.lastError ? 'Fehler' : 'OK'} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[16px]">{s.name}</p>
                <p className="truncate text-[12px] text-label3">{s.url}</p>
              </div>
              <button aria-label="Jetzt testen" onClick={() => test(s.id)} className="grid h-9 w-9 place-items-center text-accent" disabled={busy === s.id}>
                <Icon name="RefreshCw" size={18} className={busy === s.id ? 'animate-spin' : ''} />
              </button>
              <Toggle checked={s.enabled} label={`${s.name} aktiv`} onChange={(v) => db.sources.update(s.id, { enabled: v })} />
              <button aria-label="Quelle entfernen" className="grid h-9 w-9 place-items-center text-ios-red"
                onClick={async () => { if (await confirm({ title: 'Quelle entfernen?', message: 'Ungespeicherte Artikel dieser Quelle werden gelöscht.', confirmLabel: 'Entfernen', destructive: true })) deleteSource(s.id); }}>
                <Icon name="Trash2" size={18} />
              </button>
            </div>
            <p className={clsx('mt-1 pl-5 text-[12px]', s.lastError ? 'text-ios-red' : 'text-label3')}>
              {s.lastError ? s.lastError : s.lastFetchedAt ? `${s.lastCount ?? 0} Artikel · ${timeAgo(s.lastFetchedAt)}` : 'Noch nicht abgerufen'}
              {s.topicIds.length > 0 && <span className="text-label3"> · {s.topicIds.map((t) => interests.find((i) => i.id === t)?.label || t).join(', ')}</span>}
            </p>
          </div>
        ))}
      </List>

      <List header="Eigene Quelle hinzufügen" footer={err ? <span className="text-ios-red">{err}</span> : 'RSS/Atom-Feed oder JSON (JSON Feed bzw. eigene API mit items/articles).'}>
        <TextField label="Feed-URL" value={url} onChange={setUrl} placeholder="https://example.com/feed.xml" type="url" inputMode="url" />
        <TextField label="Name" value={name} onChange={setName} placeholder="Name (optional)" />
        <SelectField<'rss' | 'json'> label="Format" value={type} onChange={setType} options={[{ value: 'rss', label: 'RSS / Atom' }, { value: 'json', label: 'JSON / API' }]} />
        <div className="flex flex-wrap gap-1.5 px-4 py-2.5">
          {interests.map((i) => {
            const on = topics.includes(i.id);
            return <button key={i.id} aria-pressed={on} onClick={() => setTopics(on ? topics.filter((x) => x !== i.id) : [...topics, i.id])}
              className={clsx('rounded-full px-2.5 py-1 text-[13px]', on ? 'bg-accent text-white' : 'bg-fill/15')}>{i.label}</button>;
          })}
        </div>
        <div className="px-4 py-2.5"><Button block icon="Plus" onClick={add} disabled={!url.trim()}>Hinzufügen & testen</Button></div>
      </List>

      <List header="Vorschläge" footer="Öffentliche Feeds bekannter Medien. Verfügbarkeit und Format liegen bei den Anbietern.">
        {SOURCE_SUGGESTIONS.map((s) => {
          const exists = sources.some((x) => x.url === s.url);
          return (
            <div key={s.url} className="flex items-center gap-3 px-4 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-[16px]">{s.name} <span className="text-[12px] uppercase text-label3">{s.lang}</span></p>
                <p className="truncate text-[12px] text-label3">{s.topicIds.map((t) => interests.find((i) => i.id === t)?.label || t).join(', ')}</p>
              </div>
              <Button size="sm" variant={exists ? 'gray' : 'tinted'} disabled={exists} onClick={async () => { const src = await addSource({ name: s.name, url: s.url, type: 'rss', topicIds: s.topicIds }); test(src.id); }}>
                {exists ? 'Hinzugefügt' : 'Hinzufügen'}
              </Button>
            </div>
          );
        })}
      </List>

      <List header="Artikel manuell speichern" footer={manualErr ? <span className="text-ios-red">{manualErr}</span> : 'Für Artikel aus Quellen ohne Feed. Wird als „manuell“ gekennzeichnet.'}>
        <TextField label="Link" value={manual.url} onChange={(v) => setManual({ ...manual, url: v })} placeholder="https://…" type="url" />
        <TextField label="Überschrift" value={manual.title} onChange={(v) => setManual({ ...manual, title: v })} placeholder="Überschrift" />
        <TextField label="Quelle" value={manual.sourceName} onChange={(v) => setManual({ ...manual, sourceName: v })} placeholder="Quelle (z. B. Spiegel)" />
        <TextField label="Zusammenfassung" value={manual.summary} onChange={(v) => setManual({ ...manual, summary: v })} placeholder="Kurze Zusammenfassung (optional)" maxLength={1000} />
        <div className="flex items-center justify-between px-4 py-2"><span className="text-[17px]">Veröffentlicht</span><input type="datetime-local" className="rounded-md bg-fill/15 px-2 py-1" value={manual.publishedAt} onChange={(e) => setManual({ ...manual, publishedAt: e.target.value })} aria-label="Veröffentlichungsdatum" /></div>
        <div className="px-4 py-2.5"><Button block variant="tinted" icon="BookmarkPlus" onClick={saveManual}>Speichern</Button></div>
      </List>
    </Sheet>
  );
}
