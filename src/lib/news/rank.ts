import type { NewsArticle } from '@/types';
import type { Interest } from '@/lib/settings';

const STOP = new Set(('der die das und oder ein eine einer eines den dem des in im auf für mit von zu zum zur an am ist sind wird werden nach bei aus über wie was auch nicht noch nun so als bis vor um es sie er wir ihr ' +
  'the a an and or of to in on for with from by at is are was were be as it its this that new after over into how why what will says said vs').split(' '));

export function tokens(s: string): string[] {
  return s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9äöüß ]+/g, ' ')
    .split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w));
}

export function normalizeUrl(u: string): string {
  try {
    const url = new URL(u);
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'wt_mc', 'at_medium', 'at_campaign'].forEach((p) => url.searchParams.delete(p));
    url.hash = '';
    return url.toString().replace(/\/$/, '');
  } catch { return u; }
}

/** Ordnet Interessen über Schlüsselwörter und die Themen der Quelle zu und berechnet eine Relevanz 0–100. */
export function scoreArticle(title: string, summary: string, sourceTopics: string[], interests: Interest[], publishedAt?: string): { topics: string[]; relevance: number } {
  const t = ` ${title.toLowerCase()} `;
  const s = ` ${summary.toLowerCase()} `;
  const topics: string[] = [];
  let score = 0;
  for (const i of interests) {
    if (!i.enabled) continue;
    let hits = 0;
    for (const k of i.keywords) {
      const key = k.toLowerCase();
      if (t.includes(key)) hits += 3; else if (s.includes(key)) hits += 1;
    }
    const fromSource = sourceTopics.includes(i.id);
    if (hits > 0 || fromSource) {
      topics.push(i.id);
      score += (Math.min(hits, 9) * 5 + (fromSource ? 15 : 0)) * (i.weight || 1);
    }
  }
  // Aktualität: frische Meldungen höher gewichten
  if (publishedAt) {
    const hours = (Date.now() - new Date(publishedAt).getTime()) / 3600000;
    score += hours < 6 ? 20 : hours < 24 ? 12 : hours < 72 ? 5 : 0;
  }
  return { topics, relevance: Math.max(0, Math.min(100, Math.round(score))) };
}

function jaccard(a: Set<string>, b: Set<string>) {
  let inter = 0;
  a.forEach((x) => { if (b.has(x)) inter++; });
  return inter / (a.size + b.size - inter || 1);
}

/** Gruppiert Artikel zum selben Ereignis (ähnliche Überschriften aus mehreren Quellen). */
export function clusterArticles(articles: NewsArticle[]): Map<string, string> {
  const sorted = [...articles].sort((a, b) => (a.publishedAt || a.fetchedAt).localeCompare(b.publishedAt || b.fetchedAt));
  const reps: { id: string; toks: Set<string>; at: number }[] = [];
  const result = new Map<string, string>();
  for (const a of sorted) {
    const toks = new Set(tokens(a.title));
    const at = new Date(a.publishedAt || a.fetchedAt).getTime();
    let match: string | undefined;
    for (const r of reps) {
      if (Math.abs(r.at - at) > 4 * 86400000) continue;
      if (toks.size >= 3 && jaccard(toks, r.toks) >= 0.45) { match = r.id; break; }
    }
    if (match) result.set(a.id, match);
    else { reps.push({ id: a.id, toks, at }); result.set(a.id, a.id); }
  }
  return result;
}

/** Ein Eintrag pro Ereignis (bester Artikel), mit Anzahl weiterer Quellen. */
export function topStories(articles: NewsArticle[], n: number): { article: NewsArticle; related: NewsArticle[] }[] {
  const groups = new Map<string, NewsArticle[]>();
  for (const a of articles) {
    const key = a.clusterId || a.id;
    groups.set(key, [...(groups.get(key) || []), a]);
  }
  const list = [...groups.values()].map((g) => {
    const best = [...g].sort((a, b) => b.relevance - a.relevance)[0];
    const sources = new Set(g.map((x) => x.sourceId)).size;
    return { article: best, related: g.filter((x) => x.id !== best.id), score: best.relevance + (sources - 1) * 12 };
  });
  return list.sort((a, b) => b.score - a.score).slice(0, n).map(({ article, related }) => ({ article, related }));
}
