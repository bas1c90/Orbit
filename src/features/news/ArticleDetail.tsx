import { useEffect, useState } from 'react';
import { readArticle, ReaderError, type ReadResult } from '@/lib/news/reader';
import { keySentences } from '@/lib/news/summarize';
import { FEED_ERROR_TEXT } from '@/lib/news/service';
import { useLiveQuery } from 'dexie-react-hooks';
import { Sheet } from '@/components/ui/Sheet';
import { Badge, Button } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/Icon';
import { db } from '@/db/db';
import { formatDateTime, formatDate, timeAgo } from '@/lib/date';
import { useSettings } from '@/lib/settings';
import { useFeedback } from '@/components/ui/feedback';

function Reader({ id, url, title, source }: { id: string; url: string; title: string; source: string }) {
  const [state, setState] = useState<{ s: 'loading' } | { s: 'done'; r: ReadResult } | { s: 'error'; msg: string }>({ s: 'loading' });
  useEffect(() => {
    let alive = true;
    setState({ s: 'loading' });
    readArticle(id, url).then((r) => alive && setState({ s: 'done', r })).catch((e: ReaderError) => {
      if (!alive) return;
      const msg = e.kind === 'empty' ? 'Die Seite enthält keinen lesbaren Text (z. B. Bezahlschranke, Video oder Liveticker).'
        : e.kind === 'sandbox' ? 'In dieser Vorschau ist das Laden von Webseiten blockiert.'
        : e.kind === 'cors' ? 'Die Seite erlaubt keinen direkten Abruf. Mit aktiviertem News-Proxy (Einstellungen → News) funktioniert der Lesemodus.'
        : FEED_ERROR_TEXT[e.kind as keyof typeof FEED_ERROR_TEXT] || 'Die Seite konnte nicht geladen werden.';
      setState({ s: 'error', msg });
    });
    return () => { alive = false; };
  }, [id, url]);

  if (state.s === 'loading') return <p className="flex items-center gap-2 py-6 text-[15px] text-label3" role="status"><Icon name="LoaderCircle" size={18} className="animate-spin" />Artikel wird geladen …</p>;
  if (state.s === 'error') return (
    <div className="mb-5 rounded-card bg-fill/10 p-4 text-[15px]">
      <p className="mb-3 text-label2">{state.msg}</p>
      <Button variant="tinted" icon="ExternalLink" onClick={() => window.open(url, '_blank', 'noopener,noreferrer')}>Beim Anbieter lesen</Button>
    </div>
  );
  const paras = state.r.paragraphs;
  const key = keySentences(paras.filter((p) => p.type === 'p').map((p) => p.text), 3, title);
  return (
    <div className="mb-6">
      {key.length > 0 && (
        <section className="mb-5 rounded-card bg-accent/10 p-4">
          <h2 className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold uppercase tracking-wide text-accent"><Icon name="ListChecks" size={15} />Das Wichtigste in Kürze</h2>
          <ul className="space-y-2 text-[16px] leading-snug">
            {key.map((k) => <li key={k} className="flex gap-2"><span className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />{k}</li>)}
          </ul>
          <p className="mt-2.5 text-[12px] text-label3">Automatisch ausgewählte Sätze aus dem Originaltext – nicht umformuliert.</p>
        </section>
      )}
      <div className="space-y-3.5 text-[17px] leading-relaxed">
        {paras.map((p, i) => p.type === 'h' ? <h3 key={i} className="pt-2 text-[19px] font-semibold leading-snug">{p.text}</h3>
          : p.type === 'quote' ? <blockquote key={i} className="border-l-4 border-accent/50 pl-3 italic text-label2">{p.text}</blockquote>
          : p.type === 'li' ? <p key={i} className="flex gap-2 pl-1"><span className="mt-[11px] h-1.5 w-1.5 shrink-0 rounded-full bg-label3" />{p.text}</p>
          : <p key={i}>{p.text}</p>)}
      </div>
      <p className="mt-5 border-t border-sep/30 pt-3 text-[13px] text-label3">
        Text: {source}{state.r.byline ? ` · ${state.r.byline}` : ''}. Darstellung im Lesemodus, Bilder und Grafiken nur beim Anbieter.{' '}
        <button className="text-accent" onClick={() => window.open(url, '_blank', 'noopener,noreferrer')}>Original öffnen</button>
      </p>
    </div>
  );
}

export function ArticleDetail({ id, onClose, onOpen, autoRead = false }: { id: string; onClose: () => void; onOpen: (id: string) => void; autoRead?: boolean }) {
  const [reading, setReading] = useState(autoRead);
  useEffect(() => setReading(autoRead), [id, autoRead]);
  const { interests } = useSettings();
  const { toast } = useFeedback();
  const data = useLiveQuery(async () => {
    const a = await db.articles.get(id);
    if (!a) return { a: null, related: [] };
    const related = a.clusterId ? (await db.articles.where('clusterId').equals(a.clusterId).toArray()).filter((x) => x.id !== a.id) : [];
    // weitere Artikel zum selben Thema (gleiches Interessengebiet, letzte 7 Tage)
    const since = new Date(Date.now() - 7 * 86400000).toISOString();
    const topic = a.topics[0];
    const more = topic ? (await db.articles.where('fetchedAt').aboveOrEqual(since).filter((x) => x.topics.includes(topic) && x.id !== a.id && x.clusterId !== a.clusterId).toArray())
      .sort((x, y) => y.relevance - x.relevance).slice(0, 5) : [];
    return { a, related, more };
  }, [id]);
  useEffect(() => { db.articles.update(id, { read: true }); }, [id]);
  if (!data) return null;
  const { a, related, more = [] } = data;
  const label = (tid: string) => interests.find((i) => i.id === tid)?.label || tid;

  return (
    <Sheet open onClose={onClose} title="Artikel" size="lg" right={<Button size="sm" variant="plain" onClick={onClose}>Fertig</Button>}>
      {!a ? <p className="py-10 text-center text-label3">Artikel nicht gefunden.</p> : (
        <article className="pb-4">
          <div className="mb-2 flex flex-wrap gap-1.5">
            {a.topics.map((tp) => <Badge key={tp} color="ios-purple">{label(tp)}</Badge>)}
            <Badge color={a.relevance >= 60 ? 'ios-green' : a.relevance >= 30 ? 'ios-blue' : 'ios-gray'}>Relevanz {a.relevance}</Badge>
            {a.origin === 'manual' && <Badge color="ios-orange">Manuell hinzugefügt</Badge>}
          </div>
          <h1 className="mb-3 text-[24px] font-bold leading-tight tracking-tight">{a.title}</h1>
          <dl className="card mb-4 divide-y divide-sep/20 text-[14px] dark:divide-sep/40">
            <div className="flex justify-between gap-4 px-4 py-2"><dt className="text-label3">Quelle</dt><dd className="text-right font-medium">{a.sourceName}</dd></div>
            <div className="flex justify-between gap-4 px-4 py-2"><dt className="text-label3">Veröffentlicht</dt><dd className="text-right">{a.publishedAt ? formatDateTime(a.publishedAt) : 'Nicht angegeben'}</dd></div>
            {a.eventDate && <div className="flex justify-between gap-4 px-4 py-2"><dt className="text-label3">Ereignisdatum</dt><dd className="text-right">{formatDate(a.eventDate, { year: true })}</dd></div>}
            <div className="flex justify-between gap-4 px-4 py-2"><dt className="text-label3">Abgerufen</dt><dd className="text-right">{formatDateTime(a.fetchedAt)}</dd></div>
          </dl>
          {!reading && (a.summary ? (
            <>
              <p className="mb-1 text-[12px] font-medium uppercase tracking-wide text-label3">Auszug der Quelle</p>
              <p className="mb-5 text-[17px] leading-relaxed">{a.summary}</p>
            </>
          ) : <p className="mb-5 text-[15px] text-label3">Die Quelle liefert keine Zusammenfassung.</p>)}
          {reading && a.origin !== 'manual' && <Reader id={a.id} url={a.url} title={a.title} source={a.sourceName} />}
          <div className="mb-6 grid grid-cols-3 gap-2 [&_button]:px-2 [&_button]:text-[15px]">
            {!reading && <Button variant="filled" icon="BookOpen" onClick={() => setReading(true)} className="col-span-3 md:col-span-2">Ganzen Artikel lesen</Button>}
            <Button variant={reading ? 'filled' : 'tinted'} icon="ExternalLink" onClick={() => window.open(a.url, '_blank', 'noopener,noreferrer')} className={reading ? 'col-span-3' : 'col-span-3 md:col-span-1'}>Original</Button>
            <Button variant={a.saved ? 'tinted' : 'gray'} icon={a.saved ? 'BookmarkCheck' : 'Bookmark'} onClick={() => { db.articles.update(a.id, { saved: !a.saved }); toast(a.saved ? 'Entfernt' : 'Gespeichert'); }}>{a.saved ? 'Gespeichert' : 'Speichern'}</Button>
            <Button variant={a.favorite ? 'tinted' : 'gray'} icon="Star" onClick={() => db.articles.update(a.id, { favorite: !a.favorite })}>{a.favorite ? 'Favorit' : 'Favorit'}</Button>
            <Button variant="gray" icon={a.read ? 'MailOpen' : 'Mail'} onClick={() => { db.articles.update(a.id, { read: !a.read }); onClose(); }}>{a.read ? 'Ungelesen' : 'Gelesen'}</Button>
          </div>
          <p className="mb-6 break-all text-[12px] text-label3">Link: {a.url}</p>
          {related.length > 0 && (
            <section className="mb-6">
              <h2 className="mb-1.5 px-1 text-[15px] font-semibold">Dasselbe Ereignis in anderen Quellen ({related.length})</h2>
              <div className="card divide-y divide-sep/20 dark:divide-sep/40">
                {related.map((r) => (
                  <button key={r.id} onClick={() => onOpen(r.id)} className="row-tap block w-full px-4 py-2.5 text-left">
                    <span className="line-clamp-2 text-[15px]">{r.title}</span>
                    <span className="text-[12px] text-label3">{r.sourceName} · {timeAgo(r.publishedAt || r.fetchedAt)}</span>
                  </button>
                ))}
              </div>
            </section>
          )}
          {more.length > 0 && (
            <section>
              <h2 className="mb-1.5 px-1 text-[15px] font-semibold">Weitere Artikel zum Thema {label(a.topics[0])}</h2>
              <div className="card divide-y divide-sep/20 dark:divide-sep/40">
                {more.map((r) => (
                  <button key={r.id} onClick={() => onOpen(r.id)} className="row-tap block w-full px-4 py-2.5 text-left">
                    <span className="line-clamp-2 text-[15px]">{r.title}</span>
                    <span className="text-[12px] text-label3">{r.sourceName} · {timeAgo(r.publishedAt || r.fetchedAt)}</span>
                  </button>
                ))}
              </div>
            </section>
          )}
          {related.length === 0 && more.length === 0 && <p className="flex items-center gap-1.5 text-[13px] text-label3"><Icon name="Info" size={14} />Keine weiteren Artikel zu diesem Thema gefunden.</p>}
        </article>
      )}
    </Sheet>
  );
}
