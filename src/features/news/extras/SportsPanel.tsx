import { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { Icon } from '@/components/ui/Icon';
import { Sheet } from '@/components/ui/Sheet';
import { Button, List, Toggle } from '@/components/ui/primitives';
import { useFeedback } from '@/components/ui/feedback';
import { setSettings, useSettings, type FavoriteTeam } from '@/lib/settings';
import { useRemote } from '@/lib/remote';
import { allResults, allSchedules, leagueById, leagueTeams, LEAGUES, outcome, type Game, type Side, type TeamInfo } from '@/lib/sports';
import { Panel, SourceNote, TextButton, whenLabel } from './common';

function Logo({ src, size = 22 }: { src?: string; size?: number }) {
  return src ? <img src={src} alt="" width={size} height={size} loading="lazy" className="shrink-0 object-contain" style={{ width: size, height: size }} />
    : <span className="grid shrink-0 place-items-center rounded-full bg-fill/20" style={{ width: size, height: size }}><Icon name="Shield" size={size * 0.6} className="text-label3" /></span>;
}

function TeamLine({ s, done }: { s: Side; done: boolean }) {
  const lost = done && !s.winner;
  return (
    <div className={clsx('flex min-w-0 items-center gap-2', lost && 'text-label2')}>
      <Logo src={s.logo} size={20} />
      {s.rank && <span className="text-[11px] font-semibold text-label3 tabular-nums">{s.rank}</span>}
      <span className={clsx('min-w-0 flex-1 truncate text-[15px]', s.winner && 'font-semibold')}>{s.name}</span>
      {s.score != null && <span className={clsx('text-[16px] tabular-nums', s.winner ? 'font-bold' : 'font-medium')}>{s.score}</span>}
    </div>
  );
}

function GameRow({ g }: { g: Game }) {
  const done = g.state === 'post';
  return (
    <div className="flex items-center gap-3 px-4 py-2">
      <div className="min-w-0 flex-1 space-y-1">
        {/* Fußball: Heim zuerst (wie in Deutschland üblich), US-Sport: Gast @ Heim */}
        {(leagueById(g.league)?.soccer ? [g.home, g.away] : [g.away, g.home]).map((x) => <TeamLine key={x.id + x.home} s={x} done={done} />)}
      </div>
      <div className={clsx('w-[64px] shrink-0 text-right text-[11px] leading-tight', g.state === 'in' ? 'font-semibold text-ios-red' : 'text-label3')}>
        {g.state === 'in' && <span className="mb-0.5 block">● Live</span>}
        {done ? whenLabel(new Date(g.date), false) : g.detail}
      </div>
    </div>
  );
}

const OUT = { W: { t: 'S', c: 'bg-ios-green' }, L: { t: 'N', c: 'bg-ios-red' }, D: { t: 'U', c: 'bg-ios-gray' } } as const;

function FavRow({ s, compact }: { s: Awaited<ReturnType<typeof allSchedules>>[number]; compact?: boolean }) {
  const l = leagueById(s.team.league);
  const id = s.team.id || s.info?.id;
  const opp = (g: Game) => (g.home.id === id ? { o: g.away, pre: 'vs.' } : { o: g.home, pre: '@' });
  const last = s.last; const res = last ? outcome(last, id) : undefined;
  const me = last ? (last.home.id === id ? last.home : last.away) : undefined;
  const lo = last ? opp(last) : undefined;
  const next = compact ? s.next.slice(0, 1) : s.next;
  return (
    <li className="flex gap-3 px-4 py-2.5">
      <Logo src={s.info?.logo} size={30} />
      <div className="min-w-0 flex-1">
        <p className="flex items-baseline gap-1.5"><span className="truncate text-[16px] font-semibold">{s.info?.name || s.team.name}</span><span className="shrink-0 text-[11px] font-medium text-label3">{l?.short}</span></p>
        {s.error && <p className="text-[13px] text-ios-orange">{s.error}</p>}
        {next.map((g) => {
          const { o, pre } = opp(g);
          return (
            <p key={g.id} className="flex items-center gap-1.5 text-[14px] text-label2">
              <Icon name="CalendarClock" size={13} className="shrink-0 text-accent" />
              <span className="min-w-0 truncate"><span className="font-medium text-label">{whenLabel(new Date(g.date))}</span> · {pre} {o.name}{!compact && g.broadcast ? ` · ${g.broadcast}` : ''}</span>
            </p>
          );
        })}
        {!s.error && !s.next.length && <p className="text-[13px] text-label3">Kein anstehendes Spiel im Spielplan (Saisonpause?)</p>}
        {last && lo && (
          <p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-label3">
            {res ? <span className={clsx('grid h-4 w-4 shrink-0 place-items-center rounded text-[10px] font-bold text-white', OUT[res].c)}>{OUT[res].t}</span> : <Icon name="History" size={13} className="shrink-0" />}
            <span className="min-w-0 truncate">{me?.score ?? '–'}:{lo.o.score ?? '–'} {lo.pre === '@' ? 'bei' : 'gegen'} {lo.o.name} · {whenLabel(new Date(last.date), false)}</span>
          </p>
        )}
      </div>
    </li>
  );
}

/** Lieblingsteams: nächste Spiele + letztes Ergebnis */
export function FavoriteTeams({ compact, onManage }: { compact?: boolean; onManage: () => void }) {
  const { favoriteTeams } = useSettings();
  const key = 'sports.fav2.' + favoriteTeams.map((t) => `${t.league}:${t.id || t.name}`).join('|');
  const r = useRemote(key, () => allSchedules(favoriteTeams), 15, favoriteTeams.length > 0);
  // Gefundene Team-IDs merken, damit beim nächsten Mal die Teamliste nicht mehr geladen werden muss
  useEffect(() => {
    if (!r.data) return;
    const ids = new Map(r.data.filter((s) => s.team.id).map((s) => [`${s.team.league}:${s.team.name}`, s.team.id!]));
    if (favoriteTeams.some((t) => !t.id && ids.has(`${t.league}:${t.name}`))) {
      setSettings({ favoriteTeams: favoriteTeams.map((t) => (t.id ? t : { ...t, id: ids.get(`${t.league}:${t.name}`) })) });
    }
  }, [r.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const list = useMemo(() => {
    const d = r.data || [];
    // Teams mit nächstem Spiel zuerst, nach Anstoß sortiert
    return [...d].sort((a, b) => (a.next[0]?.date || '9').localeCompare(b.next[0]?.date || '9'));
  }, [r.data]);
  const shown = compact ? list.filter((s) => s.next.length).slice(0, 4) : list;
  return (
    <Panel icon="Star" color="text-ios-yellow" title="Deine Teams" action={<TextButton onClick={onManage}>Teams</TextButton>}
      footer={<SourceNote source="ESPN" at={r.at} error={r.error} loading={r.loading} />}>
      {!favoriteTeams.length ? (
        <div className="card p-4 text-center text-[15px] text-label2">Noch keine Lieblingsteams. <button className="text-accent" onClick={onManage}>Teams hinzufügen</button></div>
      ) : !r.data ? (
        <div className="card p-4 text-[14px] text-label3">{r.error ? `Spielpläne nicht erreichbar: ${r.error}` : 'Lade Spielpläne …'}</div>
      ) : (
        <ul className={clsx('card divide-y divide-sep/20 overflow-hidden dark:divide-sep/40', !compact && 'lg:grid lg:grid-cols-2 lg:divide-y-0 lg:[&>li]:border-b lg:[&>li]:border-sep/20 dark:lg:[&>li]:border-sep/40')}>
          {shown.map((s) => <FavRow key={`${s.team.league}:${s.team.name}`} s={s} compact={compact} />)}
          {compact && !shown.length && <li className="px-4 py-3 text-[14px] text-label3">Keine anstehenden Spiele deiner Teams.</li>}
        </ul>
      )}
    </Panel>
  );
}

/** Ergebnisse der letzten Tage je Liga, Top-Teams zuerst */
export function LeagueResults({ onManage }: { onManage: () => void }) {
  const { sportsLeagues } = useSettings();
  const r = useRemote('sports.res2.' + sportsLeagues.join(','), () => allResults(sportsLeagues), 10, sportsLeagues.length > 0);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const leagues = (r.data || []).filter((x) => x.games.length || x.error);
  return (
    <Panel icon="Trophy" color="text-ios-orange" title="Ergebnisse" action={<TextButton onClick={onManage}>Ligen</TextButton>}
      footer={<SourceNote source="ESPN · Top-Teams zuerst (Tabellenbilanz bzw. Top-25-Ranking)" at={r.at} error={r.error} loading={r.loading} />}>
      {!r.data ? <div className="card p-4 text-[14px] text-label3">{r.error ? `Ergebnisse nicht erreichbar: ${r.error}` : 'Lade Ergebnisse …'}</div>
        : !leagues.length ? <div className="card p-4 text-[14px] text-label3">In den letzten Tagen keine Spiele in deinen Ligen.</div>
        : (
          <div className="grid gap-3 lg:grid-cols-2">
            {leagues.map((x) => {
              const l = leagueById(x.league)!;
              const all = open[x.league];
              const games = all ? x.games : x.games.slice(0, 4);
              return (
                <div key={x.league} className="card overflow-hidden">
                  <p className="flex items-center justify-between px-4 pb-1 pt-2.5 text-[13px] font-semibold uppercase tracking-wide text-label3">{l.label}<span className="font-normal normal-case">{x.games.length} {x.games.length === 1 ? 'Spiel' : 'Spiele'}</span></p>
                  {x.error && <p className="px-4 pb-2 text-[13px] text-ios-orange">Nicht erreichbar: {x.error}</p>}
                  <div className="divide-y divide-sep/20 dark:divide-sep/40">{games.map((g) => <GameRow key={g.id} g={g} />)}</div>
                  {x.games.length > 4 && (
                    <button type="button" onClick={() => setOpen((o) => ({ ...o, [x.league]: !all }))} className="row-tap w-full px-4 py-2 text-left text-[14px] text-accent hairline-t">
                      {all ? 'Weniger anzeigen' : `Alle ${x.games.length} Spiele`}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
    </Panel>
  );
}

/** Lieblingsteams und Ligen verwalten */
export function SportsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { favoriteTeams, sportsLeagues } = useSettings();
  const { toast } = useFeedback();
  const [league, setLeague] = useState('nfl');
  const [teams, setTeams] = useState<TeamInfo[] | null>(null);
  const [err, setErr] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    if (!open) return;
    let off = false; setTeams(null); setErr('');
    leagueTeams(leagueById(league)!).then((t) => { if (!off) setTeams(t); }).catch((e) => { if (!off) setErr((e as Error).message); });
    return () => { off = true; };
  }, [league, open]);
  const has = (t: TeamInfo) => favoriteTeams.some((f) => f.league === league && (f.id === t.id || f.name === t.name));
  const add = (t: TeamInfo) => {
    if (has(t)) return;
    setSettings({ favoriteTeams: [...favoriteTeams, { league, name: t.name, id: t.id }] });
    toast(`${t.name} hinzugefügt`, { icon: 'Star' });
  };
  const remove = (f: FavoriteTeam) => setSettings({ favoriteTeams: favoriteTeams.filter((x) => x !== f) });
  const filtered = (teams || []).filter((t) => !q || `${t.name} ${t.short}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <Sheet open={open} onClose={onClose} title="Sport" right={<button className="tap text-[17px] font-semibold text-accent" onClick={onClose}>Fertig</button>}>
      <List header="Deine Teams" footer="Von diesen Teams siehst du die kommenden Spiele und das letzte Ergebnis.">
        {favoriteTeams.length === 0 && <p className="px-4 py-3 text-[15px] text-label3">Noch keine Teams.</p>}
        {favoriteTeams.map((f) => (
          <div key={`${f.league}:${f.name}`} className="flex items-center gap-3 px-4 py-2.5">
            <span className="w-14 shrink-0 text-[12px] font-semibold text-label3">{leagueById(f.league)?.short}</span>
            <span className="min-w-0 flex-1 truncate text-[16px]">{f.name}</span>
            <button type="button" aria-label={`${f.name} entfernen`} onClick={() => remove(f)} className="tap text-ios-red"><Icon name="MinusCircle" size={22} /></button>
          </div>
        ))}
      </List>
      <List header="Team hinzufügen">
        <div className="flex gap-1.5 overflow-x-auto px-4 py-2.5 scrollbar-none">
          {LEAGUES.map((l) => (
            <button key={l.id} type="button" onClick={() => { setLeague(l.id); setQ(''); }} className={clsx('tap h-8 shrink-0 rounded-full px-3 text-[13px] font-medium', league === l.id ? 'bg-label text-bg' : 'bg-fill/15')}>{l.short}</button>
          ))}
        </div>
        <label className="mx-4 mb-2 flex h-10 items-center gap-2 rounded-[10px] bg-fill/15 px-3">
          <Icon name="Search" size={17} className="text-label3" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`${leagueById(league)?.label} durchsuchen`} aria-label="Team suchen" className="min-w-0 flex-1 bg-transparent text-[16px] outline-none" />
        </label>
        <div className="max-h-[300px] overflow-y-auto">
          {err && <p className="px-4 py-3 text-[14px] text-ios-orange">Teamliste nicht erreichbar: {err}</p>}
          {!teams && !err && <p className="px-4 py-3 text-[14px] text-label3">Lade Teams …</p>}
          {filtered.map((t) => (
            <button key={t.id} type="button" onClick={() => add(t)} disabled={has(t)} className="row-tap flex w-full items-center gap-3 px-4 py-2 text-left disabled:opacity-50">
              <Logo src={t.logo} size={24} />
              <span className="min-w-0 flex-1 truncate text-[16px]">{t.name}</span>
              <Icon name={has(t) ? 'Check' : 'PlusCircle'} size={20} className={has(t) ? 'text-ios-green' : 'text-accent'} />
            </button>
          ))}
        </div>
      </List>
      <List header="Ergebnisse aus diesen Ligen">
        {LEAGUES.map((l) => (
          <div key={l.id} className="flex items-center gap-3 px-4 py-2">
            <span className="flex-1 text-[16px]">{l.label}</span>
            <Toggle checked={sportsLeagues.includes(l.id)} label={l.label}
              onChange={(v) => setSettings({ sportsLeagues: v ? [...sportsLeagues, l.id] : sportsLeagues.filter((x) => x !== l.id) })} />
          </div>
        ))}
      </List>
      <div className="h-4" />
      <Button variant="gray" block onClick={onClose}>Fertig</Button>
    </Sheet>
  );
}
