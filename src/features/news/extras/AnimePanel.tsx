import { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { Icon } from '@/components/ui/Icon';
import { Sheet } from '@/components/ui/Sheet';
import { Button, List } from '@/components/ui/primitives';
import { useFeedback } from '@/components/ui/feedback';
import { setSettings, useSettings } from '@/lib/settings';
import { useRemote } from '@/lib/remote';
import { followUpdates, FORMAT_DE, airingFor, airingPopular, currentSeason, nextSeason, SEASON_DE, searchAnime, seasonPopular, STATUS_DE, type AnimeMedia, type Airing } from '@/lib/anime';
import { Panel, SourceNote, TextButton, whenLabel } from './common';

const sec = (ms: number) => Math.floor(ms / 1000);
const dayKey = (t: number) => new Date(t * 1000).toDateString();

function Cover({ m, size = 44 }: { m: AnimeMedia; size?: number }) {
  return m.cover ? <img src={m.cover} alt="" loading="lazy" className="shrink-0 rounded-md object-cover" style={{ width: size, height: size * 1.4 }} />
    : <span className="grid shrink-0 place-items-center rounded-md bg-fill/20" style={{ width: size, height: size * 1.4 }}><Icon name="Tv" size={18} className="text-label3" /></span>;
}

function useFollow() {
  const { animeFollow } = useSettings();
  const { toast } = useFeedback();
  const follows = (id: number) => animeFollow.some((a) => a.id === id);
  const toggle = (m: AnimeMedia) => {
    if (follows(m.id)) setSettings({ animeFollow: animeFollow.filter((a) => a.id !== m.id) });
    else { setSettings({ animeFollow: [...animeFollow, { id: m.id, title: m.title }] }); toast(`Du folgst „${m.title}“`, { icon: 'Star' }); }
  };
  return { animeFollow, follows, toggle };
}

function FollowBtn({ m }: { m: AnimeMedia }) {
  const { follows, toggle } = useFollow();
  const on = follows(m.id);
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
  const ids = animeFollow.map((a) => a.id);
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
    <Panel icon="Tv" color="text-ios-purple" title={ids.length ? 'Neue Folgen deiner Serien' : 'Diese Woche neu (beliebt)'} action={<TextButton onClick={onManage}>{ids.length ? `Serien (${ids.length})` : 'Serien folgen'}</TextButton>}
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
  const ids = animeFollow.map((a) => a.id);
  const r = useRemote('anime.ann.' + ids.join(','), () => followUpdates(ids), 360, ids.length > 0);
  if (!ids.length) return null;
  const rows = [...(r.data || [])].sort((a, b) => {
    const k = (x: typeof a) => (x.airing.length ? '0' : x.ownWhen ? '1' : x.upcoming.length ? '2' + x.upcoming[0].sort : '9');
    return k(a).localeCompare(k(b));
  });
  const shown = compact ? rows.filter((x) => x.airing.length || x.upcoming.length || x.ownWhen).slice(0, 3) : rows;
  if (compact && !shown.length) return null;
  return (
    <Panel icon="Megaphone" color="text-ios-pink" title="Ankündigungen deiner Serien" action={compact ? undefined : <TextButton onClick={onManage}>Serien</TextButton>}
      footer={<SourceNote source="AniList · Termine so genau, wie bisher angekündigt" at={r.at} error={r.error} loading={r.loading} />}>
      {!r.data ? <div className="card p-4 text-[14px] text-label3">{r.error ? `AniList nicht erreichbar: ${r.error}` : 'Suche nach Ankündigungen …'}</div> : (
        <ul className="card divide-y divide-sep/20 overflow-hidden dark:divide-sep/40">
          {shown.map((x) => (
            <li key={x.id} className="px-4 py-2.5">
              <p className="truncate text-[16px] font-semibold">{x.title}</p>
              {x.ownWhen && <p className="flex items-center gap-1.5 text-[14px] text-label2"><Icon name="CalendarClock" size={14} className="shrink-0 text-accent" />Startet {x.ownWhen}</p>}
              {x.airing.map((q) => (
                <div key={q.id} className="mt-0.5 flex items-center gap-2 text-[14px]">
                  <Icon name="Play" size={14} className="shrink-0 text-ios-green" />
                  <a href={q.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate"><span className="font-medium text-ios-green">Läuft schon:</span> {q.title}</a>
                  <FollowBtn m={{ id: q.id, title: q.title, url: q.url }} />
                </div>
              ))}
              {x.upcoming.map((q) => (
                <a key={q.id} href={q.url} target="_blank" rel="noopener noreferrer" className="mt-0.5 flex items-center gap-1.5 text-[14px] text-label2">
                  <Icon name="Sparkles" size={14} className="shrink-0 text-ios-pink" />
                  <span className="min-w-0 flex-1 truncate"><span className="font-medium text-label">{FORMAT_DE[q.format || ''] || 'Fortsetzung'} angekündigt</span> · {q.when}{q.title !== x.title ? ` · ${q.title}` : ''}</span>
                </a>
              ))}
              {!x.ownWhen && !x.airing.length && !x.upcoming.length && (
                <p className="text-[14px] text-label3">{x.ownStatus === 'RELEASING' ? 'Läuft gerade · noch keine Fortsetzung angekündigt' : 'Noch keine Fortsetzung angekündigt'}</p>
              )}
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
  const list = res ?? season.data ?? [];
  return (
    <Sheet open={open} onClose={onClose} title="Anime folgen" right={<button className="tap text-[17px] font-semibold text-accent" onClick={onClose}>Fertig</button>}>
      {animeFollow.length > 0 && (
        <List header={`Du folgst (${animeFollow.length})`}>
          {animeFollow.map((a) => (
            <div key={a.id} className="flex items-center gap-3 px-4 py-2.5">
              <span className="min-w-0 flex-1 truncate text-[16px]">{a.title}</span>
              <button type="button" aria-label={`${a.title} nicht mehr folgen`} onClick={() => toggle({ id: a.id, title: a.title, url: '' })} className="tap text-ios-red"><Icon name="MinusCircle" size={22} /></button>
            </div>
          ))}
        </List>
      )}
      <label className="mb-2 mt-2 flex h-10 items-center gap-2 rounded-[10px] bg-fill/15 px-3">
        <Icon name="Search" size={17} className="text-label3" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Jeden Anime suchen (z. B. Jujutsu Kaisen)" aria-label="Anime suchen" className="min-w-0 flex-1 bg-transparent text-[16px] outline-none" />
      </label>
      <List header={res ? 'Suchergebnisse' : `Beliebt diese Season · ${SEASON_DE[c.season]} ${c.year}`} footer="Daten: AniList">
        {(err || season.error) && <p className="px-4 py-3 text-[14px] text-ios-orange">{err || season.error}</p>}
        {!list.length && !err && <p className="px-4 py-3 text-[14px] text-label3">{res ? 'Nichts gefunden.' : 'Lade …'}</p>}
        {list.map((m) => (
          <div key={m.id} className="flex items-center gap-3 px-4 py-2">
            <Cover m={m} size={32} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[16px]">{m.title}</span>
              <span className="block truncate text-[13px] text-label3">{[m.season ? `${SEASON_DE[m.season.split(' ')[0]] || ''} ${m.season.split(' ')[1]}` : m.start?.slice(0, 4), STATUS_DE[m.status || ''], m.nextEpisode ? `Folge ${m.nextEpisode.episode}: ${whenLabel(new Date(m.nextEpisode.at * 1000))}` : '', m.crunchyroll ? 'Crunchyroll' : ''].filter(Boolean).join(' · ')}</span>
            </span>
            <FollowBtn m={m} />
          </div>
        ))}
      </List>
      <div className="h-2" />
      <Button variant="gray" block onClick={onClose}>Fertig</Button>
    </Sheet>
  );
}
