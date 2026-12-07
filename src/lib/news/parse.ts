import type { NewsSource } from '@/types';

export interface RawItem { url: string; title: string; summary: string; publishedAt?: string; eventDate?: string; imageUrl?: string; sourceName?: string }

export function stripHtml(html: string): string {
  if (!html) return '';
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
}

function text(el: Element | null | undefined, sel: string): string {
  if (!el) return '';
  // Namespaced Tags (dc:date, media:content) via getElementsByTagName
  const found = el.getElementsByTagName(sel)[0];
  return found?.textContent?.trim() || '';
}

function toISO(s: string): string | undefined {
  if (!s) return undefined;
  const d = new Date(s);
  return isNaN(d.getTime()) ? undefined : d.toISOString();
}

export function truncate(s: string, n = 900): string {
  if (s.length <= n) return s;
  const cut = s.slice(0, n);
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), n - 30)) + ' …';
}

/** Parst RSS 2.0, Atom, RDF sowie JSON Feed / einfache JSON-APIs. */
export function parseFeed(body: string, source: Pick<NewsSource, 'type' | 'name'>): RawItem[] {
  const trimmed = body.trim();
  if (source.type === 'json' || trimmed.startsWith('{') || trimmed.startsWith('[')) return parseJson(trimmed);
  const xml = new DOMParser().parseFromString(trimmed, 'application/xml');
  if (xml.getElementsByTagName('parsererror').length) throw new Error('Feed konnte nicht gelesen werden (kein gültiges RSS/Atom).');
  const items: RawItem[] = [];
  const rssItems = Array.from(xml.getElementsByTagName('item'));
  for (const it of rssItems) {
    const link = text(it, 'link') || it.getElementsByTagName('guid')[0]?.textContent?.trim() || '';
    const desc = text(it, 'description') || text(it, 'content:encoded');
    const media = it.getElementsByTagName('media:content')[0] || it.getElementsByTagName('media:thumbnail')[0] || it.getElementsByTagName('enclosure')[0];
    items.push({
      url: link, title: stripHtml(text(it, 'title')), summary: truncate(stripHtml(desc)),
      publishedAt: toISO(text(it, 'pubDate') || text(it, 'dc:date')),
      eventDate: text(it, 'ev:startdate') ? text(it, 'ev:startdate').slice(0, 10) : undefined,
      imageUrl: media?.getAttribute('url') || undefined,
    });
  }
  const entries = Array.from(xml.getElementsByTagName('entry'));
  for (const it of entries) {
    const links = Array.from(it.getElementsByTagName('link'));
    const link = (links.find((l) => (l.getAttribute('rel') || 'alternate') === 'alternate') || links[0])?.getAttribute('href') || '';
    items.push({
      url: link, title: stripHtml(text(it, 'title')), summary: truncate(stripHtml(text(it, 'summary') || text(it, 'content'))),
      publishedAt: toISO(text(it, 'published') || text(it, 'updated')),
    });
  }
  return items.filter((i) => i.url && i.title);
}

function parseJson(body: string): RawItem[] {
  const data = JSON.parse(body);
  const list: any[] = Array.isArray(data) ? data : data.items || data.articles || data.results || data.data || [];
  return list.map((a) => ({
    url: a.url || a.link || a.external_url || a.id,
    title: stripHtml(a.title || ''),
    summary: truncate(stripHtml(a.summary || a.description || a.content_text || a.content_html || a.abstract || '')),
    publishedAt: toISO(a.date_published || a.publishedAt || a.published_at || a.pubDate || a.published || a.date || ''),
    eventDate: a.eventDate || a.event_date || undefined,
    imageUrl: a.image || a.urlToImage || a.image_url || undefined,
    sourceName: typeof a.source === 'string' ? a.source : a.source?.name,
  })).filter((i) => typeof i.url === 'string' && i.url.startsWith('http') && i.title);
}
