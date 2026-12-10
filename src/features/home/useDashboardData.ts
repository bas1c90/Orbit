import { sortNotes } from '@/features/notes/notes';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db/db';
import { addDaysISO, today } from '@/lib/date';
import { buildItems, type CalItem } from '@/features/calendar/items';
import { occurrences } from '@/lib/recurrence';
import { EVENT_CATEGORY } from '@/lib/meta';
import { isDueOn, weekCount } from '@/lib/routines';
import { isTodayTask, sortTasks } from '@/hooks/data';
import { topStories } from '@/lib/news/rank';

export function useDashboardData() {
  return useLiveQuery(async () => {
    const t = today();
    const [tasks, goals, events, routines, notifications, articles] = await Promise.all([
      db.tasks.toArray(), db.goals.filter((g) => !g.archived).toArray(), db.events.toArray(), db.routines.filter((r) => !r.archived && !r.paused).toArray(),
      db.notifications.filter((n) => !n.dismissed).toArray(),
      db.articles.where('fetchedAt').aboveOrEqual(new Date(Date.now() - 2 * 86400000).toISOString()).toArray(),
    ]);
    const todayTasks = tasks.filter((x) => isTodayTask(x)).sort(sortTasks);
    const open = tasks.filter((x) => x.status !== 'done');
    const deadlines = open.filter((x) => x.dueDate && x.dueDate <= addDaysISO(t, 7)).sort((a, b) => (a.dueDate! + (a.dueTime || '')).localeCompare(b.dueDate! + (b.dueTime || '')));
    const routinesToday = routines.filter((r) => r.frequency === 'weekly' ? (weekCount(r) < r.timesPerWeek || r.completions.includes(t)) : isDueOn(r, t));
    const items = buildItems(t, addDaysISO(t, 14), { events, tasks: [], goals: [] }, { cats: new Set(Object.keys(EVENT_CATEGORY)), tasks: false, milestones: false });
    const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
    const upcoming = items.filter((i) => i.date > t || i.allDay || (i.endMin ?? 0) >= nowMin);
    // Pro Termin nur das nächste Vorkommen; bei Wiederholungen zusätzlich das übernächste Datum
    const seen = new Set<string>();
    const nextEvents: (CalItem & { following?: string; recurring: boolean })[] = [];
    for (const i of upcoming) {
      if (i.kind !== 'event' || seen.has(i.refId)) continue;
      seen.add(i.refId);
      const e = events.find((x) => x.id === i.refId);
      let following: string | undefined;
      if (e?.recurrence) {
        following = occurrences(e.start.slice(0, 10), e.recurrence, addDaysISO(i.date, 1), addDaysISO(t, 800), 12)
          .find((d) => !e.exceptions?.includes(d));
      }
      nextEvents.push({ ...i, following, recurring: !!e?.recurrence });
    }
    const activeGoals = goals.filter((g) => g.status === 'active' || g.status === 'not_started');
    const milestones = activeGoals.flatMap((g) => g.milestones.filter((m) => !m.done && m.dueDate).map((m) => ({ m, g }))).sort((a, b) => a.m.dueDate!.localeCompare(b.m.dueDate!));
    const doneToday = todayTasks.filter((x) => x.status === 'done').length;
    const routinesDone = routinesToday.filter((r) => r.completions.includes(t)).length;
    return {
      todayTasks, deadlines, routinesToday, upcoming, nextEvents, activeGoals, milestones, doneToday, routinesDone,
      eventsToday: upcoming.filter((i) => i.date === t).length,
      notifications: notifications.sort((a, b) => b.at.localeCompare(a.at)),
      news: topStories(articles, 4),
      hasNewsSources: (await db.sources.count()) > 0,
      notes: sortNotes(await db.notes.toArray()),
    };
  }, []);
}
export type DashboardData = NonNullable<ReturnType<typeof useDashboardData>>;
