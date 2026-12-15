import { useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { db } from '@/db/db';
import { Button, Segmented, Toggle } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/Icon';
import { Sheet } from '@/components/ui/Sheet';
import { useEditors } from '@/features/editors/EditorContext';
import { useFeedback } from '@/components/ui/feedback';
import { MonthGrid } from './MonthGrid';
import { buildItems, fmtMin, type CalItem } from './items';
import { addDays, addMonths, isoWeek, MONTHS, parseDate, startOfMonth, startOfWeek, toISODate, today, WEEKDAYS_LONG, WEEKDAYS_SHORT } from '@/lib/date';
import { EVENT_CATEGORY, tone } from '@/lib/meta';
import { useSettings } from '@/lib/settings';
import { toggleTask, toggleMilestone, skipEventOccurrence } from '@/db/repo';
import type { EventCategory } from '@/types';

type Mode = 'day' | 'week' | 'month';
const HOUR = 52;

export function CalendarView() {
  const settings = useSettings();
  const [params, setParams] = useSearchParams();
  const [mode, setMode] = useState<Mode>(settings.defaultCalendarView);
  const [sel, setSel] = useState(params.get('date') || today());
  const [filterOpen, setFilterOpen] = useState(false);
  const [cats, setCats] = useState<Set<string>>(() => new Set(Object.keys(EVENT_CATEGORY)));
  const [showTasks, setShowTasks] = useState(true);
  const [showMs, setShowMs] = useState(true);
  const { openEvent } = useEditors();
  const data = useLiveQuery(async () => ({ events: await db.events.toArray(), tasks: await db.tasks.toArray(), goals: await db.goals.toArray() }), [], undefined);

  useEffect(() => { const d = params.get('date'); if (d) { setSel(d); setParams({}, { replace: true }); } }, [params, setParams]);

  const selDate = parseDate(sel);
  const range = useMemo(() => {
    if (mode === 'day') return [sel, sel];
    if (mode === 'week') { const s = startOfWeek(selDate); return [toISODate(s), toISODate(addDays(s, 6))]; }
    const s = startOfWeek(startOfMonth(selDate));
    return [toISODate(s), toISODate(addDays(s, 41))];
  }, [mode, sel]); // eslint-disable-line
  const items = useMemo(() => (data ? buildItems(range[0], range[1], data, { cats, tasks: showTasks, milestones: showMs }) : []), [data, range, cats, showTasks, showMs]);
  const byDay = useMemo(() => {
    const m = new Map<string, CalItem[]>();
    for (const i of items) m.set(i.date, [...(m.get(i.date) || []), i]);
    return m;
  }, [items]);

  const step = (n: number) => setSel(toISODate(mode === 'day' ? addDays(selDate, n) : mode === 'week' ? addDays(selDate, 7 * n) : addMonths(selDate, n)));
  const title = mode === 'month' ? `${MONTHS[selDate.getMonth()]} ${selDate.getFullYear()}`
    : mode === 'week' ? `KW ${isoWeek(selDate)} · ${MONTHS[addDays(startOfWeek(selDate), 3).getMonth()].slice(0, 3)}. ${addDays(startOfWeek(selDate), 3).getFullYear()}`
      : selDate.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
  const newAt = (date: string, min = 9 * 60) => openEvent({ start: `${date}T${fmtMin(min)}`, end: `${date}T${fmtMin(Math.min(min + 60, 23 * 60 + 59))}` });

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Segmented<Mode> className="min-w-[220px] flex-1 md:max-w-xs" value={mode} onChange={setMode}
          options={[{ value: 'day', label: 'Tag' }, { value: 'week', label: 'Woche' }, { value: 'month', label: 'Monat' }]} />
        <div className="ml-auto flex items-center">
          <Button size="sm" variant="plain" onClick={() => setSel(today())}>Heute</Button>
          <button className="tap grid h-9 w-9 place-items-center text-accent" aria-label="Filter" onClick={() => setFilterOpen(true)}><Icon name="ListFilter" size={20} /></button>
        </div>
      </div>
      <div className="mb-3 flex items-center justify-between">
        <button className="tap grid h-9 w-9 place-items-center text-accent" aria-label="Zurück" onClick={() => step(-1)}><Icon name="ChevronLeft" /></button>
        <h2 className="min-w-0 truncate text-center text-[19px] font-bold">{title}</h2>
        <button className="tap grid h-9 w-9 place-items-center text-accent" aria-label="Weiter" onClick={() => step(1)}><Icon name="ChevronRight" /></button>
      </div>

      {!data ? <div className="py-20 text-center text-label3">Lade …</div> : mode === 'month' ? (
        <div className="md:grid md:grid-cols-[1fr] md:gap-4">
          <div className="card mb-4 p-2 md:p-3">
            <MonthGrid month={selDate} selected={sel} onSelect={setSel} large
              dots={(iso) => (byDay.get(iso) || []).map((i) => i.color)}
              renderDay={(iso) => (
                <div className="mt-0.5 space-y-0.5">
                  {(byDay.get(iso) || []).slice(0, 3).map((i) => (
                    <div key={i.key} className={clsx('truncate rounded px-1 text-[11px] leading-[16px]', i.allDay ? `${tone(i.color).bg} text-white` : 'text-label', i.done && 'opacity-50 line-through')}>
                      {!i.allDay && <span className={clsx('mr-1 inline-block h-1.5 w-1.5 rounded-full align-middle', tone(i.color).bg)} />}{i.title}
                    </div>
                  ))}
                  {(byDay.get(iso) || []).length > 3 && <div className="px-1 text-[11px] text-label3">+{(byDay.get(iso) || []).length - 3} weitere</div>}
                </div>
              )} />
          </div>
          <DayList date={sel} items={byDay.get(sel) || []} onNew={() => newAt(sel)} />
        </div>
      ) : mode === 'week' ? (
        <WeekGrid days={Array.from({ length: 7 }, (_, i) => toISODate(addDays(startOfWeek(selDate), i)))} byDay={byDay} sel={sel} onSel={setSel} onNew={newAt} />
      ) : (
        <WeekGrid days={[sel]} byDay={byDay} sel={sel} onSel={setSel} onNew={newAt} />
      )}

      <Sheet open={filterOpen} onClose={() => setFilterOpen(false)} title="Kalender" right={<Button size="sm" variant="plain" onClick={() => setFilterOpen(false)}>Fertig</Button>}>
        <div className="card mb-5 divide-y divide-sep/20 dark:divide-sep/40">
          {(Object.keys(EVENT_CATEGORY) as EventCategory[]).map((c) => (
            <label key={c} className="flex h-12 items-center gap-3 px-4">
              <span className={clsx('h-3 w-3 rounded-full', tone(EVENT_CATEGORY[c].color).bg)} />
              <span className="flex-1 text-[17px]">{EVENT_CATEGORY[c].label}</span>
              <Toggle checked={cats.has(c)} label={EVENT_CATEGORY[c].label} onChange={(v) => { const n = new Set(cats); if (v) n.add(c); else n.delete(c); setCats(n); }} />
            </label>
          ))}
        </div>
        <div className="card divide-y divide-sep/20 dark:divide-sep/40">
          <label className="flex h-12 items-center gap-3 px-4"><Icon name="Flag" size={18} className="text-ios-red" /><span className="flex-1 text-[17px]">Aufgaben-Deadlines</span><Toggle checked={showTasks} onChange={setShowTasks} label="Aufgaben" /></label>
          <label className="flex h-12 items-center gap-3 px-4"><Icon name="Diamond" size={18} className="text-ios-yellow" /><span className="flex-1 text-[17px]">Meilensteine & Ziele</span><Toggle checked={showMs} onChange={setShowMs} label="Meilensteine" /></label>
        </div>
        <p className="mt-4 px-2 text-[13px] text-label3">Externe Kalender (Google Calendar, Apple iCloud via CalDAV/ICS) sind architektonisch vorbereitet und können später als zusätzliche Quellen angebunden werden.</p>
      </Sheet>
    </div>
  );
}

function useItemAction() {
  const { openEvent, openTask } = useEditors();
  const nav = useNavigate();
  return (i: CalItem) => {
    if (i.kind === 'event') openEvent({ id: i.refId });
    else if (i.kind === 'task') openTask({ id: i.refId });
    else nav(`/ziele/${i.refId}`);
  };
}

function DayList({ date, items, onNew }: { date: string; items: CalItem[]; onNew: () => void }) {
  const act = useItemAction();
  const { actions } = useFeedback();
  return (
    <section>
      <h3 className="mb-1.5 px-1 text-[15px] font-semibold">{WEEKDAYS_LONG[parseDate(date).getDay()]}, {parseDate(date).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })}</h3>
      <div className="card divide-y divide-sep/20 overflow-hidden dark:divide-sep/40">
        {items.length === 0 && <button className="w-full px-4 py-3 text-left text-[15px] text-label3" onClick={onNew}>Keine Einträge – tippen, um einen Termin anzulegen</button>}
        {items.map((i) => (
          <div key={i.key} className="flex items-center gap-3 px-4 py-2.5">
            <span className={clsx('w-1 self-stretch rounded-full', tone(i.color).bg)} />
            <button className="min-w-0 flex-1 text-left" onClick={() => act(i)}>
              <span className={clsx('block truncate text-[17px]', i.done && 'line-through text-label3')}>{i.title}</span>
              <span className="block text-[13px] text-label3">
                {i.kind === 'event' ? (i.allDay ? 'Ganztägig' : `${fmtMin(i.startMin!)} – ${fmtMin(i.endMin!)}`) : i.kind === 'task' ? `Deadline${i.startMin !== undefined ? ` · ${fmtMin(i.startMin)}` : ''}` : i.kind === 'milestone' ? 'Meilenstein' : 'Zieldatum'}
                {i.location ? ` · ${i.location}` : ''}
              </span>
            </button>
            {i.kind === 'task' && <button aria-label="Erledigen" className="text-label3" onClick={async () => { const t = await db.tasks.get(i.refId); if (t) await toggleTask(t); }}><Icon name={i.done ? 'CheckCircle2' : 'Circle'} size={22} className={i.done ? 'text-ios-green' : ''} /></button>}
            {i.kind === 'milestone' && <button aria-label="Meilenstein abhaken" className="text-label3" onClick={() => toggleMilestone(i.refId, i.key.slice(3))}><Icon name={i.done ? 'CheckCircle2' : 'Circle'} size={22} className={i.done ? 'text-ios-green' : ''} /></button>}
            {i.kind === 'event' && (
              <button aria-label="Optionen" className="text-label3" onClick={async () => {
                const e = await db.events.get(i.refId);
                actions(i.title, [
                  { label: 'Bearbeiten', icon: 'Pencil', onClick: () => act(i) },
                  ...(e?.recurrence ? [{ label: 'Nur dieses Vorkommen löschen', icon: 'CalendarX', destructive: true, onClick: () => skipEventOccurrence(i.refId, i.date) }] : []),
                ]);
              }}><Icon name="Ellipsis" size={20} /></button>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

function WeekGrid({ days, byDay, sel, onSel, onNew }: { days: string[]; byDay: Map<string, CalItem[]>; sel: string; onSel: (d: string) => void; onNew: (d: string, min?: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const act = useItemAction();
  const [now, setNow] = useState(new Date());
  useEffect(() => { const i = setInterval(() => setNow(new Date()), 60000); return () => clearInterval(i); }, []);
  // etwas Luft, damit „07:00“ nicht unter der Ganztags-Zeile verschwindet
  useEffect(() => { ref.current?.scrollTo({ top: HOUR * 7 - 12 }); }, []);
  const t = today();
  const single = days.length === 1;
  const nowMin = now.getHours() * 60 + now.getMinutes();
  return (
    <div className="card overflow-hidden">
      <div className="flex hairline-b">
        <div className="w-12 shrink-0" />
        <div className={clsx('grid flex-1', single ? 'grid-cols-1' : 'grid-cols-7')}>
          {days.map((d) => {
            const dd = parseDate(d);
            return (
              <button key={d} onClick={() => onSel(d)} className="flex flex-col items-center py-1.5">
                <span className="text-[11px] text-label3">{WEEKDAYS_SHORT[dd.getDay()]}</span>
                <span className={clsx('grid h-7 w-7 place-items-center rounded-full text-[15px]', d === sel && !single ? (d === t ? 'bg-ios-red text-white' : 'bg-label text-bg') : d === t ? 'font-semibold text-ios-red' : '')}>{dd.getDate()}</span>
              </button>
            );
          })}
        </div>
      </div>
      {/* Ganztägig */}
      {days.some((d) => (byDay.get(d) || []).some((i) => i.allDay)) && (
        <div className="flex hairline-b">
          <div className="w-12 shrink-0 py-1 pr-1 text-right text-[10px] text-label3">ganzt.</div>
          <div className={clsx('grid flex-1 gap-px', single ? 'grid-cols-1' : 'grid-cols-7')}>
            {days.map((d) => (
              <div key={d} className="min-w-0 space-y-0.5 p-0.5">
                {(byDay.get(d) || []).filter((i) => i.allDay).map((i) => (
                  <button key={i.key} onClick={() => act(i)} className={clsx('block w-full truncate rounded px-1 text-left text-[11px] leading-[18px] text-white', tone(i.color).bg, i.done && 'opacity-50')}>{i.title}</button>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
      <div ref={ref} className="relative flex max-h-[62dvh] overflow-y-auto md:max-h-[70vh]">
        <div className="w-12 shrink-0">
          {Array.from({ length: 24 }, (_, h) => <div key={h} style={{ height: HOUR }} className="relative"><span className="absolute -top-2 right-1.5 text-[10px] text-label3">{h ? `${String(h).padStart(2, '0')}:00` : ''}</span></div>)}
        </div>
        <div className={clsx('relative grid flex-1', single ? 'grid-cols-1' : 'grid-cols-7')}>
          {days.map((d) => {
            const timed = (byDay.get(d) || []).filter((i) => !i.allDay);
            // einfache Überlappungs-Spalten
            const cols: CalItem[][] = [];
            const placed = timed.map((i) => {
              let c = cols.findIndex((col) => col.every((x) => (x.endMin ?? 0) <= (i.startMin ?? 0) || (x.startMin ?? 0) >= (i.endMin ?? 0)));
              if (c < 0) { cols.push([]); c = cols.length - 1; }
              cols[c].push(i);
              return { i, c };
            });
            return (
              <div key={d} className="relative" style={{ boxShadow: 'inset 0.5px 0 0 var(--c-sep)' }}
                onClick={(e) => { const rect = (e.currentTarget as HTMLElement).getBoundingClientRect(); const min = Math.floor(((e.clientY - rect.top) / HOUR) * 2) * 30; onNew(d, min); }}>
                {Array.from({ length: 24 }, (_, h) => <div key={h} style={{ height: HOUR }} className="hairline-t" />)}
                {placed.map(({ i, c }) => {
                  const top = ((i.startMin ?? 0) / 60) * HOUR;
                  const h = Math.max(20, (((i.endMin ?? 0) - (i.startMin ?? 0)) / 60) * HOUR - 2);
                  return (
                    <button key={i.key} onClick={(e) => { e.stopPropagation(); act(i); }}
                      style={{ top, height: h, left: `${(c / cols.length) * 100}%`, width: `${100 / cols.length}%` }}
                      className={clsx('absolute overflow-hidden rounded-md border-l-[3px] px-1 py-0.5 text-left text-[11px] leading-tight', tone(i.color).soft, tone(i.color).border, i.done && 'opacity-50')}>
                      <span className={clsx('block truncate font-semibold', tone(i.color).text)}>{i.title}</span>
                      {h > 30 && <span className="block truncate text-label2/80">{fmtMin(i.startMin!)}{i.location ? ` · ${i.location}` : ''}</span>}
                    </button>
                  );
                })}
                {d === t && <div className="pointer-events-none absolute inset-x-0 z-10 h-0.5 bg-ios-red" style={{ top: (nowMin / 60) * HOUR }}><span className="absolute -left-1 -top-1 h-2.5 w-2.5 rounded-full bg-ios-red" /></div>}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
