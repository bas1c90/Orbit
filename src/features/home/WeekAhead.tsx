import { useState } from 'react';
import clsx from 'clsx';
import { Link } from 'react-router-dom';
import { Icon } from '@/components/ui/Icon';
import { TaskRow } from '@/features/tasks/TaskRow';
import { fmtMin, type CalItem } from '@/features/calendar/items';
import { addDaysISO, daysBetween, parseDate } from '@/lib/date';
import { tone } from '@/lib/meta';
import type { Task } from '@/types';

interface Entry { key: string; date: string; sort: number; title: string; color: string; task?: Task; ev?: CalItem }

const tint = (color: string, pct: number) => ({ background: `color-mix(in srgb, var(--c-${color.replace('ios-', '')}) ${pct}%, transparent)` });
const dayName = (t: string, s: string) => daysBetween(t, s) === 1 ? 'Morgen' : parseDate(s).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });

/**
 * Wochenleiste der nächsten 7 Tage: unter jedem Tag stehen die Einträge in Kurzform.
 * Ein Tipp auf einen Tag zeigt ihn ausführlich (Uhrzeit, Ort, Aufgaben zum Abhaken), ein zweiter schließt ihn.
 */
export function WeekAhead({ t, events, tasks, onEvent }: { t: string; events: CalItem[]; tasks: Task[]; onEvent: (id: string) => void }) {
  const [sel, setSel] = useState<string | null>(null);
  const entries: Entry[] = [
    ...events.map((i) => ({ key: i.key, date: i.date, sort: i.allDay ? -1 : i.startMin!, title: i.title, color: i.color, ev: i })),
    ...tasks.map((x) => {
      const [h, m] = (x.dueTime || '').split(':').map(Number);
      return { key: `task:${x.id}`, date: x.dueDate!, sort: x.dueTime ? h * 60 + m : 2000, title: x.title, color: 'ios-blue', task: x };
    }),
  ].sort((a, b) => a.date.localeCompare(b.date) || a.sort - b.sort);
  if (!entries.length) return null;
  const dates = Array.from({ length: 7 }, (_, k) => addDaysISO(t, k + 1));
  const day = sel ? entries.filter((e) => e.date === sel) : [];
  const short = (x: string) => (x.length > 9 ? `${x.slice(0, 8)}…` : x);

  return (
    <div className="border-t border-sep/20 pb-1.5 dark:border-sep/40">
      <div className="grid grid-cols-7 items-start gap-1 px-3 pb-1 pt-2.5 md:items-stretch md:gap-1.5" role="tablist" aria-label="Nächste 7 Tage">
        {dates.map((d) => {
          const n = entries.filter((e) => e.date === d);
          const on = d === sel;
          return (
            <button key={d} role="tab" aria-selected={on} aria-label={`${dayName(t, d)}: ${n.length ? n.map((e) => e.title).join(', ') : 'nichts geplant'}`}
              onClick={() => setSel(on ? null : d)}
              className={clsx('tap flex min-w-0 flex-col items-center rounded-xl pb-1.5 pt-1 md:min-h-[92px] md:pb-2', on ? 'bg-accent text-white' : n.length ? 'text-label' : 'text-label3')}>
              <span className="text-[11px] font-medium uppercase opacity-80">{parseDate(d).toLocaleDateString('de-DE', { weekday: 'short' }).replace('.', '')}</span>
              <span className="text-[16px] font-semibold tabular-nums">{parseDate(d).getDate()}</span>
              <span className="mt-1 flex w-full flex-col gap-0.5 px-0.5" aria-hidden>
                {/* Handy: kurze Titel · Laptop/Tablet: volle Titel mit Uhrzeit, bis zu 4 Einträge */}
                {n.map((e, k) => (
                  <span key={e.key} title={`${e.ev && !e.ev.allDay ? `${fmtMin(e.ev.startMin!)} ` : ''}${e.title}`}
                    className={clsx('rounded px-0.5 text-center text-[10px] md:text-left leading-tight md:px-1.5 md:py-[3px] md:text-[12px] md:leading-snug', k >= 3 && 'hidden', k >= 3 && k < 4 && 'md:block', on ? 'bg-white/25 text-white' : 'text-label')}
                    style={on ? undefined : tint(e.color, e.task ? 18 : 28)}>
                    <span className="block truncate md:hidden">{short(e.title)}</span>
                    <span className="hidden md:block">
                      {(e.task || (e.ev && !e.ev.allDay)) && (
                        <span className={clsx('flex items-center gap-1 text-[11px] tabular-nums', on ? 'text-white/80' : 'text-label2')}>
                          {e.task ? <><Icon name="Circle" size={9} strokeWidth={3} />Aufgabe</> : fmtMin(e.ev!.startMin!)}
                        </span>
                      )}
                      <span className="line-clamp-2 break-words [hyphens:auto]" lang="de">{e.title}</span>
                    </span>
                  </span>
                ))}
                {n.length > 3 && <span className={clsx('text-center text-[10px] opacity-70 md:text-[12px]', n.length <= 4 && 'md:hidden')}><span className="md:hidden">+{n.length - 3}</span><span className="hidden md:inline">+{n.length - 4} weitere</span></span>}
              </span>
            </button>
          );
        })}
      </div>

      {sel ? (
        <section className="animate-fade-in" aria-label={dayName(t, sel)}>
          <div className="flex items-baseline justify-between px-4 pb-1 pt-1.5">
            <h4 className="text-[15px] font-semibold">{dayName(t, sel)}</h4>
            <Link to={`/planung/kalender?date=${sel}`} className="text-[14px] text-accent">Im Kalender</Link>
          </div>
          {day.length === 0 && <p className="px-4 pb-1.5 text-[14px] text-label3">Nichts geplant.</p>}
          <ul>
            {day.filter((e) => e.ev).map(({ key, ev: i }) => (
              <li key={key}>
                <button className="row-tap flex w-full items-stretch gap-3 px-4 py-1.5 text-left" onClick={() => onEvent(i!.refId)}>
                  <span className="w-12 shrink-0 pt-0.5 text-[14px] leading-tight tabular-nums text-label2">
                    {i!.allDay ? 'ganzt.' : <>{fmtMin(i!.startMin!)}<span className="block text-[12px] text-label3">{fmtMin(i!.endMin!)}</span></>}
                  </span>
                  <span className={clsx('w-1 shrink-0 rounded-full', tone(i!.color).bg)} />
                  <span className="min-w-0 flex-1 py-0.5">
                    <span className="block text-[16px] font-medium leading-snug">{i!.title}</span>
                    {i!.location && <span className="mt-0.5 flex items-center gap-1 text-[13px] text-label2"><Icon name="MapPin" size={13} className="shrink-0" /><span className="truncate">{i!.location}</span></span>}
                  </span>
                  <Icon name="ChevronRight" size={16} className="self-center text-label3" />
                </button>
              </li>
            ))}
          </ul>
          {day.some((e) => e.task) && (
            <div className="divide-y divide-sep/20 dark:divide-sep/40">
              {day.filter((e) => e.task).map((e) => <TaskRow key={e.key} task={e.task!} compact showCategory={false} />)}
            </div>
          )}
        </section>
      ) : (
        <p className="px-4 pb-1 pt-0.5 text-[12px] text-label3">Tag antippen für Details</p>
      )}
    </div>
  );
}
