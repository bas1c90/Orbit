/**
 * Anime-Folgen und Season-Ankündigungen aus der öffentlichen AniList-Datenbank (graphql.anilist.co).
 * Keine Anmeldung nötig; AniList erlaubt Abrufe direkt aus dem Browser.
 */
export interface AnimeMedia {
  id: number; title: string; cover?: string; url: string; status?: string; episodes?: number;
  nextEpisode?: { episode: number; at: number }; start?: string; season?: string; format?: string;
  crunchyroll?: string; genres?: string[]; popularity?: number; romaji?: string;
}
export interface Airing { at: number; episode: number; media: AnimeMedia }

const API = 'https://graphql.anilist.co';
const FIELDS = `id siteUrl status episodes format season seasonYear genres
  title { romaji english }
  coverImage { medium }
  startDate { year month day }
  nextAiringEpisode { airingAt episode }
  externalLinks { site url } popularity`;

/* eslint-disable @typescript-eslint/no-explicit-any */
async function gql<T = any>(query: string, variables: Record<string, unknown>): Promise<T> {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 15000);
  try {
    const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ query, variables }), signal: ctl.signal });
    if (r.status === 429) throw new Error('AniList: zu viele Anfragen – gleich nochmal versuchen');
    const j = await r.json().catch(() => null);
    if (!r.ok || !j || j.errors?.length) throw new Error(j?.errors?.[0]?.message || `AniList antwortet nicht (HTTP ${r.status})`);
    return j.data as T;
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw new Error('AniList antwortet nicht');
    throw e;
  } finally { clearTimeout(t); }
}

export function toMedia(m: any): AnimeMedia {
  const sd = m.startDate;
  const cr = (m.externalLinks || []).find((l: any) => /crunchyroll/i.test(l.site || ''));
  return {
    id: m.id, title: m.title?.english || m.title?.romaji || '?', romaji: m.title?.romaji || undefined, popularity: m.popularity ?? undefined, cover: m.coverImage?.medium, url: m.siteUrl || `https://anilist.co/anime/${m.id}`,
    status: m.status, episodes: m.episodes ?? undefined, format: m.format, genres: m.genres,
    nextEpisode: m.nextAiringEpisode ? { episode: m.nextAiringEpisode.episode, at: m.nextAiringEpisode.airingAt } : undefined,
    start: sd?.year ? [sd.year, sd.month, sd.day].filter(Boolean).map((x: number) => String(x).padStart(2, '0')).join('-') : undefined,
    season: m.season && m.seasonYear ? `${m.season} ${m.seasonYear}` : undefined,
    crunchyroll: cr?.url,
  };
}

/** Neue Folgen der gefolgten Serien im Zeitraum [from, to] (Unix-Sekunden). */
export async function airingFor(ids: number[], from: number, to: number): Promise<Airing[]> {
  if (!ids.length) return [];
  const d = await gql(`query($ids:[Int],$from:Int,$to:Int,$page:Int){ Page(page:$page, perPage:50){ pageInfo{ hasNextPage }
    airingSchedules(mediaId_in:$ids, airingAt_greater:$from, airingAt_lesser:$to, sort:TIME){ airingAt episode media{ ${FIELDS} } } } }`, { ids, from, to, page: 1 });
  return (d?.Page?.airingSchedules || []).map((a: any) => ({ at: a.airingAt, episode: a.episode, media: toMedia(a.media) }));
}

/** Alles, was diese Woche neu läuft (beliebteste zuerst) – zum Entdecken und Folgen. */
export async function airingPopular(from: number, to: number): Promise<Airing[]> {
  const d = await gql(`query($from:Int,$to:Int){ Page(page:1, perPage:50){
    airingSchedules(airingAt_greater:$from, airingAt_lesser:$to, sort:TIME){ airingAt episode media{ ${FIELDS} popularity isAdult countryOfOrigin } } } }`, { from, to });
  return (d?.Page?.airingSchedules || []).filter((a: any) => !a.media?.isAdult && a.media?.countryOfOrigin === 'JP')
    .map((a: any) => ({ at: a.airingAt, episode: a.episode, media: { ...toMedia(a.media), popularity: a.media.popularity } }));
}

const SEASONS = ['WINTER', 'SPRING', 'SUMMER', 'FALL'] as const;
export const SEASON_DE: Record<string, string> = { WINTER: 'Winter', SPRING: 'Frühling', SUMMER: 'Sommer', FALL: 'Herbst' };
export function currentSeason(d = new Date()) {
  // AniList: Winter = Jan–März, Frühling = Apr–Jun, Sommer = Jul–Sep, Herbst = Okt–Dez
  return { season: SEASONS[Math.floor(d.getMonth() / 3)], year: d.getFullYear() };
}
export function nextSeason(d = new Date()) {
  const c = currentSeason(d); const i = SEASONS.indexOf(c.season);
  return i === 3 ? { season: SEASONS[0], year: c.year + 1 } : { season: SEASONS[i + 1], year: c.year };
}

/** Beliebteste angekündigte Serien/Staffeln einer Season. */
export async function seasonPopular(season: string, year: number, perPage = 12): Promise<AnimeMedia[]> {
  const d = await gql(`query($season:MediaSeason,$year:Int,$n:Int){ Page(page:1, perPage:$n){ media(season:$season, seasonYear:$year, type:ANIME, isAdult:false, sort:POPULARITY_DESC){ ${FIELDS} } } }`, { season, year, n: perPage });
  return (d?.Page?.media || []).map(toMedia);
}

export async function searchAnime(q: string): Promise<AnimeMedia[]> {
  const d = await gql(`query($q:String){ Page(page:1, perPage:30){ media(search:$q, type:ANIME, isAdult:false, sort:POPULARITY_DESC){ ${FIELDS} } } }`, { q });
  return (d?.Page?.media || []).map(toMedia);
}

export const STATUS_DE: Record<string, string> = { RELEASING: 'Läuft', FINISHED: 'Abgeschlossen', NOT_YET_RELEASED: 'Angekündigt', CANCELLED: 'Abgesagt', HIATUS: 'Pausiert' };

/* ---------- Ankündigungen zu gefolgten Serien (Fortsetzungen über AniList-Beziehungen) ---------- */

const SEASON_PLAN: Record<string, string> = { WINTER: 'Winter', SPRING: 'Frühjahr', SUMMER: 'Sommer', FALL: 'Herbst' };
const MONTH = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
export const FORMAT_DE: Record<string, string> = { TV: 'Staffel', TV_SHORT: 'Kurzserie', MOVIE: 'Film', SPECIAL: 'Special', OVA: 'OVA', ONA: 'Web-Serie', MUSIC: 'Musikvideo' };

export interface Sequel {
  id: number; title: string; url: string; cover?: string; status?: string; format?: string;
  /** So genau, wie AniList es weiß: „ab 12.04.2028“, „April 2028“, „Frühjahr 2028“, „2028“ oder „Termin noch offen“ */
  when: string; sort: string;
}
const REL = `id siteUrl status format season seasonYear title { romaji english } coverImage { medium } startDate { year month day }`;

/* eslint-disable @typescript-eslint/no-explicit-any */
function planText(m: any): { when: string; sort: string } {
  const sd = m.startDate || {};
  const pad = (n: number) => String(n).padStart(2, '0');
  if (sd.year && sd.month && sd.day) return { when: `ab ${pad(sd.day)}.${pad(sd.month)}.${sd.year}`, sort: `${sd.year}-${pad(sd.month)}-${pad(sd.day)}` };
  if (sd.year && sd.month) return { when: `${MONTH[sd.month - 1]} ${sd.year}`, sort: `${sd.year}-${pad(sd.month)}-99` };
  const sy = m.seasonYear || sd.year;
  if (m.season && sy) return { when: `${SEASON_PLAN[m.season]} ${sy}`, sort: `${sy}-${pad(['WINTER', 'SPRING', 'SUMMER', 'FALL'].indexOf(m.season) * 3 + 1)}-98` };
  if (sd.year) return { when: `${sd.year}`, sort: `${sd.year}-99` };
  return { when: 'Termin noch offen', sort: '9999' };
}
const toSequel = (m: any): Sequel => ({ id: m.id, title: m.title?.english || m.title?.romaji || '?', url: m.siteUrl || `https://anilist.co/anime/${m.id}`, cover: m.coverImage?.medium, status: m.status, format: m.format, ...planText(m) });

/* ---------- Franchises: alle Staffeln, Filme & Specials einer Serie als ein Eintrag ---------- */

const plain = (x: string) => x.normalize('NFD').replace(/[̀-ͯ]/g, '');
/** Untertitel, die eine eigenständige Serie markieren (eigene Zählung) – bleiben getrennt. */
const SEPARATE = /^(shipp?u+den|brotherhood)\b/i;
const TAIL: RegExp[] = [
  /\s+\d+(st|nd|rd|th)(\s+(season|part|cour))?$/i,
  /\s+(the\s+)?(final\s+)?(season|staffel|part|cour)(\s*\d+)?$/i,
  /\s+s\d+$/i,
  /\s+(the\s+)?(movie|film|gekijouban|ova|oad|specials?|recap)(\s*\d+)?$/i,
  /\s+the\s+final\s+chapters?$/i,
  /\s+(ii|iii|iv|v|vi|vii|viii|ix|x)$/i,
  /\s*[([][^)\]]*[)\]]$/,
];
function baseName(title: string, numbers: boolean): string {
  let t = plain(title).replace(/[’`]/g, "'").trim().replace(/^gekijouban\s+/i, '');
  const m = t.match(/^(.{3,}?)(?::\s|\s[-–]\s?)(.*)$/);
  if (m) { const sep = m[2].match(SEPARATE); t = sep ? `${m[1]} ${sep[0]}` : m[1]; }
  t = t.replace(/shipp?uu?den/i, 'Shippuden');
  t = t.replace(/^(.{3,}?)\s+(the\s+)?(movie|film)\b.*$/i, '$1'); // „One Piece Film Red“, „Naruto the Movie 3“
  for (let i = 0; i < 6; i++) {
    const before = t;
    for (const re of numbers ? [...TAIL, /\s+\d+$/] : TAIL) { const n = t.replace(re, '').trim(); if (n.length >= 2) t = n; }
    if (t === before) break;
  }
  return t.replace(/[\s\-–:;,]+$/, '').trim() || title;
}
/** Anzeigename der Serie („JUJUTSU KAISEN Season 2“ → „Jujutsu Kaisen“) */
export function franchiseName(title: string): string {
  const t = baseName(title, false);
  return t.length > 4 && t === t.toUpperCase() ? t.toLowerCase().replace(/(^|[\s(])\S/g, (c) => c.toUpperCase()) : t;
}
/** Vergleichsschlüssel; Staffel-, Film- und Teil-Zusätze fallen weg */
export const franchiseKey = (title: string) => baseName(title, true).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const keysOf = (t: { english?: string | null; romaji?: string | null }) => [t.english, t.romaji].filter(Boolean).map((x) => franchiseKey(x as string));
const shortest = (names: string[]) => names.reduce((a, b) => (b.length < a.length ? b : a));

export interface FranchiseGroup { key: string; name: string; items: AnimeMedia[] }
/** Suchergebnisse zu Serien zusammenfassen (gleicher Grundtitel, englisch oder romaji) */
export function groupFranchises(list: AnimeMedia[]): FranchiseGroup[] {
  const groups: { keys: Set<string>; items: AnimeMedia[] }[] = [];
  for (const m of list) {
    const ks = keysOf({ english: m.title, romaji: m.romaji });
    const hit = groups.filter((g) => ks.some((k) => g.keys.has(k)));
    const g = hit[0] || { keys: new Set<string>(), items: [] };
    if (!hit.length) groups.push(g);
    hit.slice(1).forEach((o) => { o.items.forEach((x) => g.items.push(x)); o.keys.forEach((k) => g.keys.add(k)); groups.splice(groups.indexOf(o), 1); });
    g.items.push(m); ks.forEach((k) => g.keys.add(k));
  }
  return groups.map((g) => ({ key: [...g.keys][0], name: shortest(g.items.map((x) => franchiseName(x.title))), items: g.items }));
}

export interface FranchiseMember extends Sequel { episodes?: number }
export interface Franchise { anchor: number; name: string; keys: string[]; members: FranchiseMember[] }

const FR_TYPES = new Set(['SEQUEL', 'PREQUEL', 'SIDE_STORY', 'PARENT', 'SPIN_OFF', 'ALTERNATIVE']);

/** Zu jeder gefolgten Serie alle zugehörigen Staffeln/Filme/Specials über AniList-Beziehungen sammeln. */
export async function resolveFranchises(anchors: number[]): Promise<Franchise[]> {
  if (!anchors.length) return [];
  const byId = new Map<number, any>();
  const load = async (ids: number[]) => {
    const need = ids.filter((id) => !byId.has(id));
    for (let i = 0; i < need.length; i += 50) {
      const d = await gql(`query($ids:[Int]){ Page(page:1, perPage:50){ media(id_in:$ids, type:ANIME){ ${REL} episodes
        relations { edges { relationType node { id type status title { romaji english } } } } } } }`, { ids: need.slice(i, i + 50) });
      (d?.Page?.media || []).forEach((m: any) => byId.set(m.id, m));
    }
  };
  const fr = anchors.map((a) => ({ anchor: a, keys: new Set<string>(), ids: new Set<number>([a]) }));
  let todo = [...anchors];
  for (let depth = 0; depth < 8 && todo.length; depth++) {
    await load(todo);
    const next = new Set<number>();
    for (const f of fr) {
      f.ids.forEach((id) => { const m = byId.get(id); if (m) keysOf(m.title || {}).forEach((k) => f.keys.add(k)); });
      for (const id of [...f.ids]) {
        for (const e of byId.get(id)?.relations?.edges || []) {
          const n = e.node;
          if (!n || n.type !== 'ANIME' || !FR_TYPES.has(e.relationType) || f.ids.has(n.id)) continue;
          if (!keysOf(n.title || {}).some((k) => f.keys.has(k))) continue;
          f.ids.add(n.id); if (!byId.has(n.id)) next.add(n.id);
        }
      }
    }
    todo = [...next];
  }
  await load(fr.flatMap((f) => [...f.ids]));
  return fr.map((f) => {
    const ms = [...f.ids].map((id) => byId.get(id)).filter((m) => m && m.status !== 'CANCELLED');
    const members = ms.map((m) => ({ ...toSequel(m), episodes: m.episodes ?? undefined })).sort((a, b) => a.sort.localeCompare(b.sort));
    const names = ms.map((m) => franchiseName(m.title?.english || m.title?.romaji || ''));
    return { anchor: f.anchor, name: names.length ? shortest(names.filter(Boolean)) : String(f.anchor), keys: [...f.keys], members };
  });
}
