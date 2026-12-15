import { useState } from 'react';
import clsx from 'clsx';
import { Link } from 'react-router-dom';
import { Icon } from '@/components/ui/Icon';
import { TaskRow } from '@/features/tasks/TaskRow';
import { fmtMin, type CalItem } from '@/features/calendar/items';
import { addDaysISO, daysBetween, parseDate } from '@/lib/date';
import { tone } from '@/lib/meta';
import type { Task } from '@/types';

export type WeekStyle = 'grouped' | 'lines' | 'perday' | 'strip' | 'next';

interface Entry { key: string; date: string; sort: number; time: string; title: string; sub?: string; color: string; task?: Task; refId?: string }

const short = (t: string, s: string) => daysBetween(t, s) === 1 ? 'Morgen' : parseDate(s).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric' }).replace(',', '');
const long = (t: string, s: string) => daysBetween(t, s) === 1 ? 'Morgen' : parseDate(s).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'numeric' });

/** Termine und fällige Aufgaben der nächsten 7 Tage – in verschiedenen Darstellungen. */
export function WeekAhead({ t, events, tasks, onEvent, style }: { t: string; events: CalItem[]; tasks: Task[]; onEvent: (id: string) => void; style: WeekStyle }) {
  const entries: Entry[] = [
    ...events.map((i) => ({ key: i.key, date: i.date, sort: i.allDay ? -1 : i.startMin!, time: i.allDay ? 'ganzt.' : fmtMin(i.startMin!), title: i.title, sub: i.location, color: i.color, refId: i.refId })),
    ...tasks.map((x) => {
      const [h, m] = (x.dueTime || '').split(':').map(Number);
      return { key: `task:${x.id}`, date: x.dueDate!, sort: x.dueTime ? h * 60 + m : 2000, time: x.dueTime || '', title: x.title, color: 'ios-blue', task: x };
    }),
  ].sort((a, b) => a.date.localeCompare(b.date) || a.sort - b.sort);
  const dates = Array.from({ length: 7 }, (_, k) => addDaysISO(t, k + 1));
  const [sel, setSel] = useState(() => dates.find((d) => entries.some((e) => e.date === d)) || dates[0]);
  if (!entries.length) return null;

  const head = (label = 'Nächste 7 Tage') => <p className="px-4 pb-0.5 pt-2.5 text-[12px] font-semibold uppercase tracking-wide text-label3">{label}</p>;
  const more = (n: number) => n > 0 && <Link to="/planung/kalender" className="block px-4 pb-1 pt-1 text-[14px] text-accent">+{n} weitere im Kalender</Link>;
  const open = (e: Entry) => (e.refId ? onEvent(e.refId) : undefined);
  const marker = (e: Entry) => e.task ? <Icon name="Circle" size={11} strokeWidth={2.5} className="shrink-0 text-ios-blue" /> : <span className={clsx('h-2.5 w-2.5 shrink-0 rounded-full', tone(e.color).bg)} />;
  const Line = ({ e, day }: { e: Entry; day?: boolean }) => (
    <li>
      <button className="row-tap flex w-full items-center gap-2.5 px-4 py-[5px] text-left text-[14px]" onClick={() => open(e)}>
        {day && <span className="w-[62px] shrink-0 font-medium text-label2">{short(t, e.date)}</span>}
        <span className="w-10 shrink-0 tabular-nums text-label3">{e.time}</span>
        {marker(e)}
        <span className="min-w-0 flex-1 truncate">{e.title}</span>
      </button>
    </li>
  );

  if (style === 'lines') {
    const list = entries.slice(0, 6);
    return <div className="border-t border-sep/20 pb-1.5 dark:border-sep/40">{head()}<ul>{list.map((e, n) => <Line key={e.key} e={e} day={n === 0 || list[n - 1].date !== e.date} />)}</ul>{more(entries.length - list.length)}</div>;
  }

  if (style === 'next') {
    const list = entries.slice(0, 3);
    return (
      <div className="border-t border-sep/20 pb-1.5 dark:border-sep/40">
        {head('Als Nächstes')}
        <ul>{list.map((e) => <Line key={e.key} e={e} day />)}</ul>
        {entries.length > 3 && <Link to="/planung/kalender" className="block px-4 pb-1 pt-1 text-[14px] text-accent">Diese Woche noch {entries.length - 3} weitere</Link>}
      </div>
    );
  }

  if (style === 'perday') {
    const days = dates.filter((d) => entries.some((e) => e.date === d));
    return (
      <div className="border-t border-sep/20 pb-1.5 dark:border-sep/40">
        {head()}
        <ul>
          {days.map((d) => {
            const es = entries.filter((e) => e.date === d);
            return (
              <li key={d}>
                <Link to={`/planung/kalender?date=${d}`} className="row-tap flex items-baseline gap-2.5 px-4 py-[5px] text-[14px]">
                  <span className="w-[62px] shrink-0 font-medium text-label2">{short(t, d)}</span>
                  <span className="min-w-0 flex-1 truncate">
                    {es.map((e, n) => <span key={e.key}>{n > 0 && <span className="text-label3"> · </span>}{e.time && e.time !== 'ganzt.' && <span className="tabular-nums text-label3">{e.time} </span>}{e.title}</span>)}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  if (style === 'strip') {
    const es = entries.filter((e) => e.date === sel);
    return (
      <div className="border-t border-sep/20 pb-1.5 dark:border-sep/40">
        <div className="grid grid-cols-7 gap-1 px-3 pb-1 pt-2.5" role="tablist" aria-label="Nächste 7 Tage">
          {dates.map((d) => {
            const n = entries.filter((e) => e.date === d);
            const on = d === sel;
            return (
              <button key={d} role="tab" aria-selected={on} onClick={() => setSel(d)} className={clsx('tap flex flex-col items-center rounded-xl py-1.5', on ? 'bg-accent text-white' : n.length ? 'text-label' : 'text-label3')}>
                <span className="text-[11px] font-medium uppercase opacity-80">{parseDate(d).toLocaleDateString('de-DE', { weekday: 'short' }).replace('.', '')}</span>
                <span className="text-[16px] font-semibold tabular-nums">{parseDate(d).getDate()}</span>
                <span className="mt-0.5 flex h-1.5 gap-0.5">{n.slice(0, 3).map((e) => <span key={e.key} className={clsx('h-1.5 w-1.5 rounded-full', on ? 'bg-white' : e.task ? 'bg-ios-blue' : tone(e.color).bg)} />)}</span>
              </button>
            );
          })}
        </div>
        {es.length ? <ul>{es.map((e) => <Line key={e.key} e={e} />)}</ul> : <p className="px-4 py-1.5 text-[14px] text-label3">{long(t, sel)}: nichts geplant</p>}
      </div>
    );
  }

  // grouped (bisher)
  const days = dates.filter((d) => entries.some((e) => e.date === d));
  return (
    <div className="border-t border-sep/20 pb-1.5 dark:border-sep/40">
      {head()}
      {days.map((d) => (
        <section key={d} aria-label={long(t, d)}>
          <h4 className="px-4 pb-0.5 pt-2 text-[13px] font-semibold text-label2">{long(t, d)}</h4>
          <ul>
            {entries.filter((e) => e.date === d && !e.task).map((e) => (
              <li key={e.key}>
                <button className="row-tap flex w-full items-center gap-3 px-4 py-1 text-left" onClick={() => open(e)}>
                  <span className="w-12 shrink-0 text-[14px] tabular-nums text-label2">{e.time}</span>
                  <span className={clsx('w-1 self-stretch rounded-full', tone(e.color).bg)} />
                  <span className="min-w-0 flex-1 py-0.5"><span className="block truncate text-[15px]">{e.title}</span>{e.sub && <span className="block truncate text-[12px] text-label3">{e.sub}</span>}</span>
                </button>
              </li>
            ))}
          </ul>
          {entries.filter((e) => e.date === d && e.task).map((e) => <TaskRow key={e.key} task={e.task!} compact showCategory={false} />)}
        </section>
      ))}
    </div>
  );
}
