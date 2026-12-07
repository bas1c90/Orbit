import type { NewsArticle } from '@/types';

/**
 * Lokale, extraktive Zusammenfassung: Es werden ausschließlich Sätze aus dem Text der Quelle
 * ausgewählt – nichts wird umformuliert oder hinzuerfunden.
 */

// Abkürzungen, nach denen kein Satz endet
const ABBR = /(?:\b(?:z|u|d|o|v|s|bzw|ca|etc|Dr|Prof|Nr|Hr|Fr|St|Mio|Mrd|Jh|vgl|inkl|evtl|ggf|usw|Abs|Art|Kap|Tel|Std|Min|Mr|Mrs|Ms|vs|Inc|Ltd|Co|No|Jan|Feb|Mär|Apr|Jun|Jul|Aug|Sep|Sept|Okt|Nov|Dez)\.|\b[A-ZÄÖÜ]\.|\d\.)$/;

export function splitSentences(text: string): string[] {
  const t = text.replace(/\s+/g, ' ').trim();
  if (!t) return [];
  const out: string[] = [];
  let start = 0;
  const re = /[.!?…]["“”»«')\]]?\s+(?=["„“»«(]?[A-ZÄÖÜ0-9])/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(t))) {
    const end = m.index + m[0].trimEnd().length;
    const cand = t.slice(start, end).trim();
    if (ABBR.test(cand)) continue;
    if (cand.length > 1) out.push(cand);
    start = m.index + m[0].length;
  }
  const rest = t.slice(start).trim();
  if (rest) out.push(rest);
  return out;
}

/** 1–2 Sätze als Kurzfassung (bis ca. maxChars Zeichen). */
export function teaser(text: string, maxChars = 230): string {
  const s = splitSentences(text.replace(/\s*(…|\.\.\.|\[…\]|mehr)\s*$/i, '').trim());
  if (!s.length) return '';
  let out = s[0];
  if (out.length < 110 && s[1] && out.length + s[1].length + 1 <= maxChars) out += ' ' + s[1];
  if (out.length > maxChars + 60) {
    const cut = out.slice(0, maxChars);
    out = cut.slice(0, Math.max(cut.lastIndexOf(' '), maxChars - 30)) + ' …';
  }
  return out;
}

/** Beste Kurzfassung für ein Ereignis aus allen berichtenden Quellen. */
export function clusterSummary(articles: NewsArticle[]): { text: string; from?: NewsArticle } {
  const cands = articles
    .map((a) => ({ a, t: teaser(a.summary || '') }))
    .filter((x) => x.t.length >= 40 && x.t.toLowerCase() !== x.a.title.toLowerCase())
    // informativ, aber nicht ausufernd; Überschrift nicht nur wiederholen
    .sort((x, y) => score(y.t, y.a.title) - score(x.t, x.a.title));
  return cands.length ? { text: cands[0].t, from: cands[0].a } : { text: '' };
}
function score(t: string, title: string) {
  const len = t.length;
  const lenScore = len < 60 ? 0 : len > 260 ? 1 : 2;
  const overlap = overlapRatio(t, title);
  return lenScore - overlap;
}
function overlapRatio(a: string, b: string) {
  const ta = new Set(words(a)), tb = words(b);
  if (!tb.length) return 0;
  return tb.filter((w) => ta.has(w)).length / tb.length;
}

const STOP = new Set(('der die das den dem des ein eine einer eines einem einen und oder aber auch als am an auf aus bei bis da dass daß dann darum doch durch für gegen hat haben hatte hatten ist im in ins ist ja jetzt kann kein keine man mehr mit nach nicht noch nur ob oder schon sehr sich sie sind so soll sollen über um und uns unter vom von vor war waren was wie wieder will wird wurde wurden zu zum zur zwischen er es wir ihr ihre ihren ihrem sein seine seiner seinem seinen diese dieser dieses diesem diesen bereits sowie laut demnach etwa rund the a an and or of to in on for with at by from as is are was were be been it its this that these those has have had will would can could not but also more than after over into about said says').split(' '));
function words(s: string): string[] {
  return (s.toLowerCase().match(/[a-zäöüß0-9]{3,}/g) || []).filter((w) => !STOP.has(w));
}

/**
 * „Das Wichtigste in Kürze“: die aussagekräftigsten Sätze eines Artikels (klassische
 * Häufigkeits-Methode + Bonus für den Anfang des Textes), in ursprünglicher Reihenfolge.
 */
export function keySentences(paragraphs: string[], n = 3, title = ''): string[] {
  const sents = paragraphs.flatMap((p) => splitSentences(p)).filter((s) => s.length >= 50 && s.length <= 400);
  if (sents.length <= n) return sents;
  const freq = new Map<string, number>();
  for (const s of sents) for (const w of new Set(words(s))) freq.set(w, (freq.get(w) || 0) + 1);
  const titleWords = new Set(words(title));
  const scored = sents.map((s, i) => {
    const ws = words(s);
    if (!ws.length) return { s, i, v: 0 };
    let v = ws.reduce((acc, w) => acc + (freq.get(w) || 0) + (titleWords.has(w) ? 2 : 0), 0) / Math.sqrt(ws.length);
    v *= 1 + Math.max(0, 0.6 - i * 0.06); // frühe Sätze sind meist die Kernaussagen
    if (/[?]$/.test(s) || /^(„|")/.test(s)) v *= 0.7; // Fragen & reine Zitate abwerten
    return { s, i, v };
  });
  const picked: typeof scored = [];
  for (const c of [...scored].sort((a, b) => b.v - a.v)) {
    if (picked.length >= n) break;
    if (picked.some((p) => overlapRatio(p.s, c.s) > 0.6)) continue; // keine Wiederholungen
    picked.push(c);
  }
  return picked.sort((a, b) => a.i - b.i).map((p) => p.s);
}
