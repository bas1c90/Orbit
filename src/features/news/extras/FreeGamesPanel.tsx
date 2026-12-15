import { Icon } from '@/components/ui/Icon';
import { useRemote } from '@/lib/remote';
import { epicFreeGames } from '@/lib/freegames';
import { Panel, SourceNote } from './common';

const fmt = (s?: string) => (s ? new Date(s).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' }) + ', ' + new Date(s).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : '');

/** Gratis-Spiele bei Epic: aktuell + demnächst */
export function FreeGames({ compact }: { compact?: boolean }) {
  const r = useRemote('games.epic', epicFreeGames, 60);
  const list = (r.data || []).filter((g) => !compact || g.now);
  if (compact && !list.length) return null;
  return (
    <Panel icon="Gift" color="text-ios-green" title="Gratis-Spiele bei Epic" footer={<SourceNote source="Epic Games Store" at={r.at} error={r.error} loading={r.loading} />}>
      {!r.data ? <div className="card p-4 text-[14px] text-label3">{r.error ? `Epic nicht erreichbar: ${r.error}` : 'Lade …'}</div>
        : !list.length ? <div className="card p-4 text-[14px] text-label3">Gerade keine Gratis-Spiele angekündigt.</div>
        : (
          <div className={compact ? 'grid gap-2.5' : 'grid gap-2.5 sm:grid-cols-2'}>
            {list.map((g) => (
              <a key={g.id} href={g.url} target="_blank" rel="noopener noreferrer" className="card tap flex items-center gap-3 overflow-hidden p-2.5">
                {g.image ? <img src={g.image} alt="" loading="lazy" className="h-[54px] w-[96px] shrink-0 rounded-md object-cover" /> : <span className="grid h-[54px] w-[96px] shrink-0 place-items-center rounded-md bg-fill/20"><Icon name="Gamepad2" size={22} /></span>}
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-[15px] font-semibold leading-tight">{g.title}</span>
                  <span className={g.now ? 'text-[13px] font-medium text-ios-green' : 'text-[13px] text-label3'}>{g.now ? `Gratis bis ${fmt(g.until)}` : `Ab ${fmt(g.from)}`}</span>
                </span>
                <Icon name="ExternalLink" size={15} className="shrink-0 text-label3" />
              </a>
            ))}
          </div>
        )}
    </Panel>
  );
}
