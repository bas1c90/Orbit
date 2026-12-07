import { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { useLiveQuery } from 'dexie-react-hooks';
import { useSearchParams } from 'react-router-dom';
import { db } from '@/db/db';
import { Page } from '@/components/layout/Page';
import { Badge, Button, EmptyState, IconButton, Segmented } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/Icon';
import { useFeedback } from '@/components/ui/feedback';
import { HeaderButtons } from '@/features/shared/HeaderButtons';
import { refreshAll } from '@/lib/news/service';
import { topStories } from '@/lib/news/rank';
import { useSettings } from '@/lib/settings';
import { formatDate, isoWeek, startOfWeek, addDays, timeAgo, toISODate } from '@/lib/date';
import type { NewsArticle } from '@/types';
import { ArticleDetail } from './ArticleDetail';
import { SourcesSheet } from './SourcesSheet';
import { AccessNotice } from './AccessNotice';
import { FEED_ERROR_TEXT } from '@/lib/news/service';

type Tab = 'daily' | 'weekly' | 'all' | 'saved';

function ArticleRow({ a, related = 0, rank, onOpen }: { a: NewsArticle; related?: number; rank?: number; onOpen: (id: string) => void }) {
  const { interests } = useSettings();
  return (
    <button onClick={() => onOpen(a.id)} className="row-tap flex w-full gap-3 px-4 py-3 text-left">
      {rank !== undefined && <span className="w-6 shrink-0 pt-0.5 text-[22px] font-bold leading-none text-accent tabular-nums">{rank}</span>}
      <div className="min-w-0 flex-1">
        <p className="mb-0.5 flex flex-wrap items-center gap-x-1.5 text-[12px] text-label3">
          <span className="font-semibold text-label2">{a.sourceName}</span>
          <span>· {a.publishedAt ? timeAgo(a.publishedAt) : 'Datum unbekannt'}</span>
          {related > 0 && <span className="text-accent">· +{related} {related === 1 ? 'Quelle' : 'Quellen'}</span>}
        </p>
        <p className={clsx('line-clamp-3 text-[16px] font-semibold leading-snug', a.read && 'font-normal text-label3')}>{a.title}</p>
        {rank !== undefined && a.summary && <p className="mt-1 line-clamp-3 text-[14px] leading-snug text-label2">{a.summary}</p>}
        <div className="mt-1.5 flex flex-wrap items-center gap-1">
          {a.topics.slice(0, 2).map((t) => <Badge key={t} color="ios-purple">{interests.find((i) => i.id === t)?.label || t}</Badge>)}
          <span className="text-[11px] text-label3">Relevanz {a.relevance}</span>
          {a.saved && <Icon name="Bookmark" size={13} className="text-accent" />}
          {a.favorite && <Icon name="Star" size={13} className="text-ios-yellow" />}
        </div>
      </div>
    </button>
  );
}

export function NewsPage() {
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState<Tab>('daily');
  const [topic, setTopic] = useState('');
  const [sort, setSort] = useState<'date' | 'relevance'>('date');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [loading, setLoading] = useState<{ done: number; total: number } | null>(null);
  const settings = useSettings();
  const { toast } = useFeedback();
  const openId = params.get('a');
  const open = (id: string) => setParams({ a: id });
  const close = () => setParams({}, { replace: true });

  const data = useLiveQuery(async () => ({
    articles: await db.articles.toArray(),
    sources: await db.sources.toArray(),
  }), [], undefined);

  const refresh = async () => {
    if (!data?.sources.filter((s) => s.enabled).length) { setSourcesOpen(true); return; }
    setLoading({ done: 0, total: data.sources.length });
    try {
      const res = await refreshAll((done, total) => setLoading({ done, total }));
      const ok = res.filter((r) => r.ok).length;
      const added = res.reduce((a, r) => a + r.added, 0);
      const sandbox = res.some((r) => r.kind === 'sandbox');
      toast(ok === res.length ? `${added} neue Artikel` : sandbox ? FEED_ERROR_TEXT.sandbox : `${ok}/${res.length} Quellen erreichbar · ${added} neu`, { icon: ok ? 'CheckCircle2' : 'AlertCircle' });
    } finally { setLoading(null); }
  };

  // Optionale automatische Aktualisierung (nur bei geöffneter App, nur mit echten Quellen)
  useEffect(() => {
    if (!settings.newsAutoRefreshMinutes) return;
    const i = setInterval(() => { refreshAll().catch(() => undefined); }, settings.newsAutoRefreshMinutes * 60000);
    return () => clearInterval(i);
  }, [settings.newsAutoRefreshMinutes]);

  const enabledTopics = settings.interests.filter((i) => i.enabled);
  const articles = useMemo(() => (data?.articles || []).filter((a) => !topic || a.topics.includes(topic)), [data, topic]);
  const lastFetch = data?.sources.map((s) => s.lastFetchedAt || '').sort().pop();
  const errors = data?.sources.filter((s) => s.enabled && s.lastError).length || 0;

  const dayAgo = Date.now() - 36 * 3600000;
  const daily = useMemo(() => topStories(articles.filter((a) => new Date(a.publishedAt || a.fetchedAt).getTime() >= dayAgo), 5), [articles]); // eslint-disable-line
  const ws = startOfWeek(new Date());

  let body: React.ReactNode;
  if (!data) body = <div className="py-20 text-center text-label3">Lade …</div>;
  else if (data.sources.length === 0) {
    body = <EmptyState icon="Newspaper" title="Persönliches News Center" text="Wähle seriöse Quellen zu deinen Interessen. Die App bewertet, sortiert und gruppiert Meldungen – ohne erfundene Inhalte."
      action={<Button icon="Plus" onClick={() => setSourcesOpen(true)}>Quellen einrichten</Button>} />;
  } else if (tab === 'daily') {
    body = daily.length ? (
      <>
        <p className="mb-2 px-1 text-[13px] text-label3">Die 5 wichtigsten Meldungen der letzten 36 Stunden – priorisiert nach Interessen, Aktualität und Anzahl berichtender Quellen.</p>
        <div className="card divide-y divide-sep/20 overflow-hidden dark:divide-sep/40">
          {daily.map(({ article, related }, i) => <ArticleRow key={article.id} a={article} related={related.length} rank={i + 1} onOpen={open} />)}
        </div>
      </>
    ) : <EmptyState icon="Sunrise" title="Noch kein Tagesüberblick" text="Aktualisiere deine Quellen, um die Top-Meldungen des Tages zu sehen." action={<Button icon="RefreshCw" onClick={refresh}>Jetzt aktualisieren</Button>} />;
  } else if (tab === 'weekly') {
    const weekArts = articles.filter((a) => (a.publishedAt || a.fetchedAt) >= new Date(Date.now() - 7 * 86400000).toISOString());
    const section = (title: string, icon: string, ids: string[] | null, n = 4, extra?: (a: NewsArticle) => boolean) => {
      const pool = weekArts.filter((a) => (!ids || a.topics.some((t) => ids.includes(t))) && (!extra || extra(a)));
      const stories = topStories(pool, n);
      if (!stories.length) return null;
      return (
        <section key={title} className="mb-6">
          <h3 className="mb-1.5 flex items-center gap-1.5 px-1 text-[15px] font-semibold"><Icon name={icon} size={16} className="text-accent" />{title}</h3>
          <div className="card divide-y divide-sep/20 overflow-hidden dark:divide-sep/40">
            {stories.map(({ article, related }) => <ArticleRow key={article.id} a={article} related={related.length} onOpen={open} />)}
          </div>
        </section>
      );
    };
    const future = /(kommende[nr]? woche|nächste[nr]? woche|next week|upcoming|ab (montag|dienstag|mittwoch|donnerstag|freitag)|wird .* vorgestellt|soll .* erscheinen|geplant|ankündig|to launch|will launch|release date|termin)/i;
    const sections = [
      section('Wichtigste Entwicklungen der Woche', 'Star', null, 5),
      section('Neue Technologien & Trends', 'Cpu', ['tech', 'ai', 'apple', 'dev', 'cloud', 'automation', 'security']),
      section('Politik & Wirtschaft', 'Landmark', ['politics', 'economy', 'energy']),
      section('Wissenschaft & Forschung', 'FlaskConical', ['science', 'health']),
      ...enabledTopics.filter((i) => !['tech', 'ai', 'politics', 'economy', 'science'].includes(i.id)).map((i) => section(i.label, 'Hash', [i.id], 3)),
      section('Ausblick auf kommende Ereignisse', 'Telescope', null, 4, (a) => (a.eventDate ? a.eventDate >= toISODate(new Date()) : future.test(`${a.title} ${a.summary}`))),
    ].filter(Boolean);
    body = (
      <>
        <p className="mb-3 px-1 text-[13px] text-label3">Rückblick KW {isoWeek(new Date())} ({formatDate(toISODate(ws))} – {formatDate(toISODate(addDays(ws, 6)))}) · {weekArts.length} Artikel aus {new Set(weekArts.map((a) => a.sourceId)).size} Quellen. Der Ausblick basiert auf Ereignisdaten der Quellen bzw. auf Ankündigungs-Formulierungen in den Meldungen.</p>
        {sections.length ? sections : <EmptyState icon="CalendarRange" title="Noch kein Wochenrückblick" text="Sobald über die Woche Artikel gesammelt wurden, entsteht hier der Rückblick." />}
      </>
    );
  } else {
    let list = tab === 'saved' ? articles.filter((a) => a.saved || a.favorite) : articles;
    if (unreadOnly) list = list.filter((a) => !a.read);
    // Duplikate ausblenden: pro Cluster nur einen Artikel
    const seen = new Map<string, number>();
    const counts = new Map<string, number>();
    list.forEach((a) => counts.set(a.clusterId || a.id, (counts.get(a.clusterId || a.id) || 0) + 1));
    list = [...list].sort((a, b) => sort === 'relevance' ? b.relevance - a.relevance : (b.publishedAt || b.fetchedAt).localeCompare(a.publishedAt || a.fetchedAt))
      .filter((a) => { const k = a.clusterId || a.id; if (tab !== 'saved' && seen.has(k)) return false; seen.set(k, 1); return true; });
    const groups = new Map<string, NewsArticle[]>();
    for (const a of list.slice(0, 200)) {
      const k = sort === 'date' ? (a.publishedAt || a.fetchedAt).slice(0, 10) : 'all';
      groups.set(k, [...(groups.get(k) || []), a]);
    }
    body = (
      <>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Segmented size="sm" value={sort} onChange={setSort} options={[{ value: 'date', label: 'Neueste' }, { value: 'relevance', label: 'Relevanz' }]} />
          <button aria-pressed={unreadOnly} onClick={() => setUnreadOnly(!unreadOnly)} className={clsx('tap h-8 rounded-full px-3 text-[13px] font-medium', unreadOnly ? 'bg-accent text-white' : 'bg-card')}>Nur ungelesen</button>
          {tab === 'all' && list.some((a) => !a.read) && (
            <button className="ml-auto text-[14px] text-accent" onClick={() => db.articles.bulkUpdate(list.filter((a) => !a.read).map((a) => ({ key: a.id, changes: { read: true } })))}>Alle als gelesen</button>
          )}
        </div>
        {list.length === 0 ? <EmptyState icon={tab === 'saved' ? 'Bookmark' : 'Inbox'} title={tab === 'saved' ? 'Keine gespeicherten Artikel' : 'Keine Artikel'} text={tab === 'saved' ? 'Speichere Artikel oder markiere Favoriten.' : 'Ändere die Filter oder aktualisiere.'} />
          : [...groups.entries()].map(([k, l]) => (
            <section key={k} className="mb-5">
              {sort === 'date' && <h3 className="mb-1.5 px-1 text-[15px] font-semibold">{formatDate(k, { weekday: true })}</h3>}
              <div className="card divide-y divide-sep/20 overflow-hidden dark:divide-sep/40">
                {l.map((a) => <ArticleRow key={a.id} a={a} related={tab === 'saved' ? 0 : (counts.get(a.clusterId || a.id) || 1) - 1} onOpen={open} />)}
              </div>
            </section>
          ))}
      </>
    );
  }

  return (
    <Page title="News" wide
      subtitle={data?.sources.length ? <span>{lastFetch ? `Aktualisiert ${timeAgo(lastFetch)}` : 'Noch nicht aktualisiert'} · {data.sources.filter((s) => s.enabled).length} Quellen{errors ? <span className="text-ios-red"> · {errors} mit Fehler</span> : ''}</span> : undefined}
      actions={<><HeaderButtons /><IconButton icon="Rss" label="Quellen" onClick={() => setSourcesOpen(true)} /><IconButton icon="RefreshCw" label="Aktualisieren" onClick={refresh} className={loading ? 'animate-spin' : ''} /></>}>
      {loading && (
        <div className="mb-3 flex items-center gap-2 text-[13px] text-label3" role="status">
          <Icon name="LoaderCircle" size={16} className="animate-spin" />Lade Quellen … {loading.done}/{loading.total}
        </div>
      )}
      {data && data.sources.length > 0 && (
        <>
          <AccessNotice sources={data.sources} />
          <Segmented<Tab> className="mb-3 md:max-w-md" value={tab} onChange={setTab}
            options={[{ value: 'daily', label: 'Daily' }, { value: 'weekly', label: 'Weekly' }, { value: 'all', label: 'Alle' }, { value: 'saved', label: 'Gemerkt' }]} />
          <div className="-mx-4 mb-4 flex gap-1.5 overflow-x-auto px-4 scrollbar-none md:mx-0 md:flex-wrap md:px-0">
            <button onClick={() => setTopic('')} className={clsx('tap h-8 shrink-0 rounded-full px-3 text-[13px] font-medium', !topic ? 'bg-label text-bg' : 'bg-card')}>Alle Themen</button>
            {enabledTopics.map((i) => (
              <button key={i.id} onClick={() => setTopic(topic === i.id ? '' : i.id)} className={clsx('tap h-8 shrink-0 rounded-full px-3 text-[13px] font-medium', topic === i.id ? 'bg-label text-bg' : 'bg-card')}>{i.label}</button>
            ))}
          </div>
        </>
      )}
      {body}
      {openId && <ArticleDetail id={openId} onClose={close} onOpen={open} />}
      <SourcesSheet open={sourcesOpen} onClose={() => setSourcesOpen(false)} />
    </Page>
  );
}
