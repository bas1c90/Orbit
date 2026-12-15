import { useMemo, useState, type ReactNode } from 'react';
import clsx from 'clsx';
import { Icon } from '@/components/ui/Icon';
import { EmptyState, Button } from '@/components/ui/primitives';
import { topStories } from '@/lib/news/rank';
import { clusterSummary } from '@/lib/news/summarize';
import { timeAgo } from '@/lib/date';
import { useSettings, type Interest } from '@/lib/settings';
import type { NewsArticle } from '@/types';

type Story = { article: NewsArticle; related: NewsArticle[] };

function StoryCard({ story, rank, interests, onOpen, defaultOpen = false }: {
  story: Story; rank?: number; interests: Interest[]; onOpen: (id: string, read?: boolean) => void; defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const { article: a, related } = story;
  const all = [a, ...related];
  const sum = useMemo(() => clusterSummary(all), [a.id, related.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const sources = [...new Map(all.map((x) => [x.sourceName, x])).values()];
  const topic = interests.find((i) => i.id === a.topics[0]);
  const excerpt = (sum.from || a).summary;
  return (
    <article className="px-4 py-3.5">
      <div className="flex gap-3">
        {rank !== undefined && <span className="w-5 shrink-0 text-[22px] font-bold leading-none text-accent tabular-nums">{rank}</span>}
        <div className="min-w-0 flex-1">
          <p className="mb-1 flex flex-wrap items-center gap-x-1.5 text-[12px] text-label3">
            {topic && <span className="font-semibold uppercase tracking-wide text-accent">{topic.label}</span>}
            <span>{topic ? '· ' : ''}{timeAgo(a.publishedAt || a.fetchedAt)}</span>
            {sources.length > 1 && <span>· {sources.length} Quellen</span>}
          </p>
          <button onClick={() => onOpen(a.id)} className={clsx('block text-left text-[17px] font-semibold leading-snug', a.read && 'text-label2')}>{a.title}</button>
          {sum.text && <p className={clsx('mt-1 text-[15px] leading-snug text-label2', !open && 'line-clamp-3')}>{sum.text}</p>}

          {open && (
            <div className="mt-3 space-y-3">
              {excerpt && excerpt.length > sum.text.length + 20 && (
                <p className="rounded-xl bg-fill/10 p-3 text-[15px] leading-relaxed">{excerpt}</p>
              )}
              <div>
                <p className="mb-1 text-[12px] font-medium uppercase tracking-wide text-label3">Berichtet von</p>
                <div className="flex flex-wrap gap-1.5">
                  {sources.map((x) => (
                    <button key={x.id} onClick={() => onOpen(x.id)} className="tap rounded-full bg-fill/15 px-2.5 py-1 text-[13px]">{x.sourceName}</button>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" icon="BookOpen" onClick={() => onOpen(a.id, true)}>Ganzen Artikel lesen</Button>
                <Button size="sm" variant="gray" icon="ExternalLink" onClick={() => window.open(a.url, '_blank', 'noopener,noreferrer')}>Original</Button>
              </div>
            </div>
          )}
          <button onClick={() => setOpen(!open)} aria-expanded={open} className="mt-1.5 flex items-center gap-0.5 text-[14px] font-medium text-accent">
            {open ? 'Weniger' : 'Mehr dazu'}<Icon name={open ? 'ChevronUp' : 'ChevronDown'} size={16} />
          </button>
        </div>
      </div>
    </article>
  );
}

/** Kurzer Überblick: Top-Meldungen + je Thema die wichtigsten Ereignisse mit Kurzfassung aus den Quellen. */
export function Briefing({ articles, onOpen, onRefresh, topic, extras }: { articles: NewsArticle[]; onOpen: (id: string, read?: boolean) => void; onRefresh: () => void; topic?: string; extras?: ReactNode }) {
  if (topic) return <>{extras}<TopicBriefing articles={articles} topic={topic} onOpen={onOpen} /></>;
  return <FullBriefing articles={articles} onOpen={onOpen} onRefresh={onRefresh} extras={extras} />;
}

/** Gefiltert auf ein Thema: kein allgemeiner Überblick/Top 5, nur Meldungen, deren Hauptthema passt. */
function TopicBriefing({ articles, topic, onOpen }: { articles: NewsArticle[]; topic: string; onOpen: (id: string, read?: boolean) => void }) {
  const { interests } = useSettings();
  const label = interests.find((i) => i.id === topic)?.label ?? 'Thema';
  const { main, days } = useMemo(() => {
    for (const d of [2, 4, 7, 14]) {
      const since = Date.now() - d * 86400000;
      const pool = articles.filter((a) => new Date(a.publishedAt || a.fetchedAt).getTime() >= since);
      const main = topStories(pool.filter((a) => a.topics[0] === topic), 20);
      if (main.length >= 6 || d === 14) {
        return { main, days: d };
      }
    }
    return { main: [] as Story[], days: 14 };
  }, [articles, topic]);
  if (!main.length) return <EmptyState icon="SearchX" title={`Nichts zu ${label}`} text={`In den letzten ${days} Tagen kam von deinen Quellen keine Meldung zu diesem Thema. Passende Quellen kannst du über das RSS-Symbol oben hinzufügen.`} />;
  return (
    <div>
      <p className="mb-2 px-1 text-[13px] text-label3">{main.length} {main.length === 1 ? 'Meldung' : 'Meldungen'} mit Hauptthema {label} · letzte {days} Tage</p>
      <div className="card mb-6 divide-y divide-sep/20 overflow-hidden dark:divide-sep/40">
        {main.map((s) => <StoryCard key={s.article.id} story={s} interests={interests} onOpen={onOpen} />)}
      </div>
    </div>
  );
}

function FullBriefing({ articles, onOpen, onRefresh, extras }: { articles: NewsArticle[]; onOpen: (id: string, read?: boolean) => void; onRefresh: () => void; extras?: ReactNode }) {
  const { interests, name } = useSettings();
  const enabled = interests.filter((i) => i.enabled);
  const { stories, hours } = useMemo(() => {
    for (const h of [24, 48, 96]) {
      const since = Date.now() - h * 3600000;
      const pool = articles.filter((a) => new Date(a.publishedAt || a.fetchedAt).getTime() >= since);
      const s = topStories(pool, 60);
      if (s.length >= 8 || h === 96) return { stories: s, hours: h };
    }
    return { stories: [] as Story[], hours: 24 };
  }, [articles]);

  if (!stories.length) {
    return <EmptyState icon="Sunrise" title="Noch kein Überblick" text="Aktualisiere deine Quellen, dann entsteht hier dein persönlicher Nachrichtenüberblick." action={<Button icon="RefreshCw" onClick={onRefresh}>Jetzt aktualisieren</Button>} />;
  }
  const top = stories.slice(0, 5);
  const used = new Set(top.map((s) => s.article.id));
  const byTopic = enabled
    .map((i) => ({ i, list: stories.filter((s) => !used.has(s.article.id) && s.article.topics[0] === i.id).slice(0, 3) }))
    .filter((g) => g.list.length)
    .sort((x, y) => y.list[0].article.relevance - x.list[0].article.relevance);
  byTopic.forEach((g) => g.list.forEach((s) => used.add(s.article.id)));
  const sourceCount = new Set(stories.flatMap((s) => [s.article, ...s.related].map((a) => a.sourceId))).size;
  const now = new Date();

  return (
    <div>
      {/* Laptop: links Überblick + Top 5, rechts die Themen – Handy unverändert untereinander */}
      <div className="lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
      <div>
      <div className="mb-4 rounded-card bg-gradient-to-br from-accent/25 to-accent/5 p-4">
        <p className="text-[13px] font-medium uppercase tracking-wide text-accent">Dein Überblick{name ? `, ${name}` : ''}</p>
        <p className="mt-0.5 text-[22px] font-bold leading-tight">{now.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        <p className="mt-1 text-[14px] text-label2">{stories.length} Ereignisse aus {sourceCount} {sourceCount === 1 ? 'Quelle' : 'Quellen'} · letzte {hours} Std. · Stand {now.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}</p>
        <ul className="mt-3 space-y-1.5">
          {top.map((s, i) => (
            <li key={s.article.id}>
              <button onClick={() => document.getElementById(`story-${s.article.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })} className="flex w-full gap-2 text-left text-[15px] leading-snug">
                <span className="w-4 shrink-0 font-bold text-accent tabular-nums">{i + 1}</span><span className="line-clamp-2">{s.article.title}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      {extras}
      <h2 className="mb-1.5 flex items-center gap-1.5 px-1 text-[15px] font-semibold"><Icon name="Star" size={16} className="text-accent" />Top 5</h2>
      <div className="card mb-6 divide-y divide-sep/20 overflow-hidden dark:divide-sep/40">
        {top.map((s, i) => <div key={s.article.id} id={`story-${s.article.id}`} className="scroll-mt-28"><StoryCard story={s} rank={i + 1} interests={interests} onOpen={onOpen} /></div>)}
      </div>
      </div>

      <div>
      {byTopic.map(({ i, list }) => (
        <section key={i.id} className="mb-6">
          <h2 className="mb-1.5 flex items-center gap-1.5 px-1 text-[15px] font-semibold"><Icon name="Hash" size={15} className="text-accent" />{i.label}</h2>
          <div className="card divide-y divide-sep/20 overflow-hidden dark:divide-sep/40">
            {list.map((s) => <StoryCard key={s.article.id} story={s} interests={interests} onOpen={onOpen} />)}
          </div>
        </section>
      ))}
      </div>
      </div>

      <p className="mb-4 flex items-start gap-1.5 px-1 text-[12px] leading-snug text-label3">
        <Icon name="Info" size={13} className="mt-px shrink-0" />
        Kurzfassungen bestehen aus den Original-Teasern der Quellen (gekürzt, nicht umformuliert). Gleiche Ereignisse aus mehreren Quellen werden zusammengefasst.
      </p>
    </div>
  );
}
