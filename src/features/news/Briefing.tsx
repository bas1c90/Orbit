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

/** Ein News-Tab: nur Meldungen, deren Hauptthema zum Tab gehört (plus optionale Extras darüber). */
export function Briefing({ articles, onOpen, ids, label, extras }: { articles: NewsArticle[]; onOpen: (id: string, read?: boolean) => void; ids: string[]; label: string; extras?: ReactNode }) {
  const { interests } = useSettings();
  const { main, days } = useMemo(() => {
    // Hauptthema entscheidet; KI-Meldungen, die zuerst als Technik markiert sind, zählen zusätzlich zu "AI".
    const match = (a: NewsArticle) => ids.includes(a.topics[0]) || (ids.includes('ai') && a.topics.includes('ai'));
    for (const d of [2, 4, 7, 14]) {
      const since = Date.now() - d * 86400000;
      const pool = articles.filter((a) => new Date(a.publishedAt || a.fetchedAt).getTime() >= since);
      const main = topStories(pool.filter(match), 25);
      if (main.length >= 6 || d === 14) return { main, days: d };
    }
    return { main: [] as Story[], days: 14 };
  }, [articles, ids]);
  const off = ids.every((id) => !interests.find((i) => i.id === id)?.enabled);
  return (
    <>
      {extras}
      {!main.length ? (
        <EmptyState icon="SearchX" title={`Nichts zu ${label}`} text={off
          ? `Das Interesse „${label}“ ist in den Einstellungen ausgeschaltet – dadurch werden Meldungen diesem Tab nicht zugeordnet.`
          : `In den letzten ${days} Tagen kam von deinen Quellen keine Meldung dazu. Passende Quellen kannst du über das RSS-Symbol oben hinzufügen.`} />
      ) : (
        <div>
          <p className="mb-2 px-1 text-[13px] text-label3">{main.length} {main.length === 1 ? 'Meldung' : 'Meldungen'} · letzte {days} Tage</p>
          <div className="card mb-6 divide-y divide-sep/20 overflow-hidden dark:divide-sep/40">
            {main.map((s) => <StoryCard key={s.article.id} story={s} interests={interests} onOpen={onOpen} />)}
          </div>
        </div>
      )}
    </>
  );
}
