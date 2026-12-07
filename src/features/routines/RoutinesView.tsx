import { useState } from 'react';
import clsx from 'clsx';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db/db';
import { Button, EmptyState, Segmented } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/Icon';
import { useEditors } from '@/features/editors/EditorContext';
import { toggleRoutine } from '@/db/repo';
import { bestStreak, completionRate, currentStreak, isDueOn, weekCount } from '@/lib/routines';
import { addDays, parseDate, startOfWeek, toISODate, today, WEEKDAYS_SHORT } from '@/lib/date';
import { ROUTINE_CATEGORY, tone } from '@/lib/meta';
import type { Routine } from '@/types';

export function RoutineCheck({ r, date = today(), size = 44 }: { r: Routine; date?: string; size?: number }) {
  const done = r.completions.includes(date);
  return (
    <button type="button" aria-pressed={done} aria-label={`${r.title} ${done ? 'nicht erledigt' : 'erledigt'}`} onClick={(e) => { e.stopPropagation(); toggleRoutine(r, date); if (!done) navigator.vibrate?.(10); }}
      style={{ width: size, height: size }}
      className={clsx('tap grid shrink-0 place-items-center rounded-full transition-colors', done ? `${tone(r.color).bg} text-white` : `${tone(r.color).soft} ${tone(r.color).text}`)}>
      <Icon name={done ? 'Check' : r.icon} size={size * 0.5} strokeWidth={done ? 3 : 2} />
    </button>
  );
}

function Heatmap({ r }: { r: Routine }) {
  const weeks = 17;
  const start = addDays(startOfWeek(new Date()), -(weeks - 1) * 7);
  const set = new Set(r.completions);
  const t = today();
  return (
    <div className="flex gap-[3px] overflow-hidden" aria-label="Verlauf der letzten Wochen">
      {Array.from({ length: weeks }, (_, w) => (
        <div key={w} className="flex flex-col gap-[3px]">
          {Array.from({ length: 7 }, (_, d) => {
            const day = addDays(start, w * 7 + d);
            const iso = toISODate(day);
            const done = set.has(iso);
            const due = r.frequency === 'weekly' || r.weekdays.includes(day.getDay());
            return <span key={d} title={`${day.toLocaleDateString('de-DE')}${done ? ' ✓' : ''}`}
              className={clsx('h-[11px] w-[11px] rounded-[3px]', iso > t ? 'bg-transparent' : done ? tone(r.color).bg : due ? 'bg-fill/20' : 'bg-fill/[.07]')} />;
          })}
        </div>
      ))}
    </div>
  );
}

export function RoutinesView() {
  const [tab, setTab] = useState<'today' | 'all' | 'archive'>('today');
  const { openRoutine } = useEditors();
  const routines = useLiveQuery(() => db.routines.toArray(), [], undefined);
  if (!routines) return <div className="py-20 text-center text-label3">Lade …</div>;
  const t = today();
  const active = routines.filter((r) => !r.archived);
  const todays = active.filter((r) => !r.paused && (r.frequency === 'weekly' ? (weekCount(r) < r.timesPerWeek || r.completions.includes(t)) : isDueOn(r, t)));
  const doneCount = todays.filter((r) => r.completions.includes(t)).length;
  const ws = startOfWeek(new Date());
  const week = Array.from({ length: 7 }, (_, i) => toISODate(addDays(ws, i)));

  const list = tab === 'today' ? todays : tab === 'all' ? active : routines.filter((r) => r.archived);

  return (
    <div>
      <div className="mb-4 flex items-center gap-2">
        <Segmented className="flex-1 md:max-w-sm" value={tab} onChange={setTab}
          options={[{ value: 'today', label: 'Heute' }, { value: 'all', label: 'Alle' }, { value: 'archive', label: 'Archiv' }]} />
        <Button size="sm" className="hidden h-9 md:inline-flex" icon="Plus" onClick={() => openRoutine()}>Neu</Button>
      </div>
      {tab === 'today' && todays.length > 0 && (
        <div className="card mb-4 flex items-center gap-4 p-4">
          <div className="flex-1">
            <p className="text-[13px] font-medium uppercase tracking-wide text-label3">Heute</p>
            <p className="text-[28px] font-bold tabular-nums">{doneCount}<span className="text-label3">/{todays.length}</span></p>
          </div>
          <div className="flex gap-1">
            {week.map((d) => {
              const due = active.filter((r) => !r.paused && r.frequency === 'daily' && r.weekdays.includes(parseDate(d).getDay()));
              const done = due.filter((r) => r.completions.includes(d)).length;
              const pct = due.length ? done / due.length : 0;
              return (
                <div key={d} className="flex flex-col items-center gap-1">
                  <div className="relative h-12 w-4 overflow-hidden rounded-full bg-fill/20">
                    <div className="absolute inset-x-0 bottom-0 rounded-full bg-ios-green transition-all" style={{ height: `${d > t ? 0 : pct * 100}%` }} />
                  </div>
                  <span className={clsx('text-[10px]', d === t ? 'font-bold text-accent' : 'text-label3')}>{WEEKDAYS_SHORT[parseDate(d).getDay()]}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
      {list.length === 0 ? (
        <EmptyState icon="Repeat" title={tab === 'archive' ? 'Archiv ist leer' : tab === 'today' && active.length ? 'Heute keine Routinen fällig' : 'Noch keine Routinen'}
          text={tab === 'archive' ? undefined : 'Gewohnheiten wie Sport, Lernen oder Meditation aufbauen und Serien verfolgen.'}
          action={tab !== 'archive' && <Button icon="Plus" onClick={() => openRoutine()}>Routine erstellen</Button>} />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {list.map((r) => {
            const streak = currentStreak(r);
            return (
              <div key={r.id} className={clsx('card min-w-0 p-4', r.paused && 'opacity-60')}>
                <div className="flex items-center gap-3">
                  <RoutineCheck r={r} />
                  <button className="min-w-0 flex-1 text-left" onClick={() => openRoutine({ id: r.id })}>
                    <p className="truncate text-[17px] font-semibold">{r.title}</p>
                    <p className="truncate text-[13px] text-label3">
                      {ROUTINE_CATEGORY[r.category].label} · {r.frequency === 'weekly' ? `${weekCount(r)}/${r.timesPerWeek} diese Woche` : r.weekdays.length === 7 ? 'Täglich' : [1, 2, 3, 4, 5, 6, 0].filter((d) => r.weekdays.includes(d)).map((d) => WEEKDAYS_SHORT[d]).join(' ')}
                      {r.reminderTime ? ` · ${r.reminderTime}` : ''}{r.paused ? ' · Pausiert' : ''}
                    </p>
                  </button>
                  <div className="text-right">
                    <p className={clsx('flex items-center justify-end gap-1 text-[20px] font-bold tabular-nums', streak ? 'text-ios-orange' : 'text-label3')}><Icon name="Flame" size={18} />{streak}</p>
                    <p className="text-[11px] text-label3">{r.frequency === 'weekly' ? 'Wochen' : 'Tage'}</p>
                  </div>
                </div>
                {tab !== 'today' && (
                  <div className="mt-3 space-y-2">
                    <Heatmap r={r} />
                    <div className="flex gap-4 text-[13px] text-label3">
                      <span>Rekord: <b className="text-label">{bestStreak(r)}</b></span>
                      <span>30 Tage: <b className="text-label">{completionRate(r, 30)} %</b></span>
                      <span>Gesamt: <b className="text-label">{r.completions.length}×</b></span>
                    </div>
                  </div>
                )}
                {tab === 'today' && r.frequency === 'daily' && (
                  <div className="mt-3 flex justify-between">
                    {week.map((d) => {
                      const due = r.weekdays.includes(parseDate(d).getDay());
                      const done = r.completions.includes(d);
                      return (
                        <button key={d} disabled={d > t} onClick={() => toggleRoutine(r, d)} aria-label={`${parseDate(d).toLocaleDateString('de-DE')} umschalten`}
                          className={clsx('grid aspect-square w-8 min-w-0 shrink place-items-center rounded-full text-[12px] font-medium disabled:opacity-30',
                            done ? `${tone(r.color).bg} text-white` : due ? 'bg-fill/15 text-label2' : 'text-label3/50', d === t && !done && 'ring-1 ring-accent')}>
                          {WEEKDAYS_SHORT[parseDate(d).getDay()].slice(0, 2)}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
