import clsx from 'clsx';
import { Link, useNavigate } from 'react-router-dom';
import type { ReactNode } from 'react';
import { Icon } from '@/components/ui/Icon';
import { ProgressBar } from '@/components/ui/primitives';
import { TaskRow } from '@/features/tasks/TaskRow';
import { useEditors } from '@/features/editors/EditorContext';
import { fmtMin } from '@/features/calendar/items';
import { formatDate, relativeDue, timeAgo, today, daysBetween, addDaysISO, parseDate } from '@/lib/date';
import { GOAL_CATEGORY, tone } from '@/lib/meta';
import type { QuickAction, WidgetId } from '@/lib/settings';
import { useSettings } from '@/lib/settings';
import { db } from '@/db/db';
import { clusterSummary } from '@/lib/news/summarize';
import type { DashboardData } from './useDashboardData';
import { UpdateNotice } from '@/features/shared/AppActions';
import { progress } from '@/lib/checklists';
import { useOpenCapture } from '@/features/capture/useOpenCapture';
import { QuickNote } from '@/features/notes/QuickNote';
import { splitNote } from '@/features/notes/notes';

function W({ title, icon, color, to, children, action }: { title: string; icon: string; color: string; to?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="card flex h-full flex-col overflow-hidden" aria-label={title}>
      <header className="flex items-center gap-2 px-4 pb-1 pt-3.5">
        <Icon name={icon} size={16} className={tone(color).text} />
        <h2 className={clsx('flex-1 text-[13px] font-semibold uppercase tracking-wide', tone(color).text)}>{title}</h2>
        {action}
        {to && <Link to={to} className="flex items-center text-[14px] text-label3" aria-label={`${title} öffnen`}>Alle<Icon name="ChevronRight" size={16} /></Link>}
      </header>
      <div className="flex-1">{children}</div>
    </section>
  );
}
/** Einstieg auf der Startseite: sieht aus wie ein Eingabefeld, öffnet die Eingabe-Seite (Tastatur oder Mikrofon). */
function CaptureLauncher() {
  const open = useOpenCapture();
  return (
    <section className="card flex items-center gap-2 p-1.5 pl-4" aria-label="Eingabe">
      <button type="button" onClick={() => open('type')} className="flex h-11 min-w-0 flex-1 items-center gap-2.5 text-left text-[17px] text-label3">
        <Icon name="Sparkles" size={18} className="shrink-0 text-accent" /><span className="truncate">Was steht an?</span>
      </button>
      <button type="button" onClick={() => open('mic')} aria-label="Sprechen" className="tap grid h-11 w-11 shrink-0 place-items-center rounded-full bg-accent text-white">
        <Icon name="Mic" size={20} />
      </button>
    </section>
  );
}
const Empty = ({ children }: { children: ReactNode }) => <p className="px-4 pb-4 pt-1 text-[15px] text-label3">{children}</p>;

export const QUICK: Record<QuickAction, { label: string; icon: string; color: string }> = {
  task: { label: 'Aufgabe', icon: 'CirclePlus', color: 'ios-blue' },
  goal: { label: 'Ziel', icon: 'Target', color: 'ios-green' },
  event: { label: 'Termin', icon: 'CalendarPlus', color: 'ios-red' },
  news: { label: 'News', icon: 'Newspaper', color: 'ios-purple' },
  calendar: { label: 'Kalender', icon: 'Calendar', color: 'ios-teal' },
};

export function Widget({ id, d }: { id: WidgetId; d: DashboardData }) {
  const { openTask, openGoal, openEvent, openNote, openChecklist } = useEditors();
  const nav = useNavigate();
  const settings = useSettings();
  const t = today();
  switch (id) {
    case 'capture':
      return <CaptureLauncher />;
    case 'agenda': {
      const ev = d.upcoming.filter((i) => i.kind === 'event' && i.date === t);
      const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
      const tasks = d.todayTasks.filter((x) => x.status !== 'done').slice(0, 4);
      const nothing = !ev.length && !tasks.length && !d.checklistsNow.length;
      // Die nächsten 7 Tage, nach Tagen gruppiert: Termine und fällige Aufgaben
      const end = addDaysISO(t, 7);
      const weekEv = d.upcoming.filter((i) => i.kind === 'event' && i.date > t && i.date <= end);
      const weekTasks = d.deadlines.filter((x) => x.dueDate! > t && x.dueDate! <= end);
      const days: { date: string; ev: typeof weekEv; tasks: typeof weekTasks }[] = [];
      let shown = 0;
      const MAX = 10;
      for (let k = 1; k <= 7; k++) {
        const day = addDaysISO(t, k);
        const e = weekEv.filter((i) => i.date === day).sort((a, b) => Number(b.allDay) - Number(a.allDay) || (a.startMin ?? 0) - (b.startMin ?? 0));
        const ts = weekTasks.filter((x) => x.dueDate === day);
        if (!e.length && !ts.length) continue;
        const room = MAX - shown;
        if (room <= 0) break;
        const e2 = e.slice(0, room), t2 = ts.slice(0, Math.max(0, room - e2.length));
        shown += e2.length + t2.length;
        days.push({ date: day, ev: e2, tasks: t2 });
      }
      const hidden = weekEv.length + weekTasks.length - shown;
      const dayLabel = (s: string) => daysBetween(t, s) === 1 ? 'Morgen' : parseDate(s).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'numeric' });
      const tomorrow = d.nextEvents.find((i) => i.date > end);
      return (
        <W title="Heute" icon="Sun" color="ios-yellow" to="/planung/kalender">
          {d.checklistsNow.length > 0 && (
            <ul className="space-y-1.5 px-3 pb-2">
              {d.checklistsNow.map(({ list: c, reason }) => {
                const p = progress(c);
                return (
                  <li key={c.id}>
                    <button className="tap flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left" style={{ background: `color-mix(in srgb, var(--c-${c.color.replace('ios-', '')}) 14%, transparent)` }} onClick={() => openChecklist(c.id)}>
                      <span className={clsx('grid h-8 w-8 shrink-0 place-items-center rounded-full text-white', tone(c.color).bg)}><Icon name={c.icon} size={17} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-semibold">{c.title}: alles dabei?</span>
                        <span className="block truncate text-[12px] text-label2">{reason}</span>
                      </span>
                      <span className="shrink-0 text-[14px] font-semibold tabular-nums">{p.done}/{p.total}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {ev.length > 0 && (
            <ul className="pb-1">
              {ev.map((i) => {
                const live = !i.allDay && i.startMin! <= nowMin && (i.endMin ?? 0) > nowMin;
                return (
                  <li key={i.key}>
                    <button className="row-tap flex w-full items-center gap-3 px-4 py-1.5 text-left" onClick={() => openEvent({ id: i.refId })}>
                      <span className={clsx('w-12 shrink-0 text-[14px] tabular-nums', live ? 'font-semibold text-ios-red' : 'text-label2')}>{i.allDay ? 'ganzt.' : live ? 'jetzt' : fmtMin(i.startMin!)}</span>
                      <span className={clsx('w-1 self-stretch rounded-full', tone(i.color).bg)} />
                      <span className="min-w-0 flex-1 py-0.5">
                        <span className="block truncate text-[15px]">{i.title}</span>
                        {!i.allDay && <span className="block text-[12px] text-label3">{fmtMin(i.startMin!)}–{fmtMin(i.endMin!)}{i.location ? ` · ${i.location}` : ''}</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {tasks.length > 0 && <div className={clsx('divide-y divide-sep/20 dark:divide-sep/40', ev.length > 0 && 'border-t border-sep/20 dark:border-sep/40')}>{tasks.map((x) => <TaskRow key={x.id} task={x} compact showCategory={false} />)}</div>}
          {nothing && <Empty>Heute steht nichts an.{days.length ? '' : tomorrow ? <> Auch in den nächsten 7 Tagen nicht. Als Nächstes: <b className="font-medium text-label2">{tomorrow.title}</b> {formatDate(tomorrow.date).toLowerCase()}{tomorrow.allDay ? '' : ` um ${fmtMin(tomorrow.startMin!)}`}.</> : ' Auch in den nächsten 7 Tagen nicht.'}</Empty>}
          {days.length > 0 && (
            <div className="border-t border-sep/20 pb-1.5 dark:border-sep/40">
              <p className="px-4 pb-0.5 pt-2.5 text-[12px] font-semibold uppercase tracking-wide text-label3">Nächste 7 Tage</p>
              {days.map((g) => (
                <section key={g.date} aria-label={dayLabel(g.date)}>
                  <h4 className="px-4 pb-0.5 pt-2 text-[13px] font-semibold text-label2">{dayLabel(g.date)}</h4>
                  <ul>
                    {g.ev.map((i) => (
                      <li key={i.key}>
                        <button className="row-tap flex w-full items-center gap-3 px-4 py-1 text-left" onClick={() => openEvent({ id: i.refId })}>
                          <span className="w-12 shrink-0 text-[14px] tabular-nums text-label2">{i.allDay ? 'ganzt.' : fmtMin(i.startMin!)}</span>
                          <span className={clsx('w-1 self-stretch rounded-full', tone(i.color).bg)} />
                          <span className="min-w-0 flex-1 py-0.5">
                            <span className="block truncate text-[15px]">{i.title}</span>
                            {i.location && <span className="block truncate text-[12px] text-label3">{i.location}</span>}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                  {g.tasks.length > 0 && <div className="divide-y divide-sep/20 dark:divide-sep/40">{g.tasks.map((x) => <TaskRow key={x.id} task={x} compact showCategory={false} />)}</div>}
                </section>
              ))}
              {hidden > 0 && <Link to="/planung/kalender" className="block px-4 pb-1 pt-1.5 text-[14px] text-accent">+{hidden} weitere im Kalender</Link>}
            </div>
          )}
        </W>
      );
    }
    case 'notes': {
      const list = d.notes.slice(0, 3);
      return (
        <W title="Notizen" icon="StickyNote" color="ios-yellow" to="/planung/notizen">
          <QuickNote bare className="pt-0" />
          {list.length > 0 && (
            <ul className="border-t border-sep/20 pb-2 dark:border-sep/40">
              {list.map((n) => {
                const { title, body } = splitNote(n);
                return (
                  <li key={n.id}>
                    <button className="row-tap block w-full px-4 py-2 text-left" onClick={() => openNote({ id: n.id })}>
                      <span className="flex items-center gap-1 truncate text-[15px] font-medium">{n.pinned && <Icon name="Pin" size={12} className="shrink-0 text-ios-yellow" />}<span className="truncate">{title}</span></span>
                      <span className="block truncate text-[13px] text-label3">{timeAgo(n.updatedAt)}{body ? ` · ${body}` : ''}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </W>
      );
    }
    case 'overview': {
      const overdue = d.deadlines.filter((x) => x.dueDate! < t).length;
      const stats = [
        { label: 'Aufgaben', value: d.todayTasks.filter((x) => x.status !== 'done').length, icon: 'ListChecks', color: 'ios-blue', to: '/planung/aufgaben' },
        { label: 'Termine', value: d.eventsToday, icon: 'Calendar', color: 'ios-red', to: '/planung/kalender' },
        { label: 'Deadlines', value: d.deadlines.filter((x) => x.dueDate! >= t).length, icon: 'Flag', color: 'ios-orange', to: '/planung/aufgaben' },
        { label: 'Überfällig', value: overdue, icon: 'AlertCircle', color: overdue ? 'ios-red' : 'ios-gray', to: '/planung/aufgaben?view=overdue' },
      ];
      return (
        <W title="Heute" icon="Sun" color="ios-yellow">
          <div className="grid grid-cols-2 gap-2 px-3 pb-3 pt-1">
            {stats.map((s) => (
              <Link key={s.label} to={s.to} className="tap rounded-xl bg-fill/10 p-2.5">
                <Icon name={s.icon} size={16} className={tone(s.color).text} />
                <p className="mt-1 text-[22px] font-bold leading-none tabular-nums">{s.value}</p>
                <p className="mt-0.5 text-[12px] text-label3">{s.label}</p>
              </Link>
            ))}
          </div>
        </W>
      );
    }
    case 'tasks': {
      const open = d.todayTasks.filter((x) => x.status !== 'done').slice(0, 5);
      return (
        <W title="Wichtigste Aufgaben" icon="ListChecks" color="ios-blue" to="/planung/aufgaben?view=today"
          action={<button aria-label="Aufgabe für heute" className="mr-2 text-accent" onClick={() => openTask({ scheduledDate: t })}><Icon name="Plus" size={20} /></button>}>
          {open.length ? <div className="divide-y divide-sep/20 dark:divide-sep/40">{open.map((x) => <TaskRow key={x.id} task={x} compact showCategory={false} />)}</div>
            : <Empty>{d.todayTasks.length ? 'Alles erledigt – stark!' : 'Für heute ist nichts geplant.'}</Empty>}
        </W>
      );
    }
    case 'deadlines': {
      const list = d.deadlines.slice(0, 5);
      return (
        <W title="Deadlines" icon="Flag" color="ios-red" to="/planung/aufgaben?view=all">
          {list.length ? (
            <ul className="pb-2">
              {list.map((x) => {
                const r = relativeDue(x.dueDate!);
                return (
                  <li key={x.id}>
                    <button className="row-tap flex w-full items-center gap-3 px-4 py-2 text-left" onClick={() => openTask({ id: x.id })}>
                      <span className={clsx('h-2 w-2 rounded-full', r.tone === 'overdue' ? 'bg-ios-red' : r.tone === 'soon' ? 'bg-ios-orange' : 'bg-ios-gray')} />
                      <span className="flex-1 truncate text-[15px]">{x.title}</span>
                      <span className={clsx('shrink-0 text-[13px]', r.tone === 'overdue' ? 'font-medium text-ios-red' : r.tone === 'soon' ? 'text-ios-orange' : 'text-label3')}>{r.label}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : <Empty>Keine Deadlines in den nächsten 7 Tagen.</Empty>}
        </W>
      );
    }
    case 'events': {
      const list = d.nextEvents.slice(0, 5);
      const wd = (iso: string) => new Date(iso + 'T12:00').toLocaleDateString('de-DE', { weekday: 'short' }).replace('.', '');
      return (
        <W title="Nächste Termine" icon="Calendar" color="ios-red" to="/planung/kalender"
          action={<button aria-label="Neuer Termin" className="mr-2 text-accent" onClick={() => openEvent()}><Icon name="Plus" size={20} /></button>}>
          {list.length ? (
            <ul className="pb-2">
              {list.map((i) => {
                const isToday = i.date === today();
                return (
                  <li key={i.key}>
                    <button className="row-tap flex w-full items-center gap-3 px-4 py-2 text-left" onClick={() => openEvent({ id: i.refId })}>
                      <span className={clsx('flex w-11 shrink-0 flex-col items-center rounded-[10px] py-1 leading-none', isToday ? 'bg-ios-red text-white' : 'bg-fill/15')}>
                        <span className={clsx('text-[10px] font-semibold uppercase', !isToday && 'text-ios-red')}>{wd(i.date)}</span>
                        <span className="mt-0.5 text-[19px] font-semibold tabular-nums">{Number(i.date.slice(8, 10))}</span>
                      </span>
                      <span className={clsx('w-1 self-stretch rounded-full', tone(i.color).bg)} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px]">{i.title}</span>
                        <span className="block truncate text-[12px] text-label3">{formatDate(i.date)}{i.allDay ? ' · ganztägig' : ` · ${fmtMin(i.startMin!)}`}{i.location ? ` · ${i.location}` : ''}</span>
                        {i.recurring && (
                          <span className="mt-0.5 flex items-center gap-1 truncate text-[12px] text-label3">
                            <Icon name="Repeat" size={12} className="shrink-0" />
                            {i.following ? `Danach ${formatDate(i.following, { weekday: true })}` : 'Letzter Termin der Serie'}
                          </span>
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : <Empty>Keine Termine in den nächsten 2 Wochen.</Empty>}
        </W>
      );
    }
    case 'goals': {
      const list = [...d.activeGoals].sort((a, b) => (a.dueDate || '9').localeCompare(b.dueDate || '9')).slice(0, 4);
      return (
        <W title="Aktive Ziele" icon="Target" color="ios-green" to="/ziele">
          {list.length ? (
            <ul className="space-y-3 px-4 pb-4 pt-1">
              {list.map((g) => (
                <li key={g.id}>
                  <Link to={`/ziele/${g.id}`} className="block">
                    <div className="mb-1 flex justify-between gap-2 text-[15px]"><span className="truncate">{g.title}</span><span className="tabular-nums text-label3">{g.progress}%</span></div>
                    <ProgressBar value={g.progress} color={GOAL_CATEGORY[g.category].color} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : <Empty><button className="text-accent" onClick={() => openGoal()}>Erstes Ziel festlegen</button></Empty>}
        </W>
      );
    }
    case 'milestones': {
      const list = d.milestones.slice(0, 4);
      return (
        <W title="Meilensteine" icon="Diamond" color="ios-yellow" to="/ziele">
          {list.length ? (
            <ul className="pb-2">
              {list.map(({ m, g }) => {
                const diff = daysBetween(t, m.dueDate!);
                return (
                  <li key={m.id}>
                    <Link to={`/ziele/${g.id}`} className="row-tap flex items-center gap-3 px-4 py-2">
                      <Icon name="Diamond" size={14} className={diff < 0 ? 'text-ios-red' : 'text-ios-yellow'} />
                      <span className="min-w-0 flex-1"><span className="block truncate text-[15px]">{m.title}</span><span className="block truncate text-[12px] text-label3">{g.title}</span></span>
                      <span className={clsx('text-[13px]', diff < 0 ? 'text-ios-red' : 'text-label3')}>{formatDate(m.dueDate)}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : <Empty>Keine anstehenden Meilensteine.</Empty>}
        </W>
      );
    }
    case 'checklists':
      return (
        <W title="Checklisten" icon="ListChecks" color="ios-teal" to="/planung/checklisten">
          {d.checklists.length ? (
            <ul className="pb-2">
              {d.checklists.slice(0, 5).map((c) => {
                const p = progress(c);
                return (
                  <li key={c.id}>
                    <button className="row-tap flex w-full items-center gap-3 px-4 py-2 text-left" onClick={() => openChecklist(c.id)}>
                      <Icon name={p.complete ? 'CheckCircle2' : c.icon} size={18} className={p.complete ? 'text-ios-green' : tone(c.color).text} />
                      <span className="min-w-0 flex-1 truncate text-[15px]">{c.title}</span>
                      <span className={clsx('text-[13px] tabular-nums', p.complete ? 'text-ios-green' : 'text-label3')}>{p.complete ? 'Fertig' : `${p.done}/${p.total}`}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : <Empty>Noch keine Checklisten. <Link to="/planung/checklisten" className="text-accent">Vorlagen ansehen</Link></Empty>}
        </W>
      );
    case 'news':
      return (
        <W title="News" icon="Newspaper" color="ios-purple" to="/news">
          {d.news.length ? (
            <ul className="pb-2">
              {d.news.map(({ article: a, related }, n) => (
                <li key={a.id}>
                  <button className="row-tap block w-full px-4 py-2 text-left" onClick={() => nav(`/news?a=${a.id}`)}>
                    <span className={clsx('line-clamp-2 leading-snug', n === 0 ? 'text-[16px] font-semibold' : 'text-[15px]', a.read && 'text-label3')}>{a.title}</span>
                    {n === 0 && clusterSummary([a, ...related]).text && <span className="mt-0.5 line-clamp-3 block text-[14px] leading-snug text-label2">{clusterSummary([a, ...related]).text}</span>}
                    <span className="mt-0.5 block text-[12px] text-label3">{a.sourceName}{related.length ? ` +${related.length} Quellen` : ''} · {timeAgo(a.publishedAt || a.fetchedAt)}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : <Empty>{d.hasNewsSources ? 'Noch keine aktuellen Artikel – im News Center aktualisieren.' : <>Keine Quellen eingerichtet. <Link to="/news" className="text-accent">Jetzt einrichten</Link></>}</Empty>}
        </W>
      );
    case 'notifications': {
      const list = d.notifications.filter((n) => !n.read).slice(0, 3);
      return (
        <W title="Mitteilungen" icon="Bell" color="ios-red" to="/benachrichtigungen">
          <UpdateNotice compact />
          {list.length ? (
            <ul className="pb-2">
              {list.map((n) => (
                <li key={n.id}>
                  <button className="row-tap block w-full px-4 py-2 text-left" onClick={async () => { await db.notifications.update(n.id, { read: true }); if (n.link) nav(n.link); }}>
                    <span className="block text-[15px] font-medium">{n.title}</span>
                    <span className="line-clamp-1 text-[13px] text-label3">{n.body}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : <Empty>Keine neuen Mitteilungen.</Empty>}
        </W>
      );
    }
    case 'quick':
      return (
        <div className="grid grid-cols-4 gap-2" aria-label="Schnellzugriffe">
          {settings.quickActions.map((q) => {
            const m = QUICK[q];
            const onClick = () => q === 'task' ? openTask() : q === 'goal' ? openGoal() : q === 'event' ? openEvent() : q === 'news' ? nav('/news') : nav('/planung/kalender');
            return (
              <button key={q} onClick={onClick} className="card tap flex flex-col items-center gap-1.5 py-3">
                <span className={clsx('grid h-10 w-10 place-items-center rounded-full text-white', tone(m.color).bg)}><Icon name={m.icon} size={20} /></span>
                <span className="text-[12px] font-medium">{m.label}</span>
              </button>
            );
          })}
        </div>
      );
  }
}
