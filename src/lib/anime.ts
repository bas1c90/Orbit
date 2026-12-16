/**
 * Anime-Folgen und Season-Ankündigungen aus der öffentlichen AniList-Datenbank (graphql.anilist.co).
 * Keine Anmeldung nötig; AniList erlaubt Abrufe direkt aus dem Browser.
 */
export interface AnimeMedia {
  id: number; title: string; cover?: string; url: string; status?: string; episodes?: number;
  nextEpisode?: { episode: number; at: number }; start?: string; season?: string; format?: string;
  crunchyroll?: string; genres?: string[]; popularity?: number;
}
export interface Airing { at: number; episode: number; media: AnimeMedia }

const API = 'https://graphql.anilist.co';
const FIELDS = `id siteUrl status episodes format season seasonYear genres
  title { romaji english }
  coverImage { medium }
  startDate { year month day }
  nextAiringEpisode { airingAt episode }
  externalLinks { site url }`;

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
    id: m.id, title: m.title?.english || m.title?.romaji || '?', cover: m.coverImage?.medium, url: m.siteUrl || `https://anilist.co/anime/${m.id}`,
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
  const d = await gql(`query($q:String){ Page(page:1, perPage:12){ media(search:$q, type:ANIME, isAdult:false, sort:POPULARITY_DESC){ ${FIELDS} } } }`, { q });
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
export interface FollowUpdate { id: number; title: string; upcoming: Sequel[]; airing: Sequel[]; ownStatus?: string; ownWhen?: string }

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

/** Für jede gefolgte Serie: angekündigte (oder schon laufende) Fortsetzungen – über bis zu 4 Glieder der Fortsetzungs-Kette. */
export async function followUpdates(ids: number[]): Promise<FollowUpdate[]> {
  if (!ids.length) return [];
  const byId = new Map<number, any>();
  let todo = [...ids];
  for (let depth = 0; depth < 4 && todo.length; depth++) {
    const d = await gql(`query($ids:[Int]){ Page(page:1, perPage:50){ media(id_in:$ids, type:ANIME){ ${REL}
      relations { edges { relationType node { ${REL} type } } } } } }`, { ids: todo.slice(0, 50) });
    const list: any[] = d?.Page?.media || [];
    list.forEach((m) => byId.set(m.id, m));
    todo = [...new Set(list.flatMap((m) => (m.relations?.edges || [])
      .filter((e: any) => e.relationType === 'SEQUEL' && e.node?.type === 'ANIME' && e.node.status !== 'CANCELLED')
      .map((e: any) => e.node.id as number)))].filter((id) => !byId.has(id));
  }
  return ids.map((id) => {
    const root = byId.get(id);
    const upcoming: Sequel[] = []; const airing: Sequel[] = [];
    const seen = new Set<number>([id]);
    const walk = (m: any) => {
      for (const e of m?.relations?.edges || []) {
        if (e.relationType !== 'SEQUEL' || e.node?.type !== 'ANIME' || seen.has(e.node.id) || e.node.status === 'CANCELLED') continue;
        seen.add(e.node.id);
        if (e.node.status === 'NOT_YET_RELEASED') upcoming.push(toSequel(e.node));
        else if (e.node.status === 'RELEASING' && !ids.includes(e.node.id)) airing.push(toSequel(e.node));
        walk(byId.get(e.node.id));
      }
    };
    walk(root);
    upcoming.sort((a, b) => a.sort.localeCompare(b.sort));
    const own = root && root.status === 'NOT_YET_RELEASED' ? planText(root).when : undefined;
    return { id, title: root ? (root.title?.english || root.title?.romaji) : String(id), upcoming, airing, ownStatus: root?.status, ownWhen: own };
  });
}
