import { db } from '@/db/db';
import { hash, nowISO, uid } from '@/lib/id';
import { activeProxy, getSettings } from '@/lib/settings';
import type { FeedErrorKind, NewsArticle, NewsSource } from '@/types';
import { parseFeed, stripHtml, truncate } from './parse';
import { clusterArticles, normalizeUrl, scoreArticle } from './rank';

/**
 * News-Dienst: ruft ausschließlich vom Nutzer eingetragene Quellen ab. Es werden keine Nachrichten
 * generiert oder simuliert. Ohne erreichbare Quelle bleibt das News Center leer.
 *
 * Proxy-Format: Enthält die URL "{url}", wird dieser Platzhalter ersetzt, sonst wird die
 * kodierte Feed-URL angehängt (z. B. "https://mein-server.example/feed?url=").
 */
export function proxied(url: string): string | null {
  const p = activeProxy(getSettings());
  if (!p) return null;
  return p.includes('{url}') ? p.replace('{url}', encodeURIComponent(url)) : p + encodeURIComponent(url);
}

export class FeedError extends Error {
  constructor(public kind: FeedErrorKind, message: string, public status?: number, public body?: string) { super(message); }
}

/** Kurze, verständliche Fehlertexte für die Oberfläche */
export const FEED_ERROR_TEXT: Record<FeedErrorKind, string> = {
  sandbox: 'Von der Vorschau-Umgebung blockiert',
  cors: 'Quelle erlaubt keinen Browser-Abruf (CORS)',
  proxy: 'Proxy nicht erreichbar',
  http: 'Quelle antwortet mit Fehler',
  parse: 'Kein gültiger Feed',
  timeout: 'Zeitüberschreitung',
};

// Content-Security-Policy-Verstöße erkennen: Dann blockiert die Umgebung (z. B. eine eingebettete
// Vorschau) jeden externen Abruf – das ist kein Problem der Quelle und auch per Proxy nicht lösbar.
const cspBlocked = new Set<string>();
if (typeof window !== 'undefined') {
  window.addEventListener('securitypolicyviolation', (e) => {
    if (e.violatedDirective.startsWith('connect-src')) { try { cspBlocked.add(new URL(e.blockedURI).host); } catch { cspBlocked.add('*'); } }
  });
}
const hostOf = (u: string) => { try { return new URL(u).host; } catch { return ''; } };
const wasCspBlocked = async (u: string) => { await new Promise((r) => setTimeout(r, 30)); return cspBlocked.has(hostOf(u)) || cspBlocked.has('*'); };
export function isSandboxed(): boolean { return cspBlocked.size > 0; }

async function fetchText(url: string, timeoutMs = 15000): Promise<string> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    let res: Response;
    try {
      res = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/rss+xml, application/atom+xml, application/xml, application/json, text/xml;q=0.9, */*;q=0.8' } });
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw new FeedError('timeout', FEED_ERROR_TEXT.timeout);
      if (await wasCspBlocked(url)) throw new FeedError('sandbox', FEED_ERROR_TEXT.sandbox);
      throw new FeedError('cors', FEED_ERROR_TEXT.cors);
    }
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new FeedError('http', `${FEED_ERROR_TEXT.http} (HTTP ${res.status})`, res.status, body.slice(0, 200));
    }
    return decodeBody(await res.arrayBuffer(), res.headers.get('content-type'));
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Text mit der richtigen Zeichenkodierung lesen. Viele deutsche Feeds sind noch in ISO-8859-1/Windows-1252 –
 * als UTF-8 gelesen werden daraus kaputte Umlaute („f�r“). Reihenfolge: HTTP-Header, XML-Deklaration bzw. HTML-meta, dann UTF-8.
 */
export function decodeBody(buf: ArrayBuffer, contentType: string | null): string {
  const bytes = new Uint8Array(buf);
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 2048));
  const fromHeader = /charset=["']?([\w-]+)/i.exec(contentType || '')?.[1];
  const fromDoc = /<\?xml[^>]*encoding=["']([\w-]+)["']/i.exec(head)?.[1] || /<meta[^>]+charset=["']?([\w-]+)/i.exec(head)?.[1];
  // BOM hat Vorrang
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return new TextDecoder('utf-8').decode(bytes);
  for (const cs of [fromHeader, fromDoc]) {
    if (!cs) continue;
    try {
      const label = /^(iso-8859-1|latin-?1|us-ascii)$/i.test(cs) ? 'windows-1252' : cs;
      // Behauptet UTF-8, enthält aber ungültige Bytes → nächste Angabe bzw. Windows-1252
      return new TextDecoder(label, { fatal: /^utf-?8$/i.test(label) }).decode(bytes);
    } catch { /* unbekannte Kodierung – nächste Quelle versuchen */ }
  }
  // Keine Angabe: UTF-8 versuchen, bei ungültigen Bytes Windows-1252
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return new TextDecoder('windows-1252').decode(bytes); }
}

/** Direkt abrufen; scheitert das an CORS/Zeit, über den eigenen Proxy. */
export async function fetchWithFallback(url: string, timeoutMs = 15000): Promise<string> {
  try {
    return await fetchText(url, timeoutMs);
  } catch (e) {
    const p = proxied(url);
    if (!p || (e as FeedError).kind === 'sandbox' || (e as FeedError).kind === 'http') throw e;
    try { return await fetchText(p, timeoutMs); } catch (e2) {
      const fe = e2 as FeedError;
      if (fe.kind === 'sandbox' || fe.kind === 'timeout') throw fe;
      if (fe.kind === 'http') {
        // Der Proxy hat geantwortet – der Fehler kommt meist von der Nachrichtenseite selbst.
        if (fe.status === 400 && /bad url/i.test(fe.body || '')) throw new FeedError('proxy', 'Proxy-Adresse unvollständig – sie muss auf ?url={url} enden');
        throw new FeedError('http', `Quelle lehnt den Abruf ab (HTTP ${fe.status}, über Proxy)`, fe.status);
      }
      throw new FeedError('proxy', `${FEED_ERROR_TEXT.proxy}: ${fe.message}`);
    }
  }
}

/** Proxy-Einstellung prüfen und verständlich erklären, was nicht stimmt. */
export async function diagnoseProxy(proxyUrl: string): Promise<{ ok: boolean; message: string }> {
  const p = proxyUrl.trim();
  if (!p) return { ok: false, message: 'Keine Proxy-Adresse eingetragen.' };
  if (!/^https:\/\//.test(p)) return { ok: false, message: 'Die Adresse muss mit https:// beginnen.' };
  if (!p.includes('{url}') && !/[?&][a-z]+=$/i.test(p)) return { ok: false, message: 'Die Adresse muss auf ?url={url} enden, z. B. https://name.konto.workers.dev/?url={url}' };
  const test = 'https://www.tagesschau.de/index~rss2.xml';
  const full = p.includes('{url}') ? p.replace('{url}', encodeURIComponent(test)) : p + encodeURIComponent(test);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const res = await fetch(full, { signal: ctrl.signal });
    const body = await res.text();
    if (res.status === 400) return { ok: false, message: 'Der Proxy hat die Feed-Adresse nicht erhalten. Prüfe, ob die Adresse auf ?url={url} endet.' };
    if (!res.ok) return { ok: true, message: `Proxy erreichbar. Der Testfeed antwortete mit HTTP ${res.status} – das liegt an der Nachrichtenseite, nicht am Proxy.` };
    if (!/<(rss|feed|rdf)/i.test(body.slice(0, 2000))) return { ok: false, message: 'Der Proxy antwortet, liefert aber keinen Feed zurück. Ist der Worker-Code vollständig eingefügt?' };
    return { ok: true, message: 'Alles in Ordnung – der Proxy lädt Feeds korrekt.' };
  } catch (e) {
    if ((e as Error).name === 'AbortError') return { ok: false, message: 'Der Proxy antwortet nicht (Zeitüberschreitung).' };
    return { ok: false, message: `Der Proxy ist nicht erreichbar oder lehnt diese App ab. Prüfe: 1) Stimmt die Worker-Adresse? 2) Steht im Worker ALLOWED_ORIGIN = '${location.origin}'? 3) Wurde der Worker nach Änderungen mit „Deploy“ gespeichert?` };
  } finally { clearTimeout(timer); }
}

export async function fetchSource(source: NewsSource): Promise<{ added: number; total: number }> {
  const body = await fetchWithFallback(source.url);
  let items;
  try { items = parseFeed(body, source); } catch { throw new FeedError('parse', FEED_ERROR_TEXT.parse); }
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

/** Quelle abrufen und Ergebnis an der Quelle vermerken */
export async function testSource(source: NewsSource): Promise<{ ok: boolean; total: number; added: number; kind?: FeedErrorKind }> {
  try {
    const r = await fetchSource(source);
    await db.sources.update(source.id, { lastFetchedAt: nowISO(), lastError: undefined, lastErrorKind: undefined, lastCount: r.total });
    return { ok: true, ...r };
  } catch (e) {
    const kind: FeedErrorKind = e instanceof FeedError ? e.kind : 'parse';
    await db.sources.update(source.id, { lastFetchedAt: nowISO(), lastError: (e as Error).message, lastErrorKind: kind });
    return { ok: false, total: 0, added: 0, kind };
  }
}

export async function refreshAll(onProgress?: (done: number, total: number) => void) {
  const sources = await db.sources.filter((s) => s.enabled).toArray();
  let done = 0;
  const results: { source: NewsSource; ok: boolean; added: number; kind?: FeedErrorKind }[] = [];
  await Promise.all(sources.map(async (s) => {
    const r = await testSource(s);
    results.push({ source: s, ok: r.ok, added: r.added, kind: r.kind });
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
