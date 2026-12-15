/**
 * Sport-Ergebnisse und Spielpläne aus der öffentlichen ESPN-Schnittstelle (site.api.espn.com).
 * Abruf direkt oder – falls der Browser blockiert – über den eigenen News-Proxy (10 Min. Cache).
 * Alle Werte stammen 1:1 aus den Antworten; fehlt etwas, wird es weggelassen.
 */
import { fetchJson, fetchJsonFirst } from '@/lib/fetchJson';
import type { FavoriteTeam } from '@/lib/settings';

export interface League { id: string; sport: string; league: string; label: string; short: string; soccer?: boolean; rankedOnly?: boolean; days: number; extra?: string }
export const LEAGUES: League[] = [
  { id: 'nfl', sport: 'football', league: 'nfl', label: 'NFL', short: 'NFL', days: 7 },
  { id: 'ncaaf', sport: 'football', league: 'college-football', label: 'College Football (Top 25)', short: 'NCAAF', rankedOnly: true, days: 7, extra: '&groups=80' },
  { id: 'bl1', sport: 'soccer', league: 'ger.1', label: 'Bundesliga', short: 'BL', soccer: true, days: 4 },
  { id: 'bl2', sport: 'soccer', league: 'ger.2', label: '2. Bundesliga', short: 'BL2', soccer: true, days: 4 },
  { id: 'cl', sport: 'soccer', league: 'uefa.champions', label: 'Champions League', short: 'CL', soccer: true, days: 7 },
  { id: 'pl', sport: 'soccer', league: 'eng.1', label: 'Premier League', short: 'PL', soccer: true, days: 4 },
  { id: 'laliga', sport: 'soccer', league: 'esp.1', label: 'La Liga', short: 'LaLiga', soccer: true, days: 4 },
  { id: 'seriea', sport: 'soccer', league: 'ita.1', label: 'Serie A', short: 'Serie A', soccer: true, days: 4 },
  { id: 'ligue1', sport: 'soccer', league: 'fra.1', label: 'Ligue 1', short: 'Ligue 1', soccer: true, days: 4 },
  { id: 'nba', sport: 'basketball', league: 'nba', label: 'NBA', short: 'NBA', days: 2 },
  { id: 'nhl', sport: 'hockey', league: 'nhl', label: 'NHL', short: 'NHL', days: 2 },
  { id: 'mlb', sport: 'baseball', league: 'mlb', label: 'MLB', short: 'MLB', days: 2 },
];
export const leagueById = (id: string) => LEAGUES.find((l) => l.id === id);

export interface Side { id: string; name: string; short: string; logo?: string; score?: string; winner?: boolean; rank?: number; record?: string; home: boolean }
export interface Game { id: string; league: string; date: string; state: 'pre' | 'in' | 'post'; detail: string; home: Side; away: Side; venue?: string; broadcast?: string; note?: string }

const BASE = 'https://site.api.espn.com/apis/site/v2/sports';
const ymd = (d: Date) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;

const getJson = (url: string): Promise<any> => fetchJson(url); // eslint-disable-line @typescript-eslint/no-explicit-any

/* eslint-disable @typescript-eslint/no-explicit-any */
function side(c: any): Side {
  const t = c?.team || {};
  const sc = c?.score;
  const score = sc == null ? undefined : typeof sc === 'object' ? (sc.displayValue ?? (sc.value != null ? String(sc.value) : undefined)) : String(sc);
  const rec = c?.records?.[0]?.summary ?? c?.record?.[0]?.displayValue ?? c?.record?.[0]?.summary;
  const rank = c?.curatedRank?.current;
  return {
    id: String(t.id ?? ''), name: t.displayName || t.name || t.shortDisplayName || '?', short: t.abbreviation || t.shortDisplayName || t.displayName || '?',
    logo: t.logo || t.logos?.[0]?.href, score, winner: c?.winner === true, rank: typeof rank === 'number' && rank > 0 && rank <= 25 ? rank : undefined,
    record: rec, home: c?.homeAway === 'home',
  };
}

function game(e: any, league: string): Game | null {
  const comp = e?.competitions?.[0];
  const cs: any[] = comp?.competitors || [];
  if (cs.length < 2) return null;
  const s = cs.map(side);
  const home = s.find((x) => x.home) || s[0];
  const away = s.find((x) => x !== home) || s[1];
  const st = e?.status?.type || comp?.status?.type || {};
  const state: Game['state'] = st.state === 'post' || st.completed ? 'post' : st.state === 'in' ? 'in' : 'pre';
  return {
    id: String(e.id ?? comp?.id), league, date: e.date || comp?.date, state,
    detail: st.shortDetail || st.detail || st.description || '',
    home, away, venue: comp?.venue?.fullName,
    broadcast: comp?.broadcasts?.[0]?.names?.[0] || comp?.geoBroadcasts?.[0]?.media?.shortName,
    note: comp?.notes?.[0]?.headline,
  };
}

/** Siegquote aus „W-L(-T)“ bzw. Fußball „S-U-N“ – nur für die Sortierung „Top-Teams zuerst“. */
function strength(s: Side, soccer?: boolean) {
  if (s.rank) return 1 + (26 - s.rank) / 25;
  const n = (s.record || '').split('-').map((x) => parseInt(x, 10));
  if (n.length < 2 || n.some(isNaN)) return 0;
  const games = n.reduce((a, b) => a + b, 0) || 1;
  return soccer ? (3 * n[0] + (n[1] ?? 0)) / (3 * games) : n[0] / games;
}

export interface LeagueResults { league: string; games: Game[]; error?: string }

/** Letzte Ergebnisse einer Liga (beendete und laufende Spiele), stärkste Paarungen zuerst. */
export async function leagueResults(l: League): Promise<Game[]> {
  const to = new Date(); const from = new Date(Date.now() - l.days * 86400000);
  const base = `${BASE}/${l.sport}/${l.league}/scoreboard`;
  // Zeitraum; falls abgelehnt: ohne limit, dann nur „gestern“, dann der Standard-Spieltag
  const j = await fetchJsonFirst([
    `${base}?dates=${ymd(from)}-${ymd(to)}${l.extra || ''}`,
    `${base}?dates=${ymd(from)}-${ymd(to)}&limit=200${l.extra || ''}`,
    `${base}?dates=${ymd(new Date(Date.now() - 86400000))}${l.extra || ''}`,
    `${base}${l.extra ? '?' + l.extra.slice(1) : ''}`,
  ]);
  let games = ((j?.events || []) as any[]).map((e) => game(e, l.id)).filter((g): g is Game => !!g && g.state !== 'pre');
  if (l.rankedOnly) games = games.filter((g) => g.home.rank || g.away.rank);
  const sc = (g: Game) => strength(g.home, l.soccer) + strength(g.away, l.soccer);
  return games.sort((a, b) => (b.state === 'in' ? 1 : 0) - (a.state === 'in' ? 1 : 0) || sc(b) - sc(a) || b.date.localeCompare(a.date));
}

export async function allResults(ids: string[]): Promise<LeagueResults[]> {
  const ls = LEAGUES.filter((l) => ids.includes(l.id));
  const res = await Promise.allSettled(ls.map((l) => leagueResults(l)));
  return ls.map((l, i) => {
    const r = res[i];
    return r.status === 'fulfilled' ? { league: l.id, games: r.value } : { league: l.id, games: [], error: (r.reason as Error)?.message || 'Fehler' };
  });
}

export interface TeamInfo { id: string; name: string; short: string; logo?: string }

/** Alle Teams einer Liga (für die Auswahl von Lieblingsteams). */
export async function leagueTeams(l: League): Promise<TeamInfo[]> {
  const g = l.id === 'ncaaf' ? '&groups=80' : '';
  const j = await fetchJsonFirst([`${BASE}/${l.sport}/${l.league}/teams?limit=1000${g}`, `${BASE}/${l.sport}/${l.league}/teams${g ? '?' + g.slice(1) : ''}`]);
  const raw: any[] = j?.sports?.[0]?.leagues?.[0]?.teams || j?.teams || [];
  return raw.map((x) => x.team || x).map((t) => ({ id: String(t.id), name: t.displayName || t.name, short: t.abbreviation || t.shortDisplayName || '', logo: t.logos?.[0]?.href || t.logo }))
    .filter((t) => t.id && t.name).sort((a, b) => a.name.localeCompare(b.name, 'de'));
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
export function matchTeam(teams: TeamInfo[], name: string) {
  const n = norm(name);
  return teams.find((t) => norm(t.name) === n) || teams.find((t) => norm(t.name).includes(n) || n.includes(norm(t.name)));
}

export interface TeamSchedule { team: FavoriteTeam; info?: TeamInfo; next: Game[]; last?: Game; error?: string }

/** Kommende Spiele + letztes Ergebnis eines Lieblingsteams. Gibt die ermittelte Team-ID zurück. */
export async function teamSchedule(t: FavoriteTeam): Promise<TeamSchedule> {
  const l = leagueById(t.league);
  if (!l) return { team: t, next: [], error: 'Unbekannte Liga' };
  let id = t.id; let info: TeamInfo | undefined;
  if (!id) {
    const m = matchTeam(await leagueTeams(l), t.name);
    if (!m) return { team: t, next: [], error: 'Team nicht gefunden' };
    id = m.id; info = m;
  }
  const urls = [`${BASE}/${l.sport}/${l.league}/teams/${id}/schedule`];
  if (l.soccer) urls.push(`${BASE}/${l.sport}/${l.league}/teams/${id}/schedule?fixture=true`);
  const js = await Promise.allSettled(urls.map(getJson));
  const events = js.flatMap((r) => (r.status === 'fulfilled' ? (r.value?.events || []) : []));
  if (js.every((r) => r.status === 'rejected')) throw new Error('Spielplan nicht erreichbar');
  const tj = js.find((r) => r.status === 'fulfilled') as PromiseFulfilledResult<any> | undefined;
  const tt = tj?.value?.team;
  if (!info && tt) info = { id: String(tt.id ?? id), name: tt.displayName || t.name, short: tt.abbreviation || '', logo: tt.logo || tt.logos?.[0]?.href };
  const seen = new Set<string>();
  const games = events.map((e: any) => game(e, l.id)).filter((g): g is Game => !!g && !seen.has(g.id) && !!seen.add(g.id)).sort((a, b) => a.date.localeCompare(b.date));
  const now = Date.now();
  const next = games.filter((g) => g.state !== 'post' && new Date(g.date).getTime() > now - 4 * 3600000).slice(0, 3);
  const last = [...games].reverse().find((g) => g.state === 'post');
  return { team: { ...t, id }, info, next, last };
}

export async function allSchedules(teams: FavoriteTeam[]): Promise<TeamSchedule[]> {
  const res = await Promise.allSettled(teams.map(teamSchedule));
  return teams.map((t, i) => { const r = res[i]; return r.status === 'fulfilled' ? r.value : { team: t, next: [], error: (r.reason as Error)?.message || 'Fehler' }; });
}

/** Aus Sicht eines Teams: Sieg/Niederlage/Remis */
export function outcome(g: Game, teamId?: string): 'W' | 'L' | 'D' | undefined {
  if (g.state !== 'post' || !teamId) return undefined;
  const me = g.home.id === teamId ? g.home : g.away.id === teamId ? g.away : undefined;
  const other = me === g.home ? g.away : g.home;
  if (!me) return undefined;
  if (me.winner) return 'W';
  if (other.winner) return 'L';
  if (me.score != null && me.score === other.score) return 'D';
  return undefined;
}
