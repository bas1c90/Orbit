import { db } from '@/db/db';
import { hash, nowISO, uid } from '@/lib/id';
import { getSettings } from '@/lib/settings';
import type { NewsArticle, NewsSource } from '@/types';
import { parseFeed, stripHtml, truncate } from './parse';
import { clusterArticles, normalizeUrl, scoreArticle } from './rank';

/**
 * News-Dienst: ruft ausschließlich vom Nutzer eingetragene Quellen ab. Es werden keine Nachrichten
 * generiert oder simuliert. Ohne erreichbare Quelle bleibt das News Center leer.
 *
 * Proxy-Format: Enthält die URL "{url}", wird dieser Platzhalter ersetzt, sonst wird die
 * kodierte Feed-URL angehängt (z. B. "https://mein-server.example/feed?url=").
 */
function proxied(url: string): string | null {
  const p = getSettings().newsProxy.trim();
  if (!p) return null;
  return p.includes('{url}') ? p.replace('{url}', encodeURIComponent(url)) : p + encodeURIComponent(url);
}

async function fetchText(url: string, timeoutMs = 15000): Promise<string> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/rss+xml, application/atom+xml, application/xml, application/json, text/xml;q=0.9, */*;q=0.8' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchSource(source: NewsSource): Promise<{ added: number; total: number }> {
  let body: string;
  try {
    body = await fetchText(source.url);
  } catch (e) {
    const p = proxied(source.url);
    if (!p) throw new Error('Direkter Abruf blockiert (vermutlich CORS). Hinterlege in den Einstellungen einen Proxy- oder Server-Endpunkt.');
    try { body = await fetchText(p); } catch (e2) { throw new Error(`Abruf über Proxy fehlgeschlagen: ${(e2 as Error).message}`); }
  }
  const items = parseFeed(body, source);
  const interests = getSettings().interests;
  const fetchedAt = nowISO();
  let added = 0;
  const existing = new Set((await db.articles.where('sourceId').equals(source.id).primaryKeys()) as string[]);
  const rows: NewsArticle[] = [];
  for (const it of items.slice(0, 60)) {
    const url = normalizeUrl(it.url);
    const id = hash(url);
    const { topics, relevance } = scoreArticle(it.title, it.summary, source.topicIds, interests, it.publishedAt);
    const prev = await db.articles.get(id);
    if (!prev) added++;
    rows.push({
      id, url, title: it.title, summary: it.summary, sourceName: it.sourceName || source.name, sourceId: source.id,
      publishedAt: it.publishedAt, eventDate: it.eventDate, fetchedAt: prev?.fetchedAt || fetchedAt, topics, relevance,
      read: prev?.read ?? false, saved: prev?.saved ?? false, favorite: prev?.favorite ?? false, imageUrl: it.imageUrl,
      origin: source.type === 'json' ? 'api' : 'feed',
    });
    existing.delete(id);
  }
  await db.articles.bulkPut(rows);
  return { added, total: rows.length };
}

export async function refreshAll(onProgress?: (done: number, total: number) => void) {
  const sources = await db.sources.filter((s) => s.enabled).toArray();
  let done = 0;
  const results: { source: NewsSource; ok: boolean; added: number; error?: string }[] = [];
  await Promise.all(sources.map(async (s) => {
    try {
      const r = await fetchSource(s);
      await db.sources.update(s.id, { lastFetchedAt: nowISO(), lastError: undefined, lastCount: r.total });
      results.push({ source: s, ok: true, added: r.added });
    } catch (e) {
      const msg = (e as Error).name === 'AbortError' ? 'Zeitüberschreitung' : (e as Error).message;
      await db.sources.update(s.id, { lastFetchedAt: nowISO(), lastError: msg });
      results.push({ source: s, ok: false, added: 0, error: msg });
    }
    onProgress?.(++done, sources.length);
  }));
  await recluster();
  await pruneOld();
  return results;
}

/** Duplikate & gleiche Ereignisse neu gruppieren (letzte 14 Tage). */
export async function recluster() {
  const since = new Date(Date.now() - 14 * 86400000).toISOString();
  const recent = await db.articles.where('fetchedAt').aboveOrEqual(since).toArray();
  const map = clusterArticles(recent);
  await db.articles.bulkPut(recent.map((a) => ({ ...a, clusterId: map.get(a.id) })));
}

/** Neu-Bewertung nach Änderung der Interessen. */
export async function rescoreAll() {
  const interests = getSettings().interests;
  const sources = new Map((await db.sources.toArray()).map((s) => [s.id, s]));
  const all = await db.articles.toArray();
  await db.articles.bulkPut(all.map((a) => ({ ...a, ...scoreArticle(a.title, a.summary, sources.get(a.sourceId)?.topicIds || [], interests, a.publishedAt) })));
}

/** Ungespeicherte Artikel älter als 45 Tage entfernen. */
async function pruneOld() {
  const cutoff = new Date(Date.now() - 45 * 86400000).toISOString();
  await db.articles.where('fetchedAt').below(cutoff).filter((a) => !a.saved && !a.favorite).delete();
}

export async function addSource(s: Partial<NewsSource> & { name: string; url: string }) {
  const t = nowISO();
  const src: NewsSource = { id: uid(), createdAt: t, updatedAt: t, type: s.url.endsWith('.json') ? 'json' : 'rss', topicIds: [], enabled: true, ...s };
  await db.sources.put(src);
  return src;
}

export async function deleteSource(id: string) {
  await db.sources.delete(id);
  await db.articles.where('sourceId').equals(id).filter((a) => !a.saved && !a.favorite).delete();
}

/** Manuell einen Artikel hinzufügen (eigene Quelle, transparent als "manuell" gekennzeichnet). */
export async function addManualArticle(input: { url: string; title: string; summary: string; sourceName: string; publishedAt?: string; eventDate?: string }) {
  const url = normalizeUrl(input.url);
  const { topics, relevance } = scoreArticle(input.title, input.summary, [], getSettings().interests, input.publishedAt);
  const a: NewsArticle = {
    id: hash(url), url, title: input.title.trim(), summary: truncate(stripHtml(input.summary)), sourceName: input.sourceName.trim(),
    sourceId: 'manual', publishedAt: input.publishedAt, eventDate: input.eventDate, fetchedAt: nowISO(), topics, relevance,
    read: false, saved: true, favorite: false, origin: 'manual',
  };
  await db.articles.put(a);
  await recluster();
  return a;
}
