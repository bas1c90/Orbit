import { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { Icon } from '@/components/ui/Icon';
import { Sheet } from '@/components/ui/Sheet';
import { Button, List } from '@/components/ui/primitives';
import { useFeedback } from '@/components/ui/feedback';
import { setSettings, useSettings } from '@/lib/settings';
import { useRemote } from '@/lib/remote';
import { FORMAT_DE, airingFor, airingPopular, currentSeason, franchiseKey, franchiseName, groupFranchises, nextSeason, resolveFranchises, SEASON_DE, searchAnime, seasonPopular, STATUS_DE, type AnimeMedia, type Airing, type FranchiseGroup } from '@/lib/anime';
import { Panel, SourceNote, TextButton, whenLabel } from './common';

const sec = (ms: number) => Math.floor(ms / 1000);
const dayKey = (t: number) => new Date(t * 1000).toDateString();

function Cover({ m, size = 44 }: { m: AnimeMedia; size?: number }) {
  return m.cover ? <img src={m.cover} alt="" loading="lazy" className="shrink-0 rounded-md object-cover" style={{ width: size, height: size * 1.4 }} />
    : <span className="grid shrink-0 place-items-center rounded-md bg-fill/20" style={{ width: size, height: size * 1.4 }}><Icon name="Tv" size={18} className="text-label3" /></span>;
}

type Followable = { id: number; title: string; romaji?: string; ids?: number[] };

function useFollow() {
  const { animeFollow } = useSettings();
  const { toast } = useFeedback();
  // Eine Serie = alle Staffeln/Filme: Abgleich über den Grundtitel (z. B. „Jujutsu Kaisen“)
  const keysOf = (m: Followable) => [m.title, m.romaji].filter(Boolean).map((t) => franchiseKey(t as string));
  const match = (m: Followable) => { const ks = keysOf(m); return (a: { id: number; title: string }) => a.id === m.id || !!m.ids?.includes(a.id) || ks.includes(franchiseKey(a.title)); };
  const follows = (m: Followable) => animeFollow.some(match(m));
  const toggle = (m: Followable) => {
    if (follows(m)) setSettings({ animeFollow: animeFollow.filter((a) => !match(m)(a)) });
    else { const title = franchiseName(m.title); setSettings({ animeFollow: [...animeFollow, { id: m.id, title }] }); toast(`Du folgst „${title}“`, { icon: 'Star' }); }
  };
  return { animeFollow, follows, toggle };
}

/** Gefolgte Serien inkl. aller Staffeln/Filme; fasst doppelt gefolgte Staffeln einmalig zusammen. */
function useFranchises() {
  const { animeFollow } = useSettings();
  const ids = animeFollow.map((a) => a.id);
  const r = useRemote('anime.fr.' + ids.join(','), () => resolveFranchises(ids), 360, ids.length > 0);
  useEffect(() => {
    if (!r.data) return;
    const kept: typeof animeFollow = []; const covered = new Set<number>();
    for (const a of animeFollow) {
      const f = r.data.find((x) => x.anchor === a.id);
      if (covered.has(a.id) || (f && f.members.some((m) => covered.has(m.id)))) continue;
      covered.add(a.id); f?.members.forEach((m) => covered.add(m.id));
      kept.push({ id: a.id, title: f?.name || a.title });
    }
    if (kept.length !== animeFollow.length || kept.some((k, i) => k.title !== animeFollow[i].title)) setSettings({ animeFollow: kept });
  }, [r.data]); // eslint-disable-line react-hooks/exhaustive-deps
  return r;
}

function FollowBtn({ m }: { m: Followable }) {
  const { follows, toggle } = useFollow();
  const on = follows(m);
  return (
    <button type="button" onClick={(e) => { e.stopPropagation(); toggle(m); }} aria-pressed={on}
      className={clsx('tap h-7 shrink-0 rounded-full px-2.5 text-[13px] font-semibold', on ? 'bg-fill/20 text-label2' : 'bg-accent/15 text-accent')}>
      {on ? 'Folge ich' : 'Folgen'}
    </button>
  );
}

function EpisodeRow({ a, follow }: { a: Airing; follow?: boolean }) {
  const d = new Date(a.at * 1000);
  const past = d.getTime() < Date.now();
  return (
    <li className="flex items-center gap-3 px-4 py-2">
      <Cover m={a.media} size={34} />
      <a href={a.media.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold">{a.media.title}</span>
        <span className="block text-[13px] text-label2">
          Folge {a.episode}{a.media.episodes ? ` von ${a.media.episodes}` : ''} · <span className={past ? 'text-ios-green' : ''}>{past ? 'erschienen ' : ''}{d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr</span>
        </span>
      </a>
      {a.media.crunchyroll && <a href={a.media.crunchyroll} target="_blank" rel="noopener noreferrer" className="tap shrink-0 rounded-full bg-ios-orange/15 px-2 py-0.5 text-[11px] font-semibold text-ios-orange">Crunchyroll</a>}
      {follow && <FollowBtn m={a.media} />}
    </li>
  );
}

function ByDay({ list, follow }: { list: Airing[]; follow?: boolean }) {
  const groups = useMemo(() => {
    const m = new Map<string, Airing[]>();
    list.forEach((a) => { const k = dayKey(a.at); m.set(k, [...(m.get(k) || []), a]); });
    return [...m.values()];
  }, [list]);
  return (
    <div className="space-y-3">
      {groups.map((g) => (
        <div key={dayKey(g[0].at)} className="card overflow-hidden">
          <p className="px-4 pb-0.5 pt-2.5 text-[13px] font-semibold uppercase tracking-wide text-label3">{whenLabel(new Date(g[0].at * 1000), false)}</p>
          <ul className="divide-y divide-sep/20 dark:divide-sep/40">{g.map((a) => <EpisodeRow key={`${a.media.id}-${a.episode}`} a={a} follow={follow} />)}</ul>
        </div>
      ))}
    </div>
  );
}

/** Neue Folgen deiner Serien (bzw. beliebte Serien dieser Woche, solange du noch keiner folgst) */
export function AnimeEpisodes({ compact, onManage }: { compact?: boolean; onManage: () => void }) {
  const { animeFollow } = useSettings();
  const fr = useFranchises();
  const anchors = animeFollow.map((a) => a.id);
  // alle Staffeln der gefolgten Serien, damit eine neue Staffel automatisch mitkommt
  const ids = fr.data ? [...new Set(fr.data.flatMap((f) => f.members.filter((m) => m.status !== 'FINISHED' || m.sort >= `${new Date().getFullYear() - 1}`).map((m) => m.id)).concat(anchors))].sort((a, b) => a - b) : anchors;
  const now = Date.now();
  const from = sec(new Date(new Date(now - 2 * 86400000).setHours(0, 0, 0, 0)).getTime());
  const to = sec(now + 7 * 86400000);
  const mine = useRemote('anime.air.' + ids.join(','), () => airingFor(ids, from, to), 30, ids.length > 0);
  const pop = useRemote('anime.pop', async () => {
    const l = await airingPopular(sec(now), sec(now + 7 * 86400000));
    const seen = new Set<number>();
    return l.sort((a, b) => (b.media.popularity || 0) - (a.media.popularity || 0)).filter((a) => !seen.has(a.media.id) && !!seen.add(a.media.id)).slice(0, 10).sort((a, b) => a.at - b.at);
  }, 60, !compact && ids.length === 0);
  if (compact) {
    if (!ids.length) return null;
    const next = (mine.data || []).filter((a) => a.at * 1000 > now - 12 * 3600000).slice(0, 4);
    return (
      <Panel icon="Tv" color="text-ios-purple" title="Neue Folgen" action={<TextButton onClick={onManage}>Serien</TextButton>} footer={<SourceNote source="AniList" at={mine.at} error={mine.error} loading={mine.loading} />}>
        {!next.length ? <div className="card p-4 text-[14px] text-label3">{mine.data ? 'Diese Woche keine neuen Folgen deiner Serien.' : 'Lade …'}</div>
          : <ul className="card divide-y divide-sep/20 overflow-hidden dark:divide-sep/40">{next.map((a) => (
            <li key={`${a.media.id}-${a.episode}`} className="flex items-center gap-3 px-4 py-2">
              <Cover m={a.media} size={26} />
              <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-medium">{a.media.title}</span><span className="text-[13px] text-label2">Folge {a.episode} · {whenLabel(new Date(a.at * 1000))}</span></span>
            </li>
          ))}</ul>}
      </Panel>
    );
  }
  const r = ids.length ? mine : pop;
  return (
    <Panel icon="Tv" color="text-ios-purple" title={ids.length ? 'Neue Folgen deiner Serien' : 'Diese Woche neu (beliebt)'} action={<TextButton onClick={onManage}>{ids.length ? `Serien (${animeFollow.length})` : 'Serien folgen'}</TextButton>}
      footer={<SourceNote source="AniList · Uhrzeit = Erstausstrahlung in Japan, Simulcasts folgen meist kurz danach" at={r.at} error={r.error} loading={r.loading} />}>
      {!ids.length && <p className="mb-2 px-1 text-[13px] text-label2">Folge Serien, dann siehst du hier nur noch deren neue Folgen.</p>}
      {!r.data ? <div className="card p-4 text-[14px] text-label3">{r.error ? `AniList nicht erreichbar: ${r.error}` : 'Lade Folgen …'}</div>
        : !r.data.length ? <div className="card p-4 text-[14px] text-label3">Zwischen vorgestern und nächster Woche keine Folgen.</div>
        : <ByDay list={r.data} follow={!ids.length} />}
    </Panel>
  );
}

/** Ankündigungen zu deinen Serien: neue Staffeln/Filme mit (grobem) Termin */
export function AnimeAnnouncements({ compact, onManage }: { compact?: boolean; onManage: () => void }) {
  const { animeFollow } = useSettings();
  const r = useFranchises();
  if (!animeFollow.length) return null;
  const rows = (r.data || []).map((f) => ({
    id: f.anchor, title: f.name,
    airing: f.members.filter((m) => m.status === 'RELEASING'),
    upcoming: f.members.filter((m) => m.status === 'NOT_YET_RELEASED'),
  })).sort((a, b) => {
    const k = (x: typeof a) => (x.upcoming.length ? '0' + x.upcoming[0].sort : x.airing.length ? '1' : '9');
    return k(a).localeCompare(k(b));
  });
  const shown = compact ? rows.filter((x) => x.upcoming.length).slice(0, 3) : rows;
  if (compact && !shown.length) return null;
  return (
    <Panel icon="Megaphone" color="text-ios-pink" title="Ankündigungen deiner Serien" action={compact ? undefined : <TextButton onClick={onManage}>Serien</TextButton>}
      footer={<SourceNote source="AniList · alle Staffeln, Filme & Specials je Serie · Termine so genau, wie bisher angekündigt" at={r.at} error={r.error} loading={r.loading} />}>
      {!r.data ? <div className="card p-4 text-[14px] text-label3">{r.error ? `AniList nicht erreichbar: ${r.error}` : 'Suche nach Ankündigungen …'}</div> : (
        <ul className="card divide-y divide-sep/20 overflow-hidden dark:divide-sep/40">
          {shown.map((x) => (
            <li key={x.id} className="px-4 py-2.5">
              <p className="truncate text-[16px] font-semibold">{x.title}</p>
              {x.airing.map((q) => (
                <a key={q.id} href={q.url} target="_blank" rel="noopener noreferrer" className="mt-0.5 flex items-center gap-1.5 text-[14px]">
                  <Icon name="Play" size={14} className="shrink-0 text-ios-green" />
                  <span className="min-w-0 flex-1 truncate"><span className="font-medium text-ios-green">Läuft gerade:</span> <span className="text-label2">{q.title}</span></span>
                </a>
              ))}
              {x.upcoming.map((q) => (
                <a key={q.id} href={q.url} target="_blank" rel="noopener noreferrer" className="mt-0.5 flex items-center gap-1.5 text-[14px] text-label2">
                  <Icon name="Sparkles" size={14} className="shrink-0 text-ios-pink" />
                  <span className="min-w-0 flex-1 truncate"><span className="font-medium text-label">{FORMAT_DE[q.format || ''] || 'Fortsetzung'} angekündigt</span> · {q.when} · {q.title}</span>
                </a>
              ))}
              {!x.airing.length && !x.upcoming.length && <p className="text-[14px] text-label3">Noch nichts Neues angekündigt</p>}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/** Angekündigte Serien/Staffeln der nächsten Season */
export function AnimeSeason() {
  const n = nextSeason();
  const r = useRemote(`anime.season.${n.season}.${n.year}`, () => seasonPopular(n.season, n.year, 14), 360);
  return (
    <Panel icon="Sparkles" color="text-ios-pink" title={`Neue Staffeln & Serien · ${SEASON_DE[n.season]} ${n.year}`} footer={<SourceNote source="AniList · beliebteste Ankündigungen" at={r.at} error={r.error} loading={r.loading} />}>
      {!r.data ? <div className="card p-4 text-[14px] text-label3">{r.error ? `AniList nicht erreichbar: ${r.error}` : 'Lade …'}</div> : (
        <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1 scrollbar-none md:mx-0 md:px-0">
          {r.data.map((m) => (
            <a key={m.id} href={m.url} target="_blank" rel="noopener noreferrer" className="tap w-[112px] shrink-0">
              {m.cover ? <img src={m.cover} alt="" loading="lazy" className="h-[156px] w-[112px] rounded-[10px] object-cover" /> : <span className="grid h-[156px] w-[112px] place-items-center rounded-[10px] bg-fill/20"><Icon name="Tv" size={24} /></span>}
              <span className="mt-1 line-clamp-2 text-[13px] font-medium leading-tight">{m.title}</span>
              <span className="block text-[12px] text-label3">{m.start ? `ab ${m.start.split('-').reverse().join('.')}` : STATUS_DE[m.status || ''] || ''}</span>
            </a>
          ))}
        </div>
      )}
    </Panel>
  );
}

const COUNT_DE: Record<string, [string, string]> = { TV: ['Staffel', 'Staffeln'], MOVIE: ['Film', 'Filme'], ONA: ['Web-Staffel', 'Web-Staffeln'], OVA: ['OVA', 'OVAs'], SPECIAL: ['Special', 'Specials'], TV_SHORT: ['Kurzserie', 'Kurzserien'] };

function GroupRow({ g }: { g: FranchiseGroup }) {
  const top = [...g.items].sort((a, b) => (b.popularity || 0) - (a.popularity || 0))[0];
  const counts = new Map<string, number>();
  g.items.forEach((m) => counts.set(m.format || '', (counts.get(m.format || '') || 0) + 1));
  const parts = [...counts.entries()].filter(([f]) => COUNT_DE[f]).map(([f, n]) => (f === 'TV' && n === 1 ? 'Serie' : `${n} ${COUNT_DE[f][n === 1 ? 0 : 1]}`));
  const live = g.items.find((m) => m.status === 'RELEASING');
  const soon = g.items.find((m) => m.status === 'NOT_YET_RELEASED');
  const years = g.items.map((m) => m.start?.slice(0, 4) || m.season?.split(' ')[1]).filter(Boolean).sort();
  const info = [
    parts.join(' · '),
    years.length ? (years[0] === years[years.length - 1] ? years[0] : `${years[0]}–${years[years.length - 1]}`) : '',
    live ? (live.nextEpisode ? `läuft · Folge ${live.nextEpisode.episode} ${whenLabel(new Date(live.nextEpisode.at * 1000))}` : 'läuft') : soon ? 'Neues angekündigt' : '',
  ].filter(Boolean).join(' · ');
  return (
    <div className="flex items-center gap-3 px-4 py-2">
      <Cover m={top} size={32} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px]">{g.name}</span>
        <span className="block truncate text-[13px] text-label3">{info}</span>
      </span>
      <FollowBtn m={{ id: top.id, title: g.name, romaji: top.romaji, ids: g.items.map((m) => m.id) }} />
    </div>
  );
}

/** Serien suchen und folgen */
export function AnimeSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { animeFollow, toggle } = useFollow();
  const [q, setQ] = useState('');
  const [res, setRes] = useState<AnimeMedia[] | null>(null);
  const [err, setErr] = useState('');
  const c = currentSeason();
  const season = useRemote(`anime.season.${c.season}.${c.year}`, () => seasonPopular(c.season, c.year, 24), 360, open);
  useEffect(() => {
    if (!q.trim()) { setRes(null); setErr(''); return; }
    let off = false;
    const t = setTimeout(() => { searchAnime(q.trim()).then((r) => { if (!off) { setRes(r); setErr(''); } }).catch((e) => { if (!off) setErr((e as Error).message); }); }, 350);
    return () => { off = true; clearTimeout(t); };
  }, [q]);
  const list = useMemo(() => groupFranchises(res ?? season.data ?? []), [res, season.data]);
  return (
    <Sheet open={open} onClose={onClose} title="Anime folgen" right={<button className="tap text-[17px] font-semibold text-accent" onClick={onClose}>Fertig</button>}>
      {animeFollow.length > 0 && (
        <List header={`Du folgst (${animeFollow.length})`}>
          {animeFollow.map((a) => (
            <div key={a.id} className="flex items-center gap-3 px-4 py-2.5">
              <span className="min-w-0 flex-1 truncate text-[16px]">{a.title}</span>
              <button type="button" aria-label={`${a.title} nicht mehr folgen`} onClick={() => toggle({ id: a.id, title: a.title })} className="tap text-ios-red"><Icon name="MinusCircle" size={22} /></button>
            </div>
          ))}
        </List>
      )}
      <label className="mb-2 mt-2 flex h-10 items-center gap-2 rounded-[10px] bg-fill/15 px-3">
        <Icon name="Search" size={17} className="text-label3" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Jeden Anime suchen (z. B. Jujutsu Kaisen)" aria-label="Anime suchen" className="min-w-0 flex-1 bg-transparent text-[16px] outline-none" />
      </label>
      <List header={res ? 'Suchergebnisse' : `Beliebt diese Season · ${SEASON_DE[c.season]} ${c.year}`} footer="Daten: AniList · Staffeln, Filme und Specials einer Serie sind zusammengefasst – du folgst immer der ganzen Serie.">
        {(err || season.error) && <p className="px-4 py-3 text-[14px] text-ios-orange">{err || season.error}</p>}
        {!list.length && !err && <p className="px-4 py-3 text-[14px] text-label3">{res ? 'Nichts gefunden.' : 'Lade …'}</p>}
        {list.map((g) => <GroupRow key={g.key + g.items[0].id} g={g} />)}
      </List>
      <div className="h-2" />
      <Button variant="gray" block onClick={onClose}>Fertig</Button>
    </Sheet>
  );
}
