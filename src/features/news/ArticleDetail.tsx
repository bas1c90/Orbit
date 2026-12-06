import { useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Sheet } from '@/components/ui/Sheet';
import { Badge, Button } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/Icon';
import { db } from '@/db/db';
import { formatDateTime, formatDate, timeAgo } from '@/lib/date';
import { useSettings } from '@/lib/settings';
import { useFeedback } from '@/components/ui/feedback';

export function ArticleDetail({ id, onClose, onOpen }: { id: string; onClose: () => void; onOpen: (id: string) => void }) {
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
          {a.summary ? (
            <>
              <p className="mb-1 text-[12px] font-medium uppercase tracking-wide text-label3">Zusammenfassung (Auszug der Quelle)</p>
              <p className="mb-5 text-[17px] leading-relaxed">{a.summary}</p>
            </>
          ) : <p className="mb-5 text-[15px] text-label3">Die Quelle liefert keine Zusammenfassung.</p>}
          <div className="mb-6 grid grid-cols-3 gap-2 [&_button]:px-2 [&_button]:text-[15px]">
            <Button variant="filled" icon="ExternalLink" onClick={() => window.open(a.url, '_blank', 'noopener,noreferrer')} className="col-span-3 md:col-span-1">Original lesen</Button>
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
