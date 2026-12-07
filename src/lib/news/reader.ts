import { db } from '@/db/db';
import { fetchWithFallback, FeedError } from './service';
import type { FeedErrorKind } from '@/types';

/**
 * Lesemodus: lädt die Originalseite (direkt oder über den eigenen Proxy) und extrahiert den
 * Fließtext – ähnlich wie der Reader in Safari. Der Text bleibt unverändert und wird der Quelle zugeordnet.
 */
export interface ReadResult { paragraphs: { type: 'p' | 'h' | 'li' | 'quote'; text: string }[]; image?: string; byline?: string }
export class ReaderError extends Error { constructor(public kind: FeedErrorKind | 'empty', msg: string) { super(msg); } }

const cache = new Map<string, ReadResult>();

const JUNK = 'script,style,noscript,template,iframe,svg,canvas,form,button,input,select,nav,header,footer,aside,[role=navigation],[role=banner],[role=contentinfo],[role=complementary],[aria-hidden=true],[hidden]';
const JUNK_CLASS = /(^|[\s_-])(ad|ads|advert|banner|teaser|related|recommend|comment|newsletter|share|social|subscribe|paywall|promo|cookie|consent|breadcrumb|footer|header|nav|sidebar|meta-?data|author-?box|tags?|toolbar|caption-credit|copyright)([\s_-]|$)/i;

function textOf(el: Element) { return (el.textContent || '').replace(/\s+/g, ' ').trim(); }

export function extractReadable(html: string, baseUrl: string): ReadResult {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const image = doc.querySelector<HTMLMetaElement>('meta[property="og:image"]')?.content;
  const byline = doc.querySelector<HTMLMetaElement>('meta[name="author"]')?.content;
  doc.querySelectorAll(JUNK).forEach((e) => e.remove());
  doc.querySelectorAll<HTMLElement>('[class],[id]').forEach((e) => { if (JUNK_CLASS.test(`${e.className} ${e.id}`) && !e.matches('article,main,body')) e.remove(); });

  // Container mit dem meisten Absatztext finden
  const cands = Array.from(doc.querySelectorAll('[itemprop="articleBody"], article, main, section, div'));
  let best: Element = doc.body;
  let bestScore = 0;
  for (const c of cands) {
    const ps = Array.from(c.querySelectorAll(':scope > p, :scope > div > p, :scope > section > p'));
    const len = ps.reduce((a, p) => a + Math.max(0, textOf(p).length - 25), 0);
    const bonus = c.matches('[itemprop="articleBody"]') ? 1.6 : c.tagName === 'ARTICLE' ? 1.3 : 1;
    const score = len * bonus;
    if (score > bestScore) { bestScore = score; best = c; }
  }

  const out: ReadResult['paragraphs'] = [];
  const seen = new Set<string>();
  best.querySelectorAll('p, h2, h3, li, blockquote').forEach((el) => {
    if (el.closest('li') && el.tagName !== 'LI') return;
    if (el.tagName === 'P' && el.closest('blockquote')) return;
    const t = textOf(el);
    if (!t || seen.has(t)) return;
    const type = el.tagName === 'P' ? 'p' : el.tagName === 'LI' ? 'li' : el.tagName === 'BLOCKQUOTE' ? 'quote' : 'h';
    if (type === 'p' && t.length < 40) return;
    if (type === 'li' && (t.length < 25 || el.querySelector('a') && textOf(el.querySelector('a')!).length > t.length * 0.7)) return;
    if (type === 'h' && t.length > 140) return;
    seen.add(t);
    out.push({ type, text: t });
  });
  // Überschriften ohne folgenden Text entfernen
  const cleaned = out.filter((p, i) => p.type !== 'h' || (out[i + 1] && out[i + 1].type !== 'h'));
  let img: string | undefined;
  try { img = image ? new URL(image, baseUrl).toString() : undefined; } catch { img = undefined; }
  return { paragraphs: cleaned.slice(0, 120), image: img, byline };
}

export async function readArticle(id: string, url: string): Promise<ReadResult> {
  const hit = cache.get(url);
  if (hit) return hit;
  const stored = await db.articles.get(id);
  if (stored?.content?.length) { const r = { paragraphs: stored.content }; cache.set(url, r); return r; }
  let html: string;
  try { html = await fetchWithFallback(url, 20000); } catch (e) {
    throw new ReaderError(e instanceof FeedError ? e.kind : 'http', (e as Error).message);
  }
  const r = extractReadable(html, url);
  const chars = r.paragraphs.filter((p) => p.type === 'p').reduce((a, p) => a + p.text.length, 0);
  if (chars < 400) throw new ReaderError('empty', 'Kein lesbarer Text gefunden');
  cache.set(url, r);
  db.articles.update(id, { content: r.paragraphs }).catch(() => undefined);
  return r;
}
