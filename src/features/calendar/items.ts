import type { CalendarEvent, Goal, Task } from '@/types';
import { addDays, parseDate, parseDateTime, toISODate } from '@/lib/date';
import { occurrences } from '@/lib/recurrence';
import { EVENT_CATEGORY, PRIORITY } from '@/lib/meta';

export interface CalItem {
  key: string;
  kind: 'event' | 'task' | 'milestone' | 'goal';
  title: string;
  date: string; // YYYY-MM-DD
  startMin?: number; // Minuten seit Mitternacht
  endMin?: number;
  allDay: boolean;
  color: string;
  refId: string;
  done?: boolean;
  location?: string;
  category?: string;
}

/** Erzeugt alle Kalendereinträge im Zeitraum (Termine inkl. Wiederholungen, Deadlines, Meilensteine). */
export function buildItems(from: string, to: string, data: { events: CalendarEvent[]; tasks: Task[]; goals: Goal[] }, filter: { cats: Set<string>; tasks: boolean; milestones: boolean }): CalItem[] {
  const out: CalItem[] = [];
  for (const e of data.events) {
    if (!filter.cats.has(e.category)) continue;
    const sDate = e.start.slice(0, 10);
    const span = Math.max(0, Math.round((parseDate(e.end.slice(0, 10)).getTime() - parseDate(sDate).getTime()) / 86400000));
    const occ = occurrences(sDate, e.recurrence, toISODate(addDays(parseDate(from), -span)), to).filter((d) => !e.exceptions?.includes(d));
    for (const d of occ) {
      for (let k = 0; k <= span; k++) {
        const day = toISODate(addDays(parseDate(d), k));
        if (day < from || day > to) continue;
        const st = parseDateTime(e.start), en = parseDateTime(e.end);
        const multi = span > 0;
        out.push({
          key: `${e.id}:${day}`, kind: 'event', title: e.title, date: day, allDay: e.allDay || (multi && k > 0 && k < span),
          startMin: e.allDay ? undefined : k === 0 ? st.getHours() * 60 + st.getMinutes() : 0,
          endMin: e.allDay ? undefined : k === span ? en.getHours() * 60 + en.getMinutes() || (multi ? 0 : 1440) : 1440,
          color: EVENT_CATEGORY[e.category].color, refId: e.id, location: e.location, category: e.category,
        });
      }
    }
  }
  if (filter.tasks) {
    for (const t of data.tasks) {
      if (!t.dueDate || t.dueDate < from || t.dueDate > to) continue;
      const [h, m] = (t.dueTime || '').split(':').map(Number);
      out.push({ key: `task:${t.id}`, kind: 'task', title: t.title, date: t.dueDate, allDay: !t.dueTime, startMin: t.dueTime ? h * 60 + m : undefined, endMin: t.dueTime ? h * 60 + m + 30 : undefined, color: t.status === 'done' ? 'ios-gray' : PRIORITY[t.priority].color, refId: t.id, done: t.status === 'done' });
    }
  }
  if (filter.milestones) {
    for (const g of data.goals) {
      if (g.archived) continue;
      for (const ms of g.milestones) if (ms.dueDate && ms.dueDate >= from && ms.dueDate <= to)
        out.push({ key: `ms:${ms.id}`, kind: 'milestone', title: `${ms.title}`, date: ms.dueDate, allDay: true, color: 'ios-yellow', refId: g.id, done: ms.done });
      if (g.dueDate && g.dueDate >= from && g.dueDate <= to && g.status !== 'abandoned')
        out.push({ key: `goal:${g.id}`, kind: 'goal', title: `Ziel: ${g.title}`, date: g.dueDate, allDay: true, color: 'ios-green', refId: g.id, done: g.status === 'completed' });
    }
  }
  // Nach Datum, innerhalb eines Tages ganztägige zuerst, dann nach Uhrzeit
  return out.sort((a, b) => a.date.localeCompare(b.date) || (a.allDay === b.allDay ? (a.startMin ?? 0) - (b.startMin ?? 0) : a.allDay ? -1 : 1));
}

export function fmtMin(m: number) {
  return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
