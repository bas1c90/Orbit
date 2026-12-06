import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db/db';
import type { Goal, Task } from '@/types';
import { PRIORITY } from '@/lib/meta';
import { today } from '@/lib/date';

export function useGoalsMap(): Map<string, Goal> {
  const goals = useLiveQuery(() => db.goals.toArray(), [], []);
  return new Map(goals.map((g) => [g.id, g]));
}

/** Sortierung: Überfällig → Priorität → Fälligkeit → manuelle Reihenfolge */
export function sortTasks(a: Task, b: Task): number {
  if ((a.status === 'done') !== (b.status === 'done')) return a.status === 'done' ? 1 : -1;
  const t = today();
  const ao = a.dueDate && a.dueDate < t ? 1 : 0;
  const bo = b.dueDate && b.dueDate < t ? 1 : 0;
  if (ao !== bo) return bo - ao;
  const p = PRIORITY[b.priority].rank - PRIORITY[a.priority].rank;
  if (p) return p;
  const ad = (a.dueDate || '9999') + (a.dueTime || '99');
  const bd = (b.dueDate || '9999') + (b.dueTime || '99');
  if (ad !== bd) return ad.localeCompare(bd);
  return a.order - b.order;
}

/** Aufgaben, die heute relevant sind: heute geplant, heute fällig, überfällig oder heute erledigt. */
export function isTodayTask(t: Task, date = today()): boolean {
  if (t.status === 'done') return t.completedAt?.slice(0, 10) === date || (!!t.completedAt && new Date(t.completedAt).toDateString() === new Date().toDateString());
  return t.scheduledDate === date || (!!t.dueDate && t.dueDate <= date) || (!!t.scheduledDate && t.scheduledDate < date);
}
