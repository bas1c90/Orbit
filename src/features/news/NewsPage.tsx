import { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { useLiveQuery } from 'dexie-react-hooks';
import { useSearchParams } from 'react-router-dom';
import { db } from '@/db/db';
import { Page } from '@/components/layout/Page';
import { Badge, Button, EmptyState, IconButton, Segmented } from '@/components/ui/primitives';
import { Sheet } from '@/components/ui/Sheet';
import { Icon } from '@/components/ui/Icon';
import { useFeedback } from '@/components/ui/feedback';
import { HeaderButtons } from '@/features/shared/HeaderButtons';
import { refreshAll, rescoreAll } from '@/lib/news/service';
import { useSettings } from '@/lib/settings';
import { timeAgo } from '@/lib/date';
import type { NewsArticle } from '@/types';
import { ArticleDetail } from './ArticleDetail';
import { Briefing } from './Briefing';
import { FavoriteTeams, LeagueResults, SportsSheet } from './extras/SportsPanel';
import { AnimeAnnouncements, AnimeEpisodes, AnimeSeason, AnimeSheet } from './extras/AnimePanel';
import { FreeGames } from './extras/FreeGamesPanel';
import { refreshRemote } from '@/lib/remote';
import { SourcesSheet } from './SourcesSheet';
import { AccessNotice } from './AccessNotice';
import { FEED_ERROR_TEXT } from '@/lib/news/service';

type Tab = 'tech' | 'ai' | 'gaming' | 'anime' | 'sports' | 'economy';
const TABS: { value: Tab; label: string; ids: string[] }[] = [
  { value: 'tech', label: 'Technik', ids: ['tech', 'apple', 'dev', 'cloud', 'security', 'automation', 'science'] },
  { value: 'ai', label: 'AI', ids: ['ai'] },
  { value: 'gaming', label: 'Gaming', ids: ['gaming'] },
  { value: 'anime', label: 'Anime', ids: ['anime'] },
  { value: 'sports', label: 'Sport', ids: ['sports'] },
  { value: 'economy', label: 'Wirtschaft', ids: ['economy', 'energy'] },
];
const TAB_KEY = 'pcc.newsTab';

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
  const [tab, setTabState] = useState<Tab>(() => {
    const t = localStorage.getItem(TAB_KEY);
    return TABS.some((x) => x.value === t) ? (t as Tab) : 'tech';
  });
  const setTab = (t: Tab) => { setTabState(t); localStorage.setItem(TAB_KEY, t); window.scrollTo({ top: 0 }); };
  const [savedOpen, setSavedOpen] = useState(false);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [loading, setLoading] = useState<{ done: number; total: number } | null>(null);
  const settings = useSettings();
  const { toast } = useFeedback();
  const openId = params.get('a');
  const open = (id: string, read?: boolean) => setParams(read ? { a: id, lesen: '1' } : { a: id });
  const close = () => setParams({}, { replace: true });
  const [sheet, setSheet] = useState<'sports' | 'anime' | null>(null);

  const data = useLiveQuery(async () => ({
    articles: await db.articles.toArray(),
    sources: await db.sources.toArray(),
  }), [], undefined);

  const refresh = async () => {
    if (!data?.sources.filter((s) => s.enabled).length) { setSourcesOpen(true); return; }
    refreshRemote();
    setLoading({ done: 0, total: data.sources.length });
    try {
      const res = await refreshAll((done, total) => setLoading({ done, total }));
      const ok = res.filter((r) => r.ok).length;
      const added = res.reduce((a, r) => a + r.added, 0);
      const sandbox = res.some((r) => r.kind === 'sandbox');
      toast(ok === res.length ? `${added} neue Artikel` : sandbox ? FEED_ERROR_TEXT.sandbox : `${ok}/${res.length} Quellen erreichbar · ${added} neu`, { icon: ok ? 'CheckCircle2' : 'AlertCircle' });
    } finally { setLoading(null); }
  };

  // Einmalig: gespeicherte Artikel mit der neuen Hauptthema-Logik neu zuordnen
  useEffect(() => {
    if (localStorage.getItem('pcc.scoreV') === '3') return;
    rescoreAll().then(() => localStorage.setItem('pcc.scoreV', '3')).catch(() => undefined);
  }, []);

  // Optionale automatische Aktualisierung (nur bei geöffneter App, nur mit echten Quellen)
  useEffect(() => {
    if (!settings.newsAutoRefreshMinutes) return;
    const i = setInterval(() => { refreshAll().catch(() => undefined); }, settings.newsAutoRefreshMinutes * 60000);
    return () => clearInterval(i);
  }, [settings.newsAutoRefreshMinutes]);

  const articles = data?.articles || [];
  const saved = useMemo(() => (data?.articles || []).filter((a) => a.saved || a.favorite)
    .sort((a, b) => (b.publishedAt || b.fetchedAt).localeCompare(a.publishedAt || a.fetchedAt)), [data]);
  const lastFetch = data?.sources.map((s) => s.lastFetchedAt || '').sort().pop();
  const errors = data?.sources.filter((s) => s.enabled && s.lastError).length || 0;

  let body: React.ReactNode;
  if (!data) body = <div className="py-20 text-center text-label3">Lade …</div>;
  else if (data.sources.length === 0) {
    body = <EmptyState icon="Newspaper" title="Persönliches News Center" text="Wähle seriöse Quellen zu deinen Interessen. Die App bewertet, sortiert und gruppiert Meldungen – ohne erfundene Inhalte."
      action={<Button icon="Plus" onClick={() => setSourcesOpen(true)}>Quellen einrichten</Button>} />;
  } else {
    const t = TABS.find((x) => x.value === tab)!;
    const extras = tab === 'sports' ? <><FavoriteTeams onManage={() => setSheet('sports')} /><LeagueResults onManage={() => setSheet('sports')} /></>
      : tab === 'anime' ? <><AnimeEpisodes onManage={() => setSheet('anime')} /><AnimeAnnouncements onManage={() => setSheet('anime')} /><AnimeSeason /></>
      : tab === 'gaming' ? <FreeGames />
      : null;
    body = <Briefing key={tab} articles={articles} onOpen={open} ids={t.ids} label={t.label} extras={extras} />;
  }

  return (
    <Page title="News" wide
      subtitle={data?.sources.length ? <span>{lastFetch ? `Aktualisiert ${timeAgo(lastFetch)}` : 'Noch nicht aktualisiert'} · {data.sources.filter((s) => s.enabled).length} Quellen{errors ? <span className="text-ios-red"> · {errors} mit Fehler</span> : ''}</span> : undefined}
      actions={<><HeaderButtons /><IconButton icon="Bookmark" label="Gemerkt" onClick={() => setSavedOpen(true)} /><IconButton icon="Rss" label="Quellen" onClick={() => setSourcesOpen(true)} /><IconButton icon="RefreshCw" label="Aktualisieren" onClick={refresh} className={loading ? 'animate-spin' : ''} /></>}>
      {loading && (
        <div className="mb-3 flex items-center gap-2 text-[13px] text-label3" role="status">
          <Icon name="LoaderCircle" size={16} className="animate-spin" />Lade Quellen … {loading.done}/{loading.total}
        </div>
      )}
      {data && data.sources.length > 0 && (
        <>
          <AccessNotice sources={data.sources} />
          <Segmented<Tab> dense className="mb-4 md:max-w-2xl" value={tab} onChange={setTab}
            options={TABS.map((x) => ({ value: x.value, label: x.label }))} />
        </>
      )}
      {body}
      {openId && <ArticleDetail id={openId} onClose={close} onOpen={(id) => open(id)} autoRead={params.get('lesen') === '1'} />}
      <SourcesSheet open={sourcesOpen} onClose={() => setSourcesOpen(false)} />
      <Sheet open={savedOpen} onClose={() => setSavedOpen(false)} title="Gemerkt" right={<button className="tap text-[17px] font-semibold text-accent" onClick={() => setSavedOpen(false)}>Fertig</button>}>
        {saved.length === 0 ? <EmptyState icon="Bookmark" title="Keine gemerkten Artikel" text="Öffne einen Artikel und tippe auf „Speichern“, um ihn hier zu sammeln." />
          : <div className="card divide-y divide-sep/20 overflow-hidden dark:divide-sep/40">
            {saved.map((a) => <ArticleRow key={a.id} a={a} onOpen={(id) => { setSavedOpen(false); open(id); }} />)}
          </div>}
      </Sheet>
      <SportsSheet open={sheet === 'sports'} onClose={() => setSheet(null)} />
      <AnimeSheet open={sheet === 'anime'} onClose={() => setSheet(null)} />
    </Page>
  );
}
