import { db } from './db';
import { nowISO, uid } from '@/lib/id';
import { today } from '@/lib/date';
import { nextOccurrence } from '@/lib/recurrence';
import type { ActivityLog, CalendarEvent, Goal, ID, Milestone, Note, Routine, Task, Checklist } from '@/types';

/**
 * Repository-Schicht: Alle Schreibzugriffe laufen hier durch. Später kann diese Schicht
 * um Sync (z. B. Outbox-Queue für einen Cloud-Server) ergänzt werden, ohne die UI zu ändern.
 */

async function log(type: ActivityLog['type'], refId: ID, category?: string, minutes?: number) {
  const at = nowISO();
  await db.activity.add({ at, date: today(), type, refId, category, minutes });
}
async function unlog(type: ActivityLog['type'], refId: ID, date?: string) {
  const items = await db.activity.where('refId').equals(refId).filter((a) => a.type === type && (!date || a.date === date)).toArray();
  const last = items.sort((a, b) => b.at.localeCompare(a.at))[0];
  if (last?.id) await db.activity.delete(last.id);
}

// ---------- Ziele ----------
export function newGoal(partial: Partial<Goal> = {}): Goal {
  const t = nowISO();
  return {
    id: uid(), createdAt: t, updatedAt: t, title: '', description: '', category: 'personal', horizon: 'short',
    timeframe: 'month', priority: 'medium', status: 'active', startDate: today(), progress: 0, autoProgress: true,
    linkedGoalIds: [], milestones: [], notes: '', history: [], archived: false, ...partial,
  };
}

export async function saveGoal(goal: Goal) {
  const prev = await db.goals.get(goal.id);
  const g = { ...goal, updatedAt: nowISO() };
  if (g.status === 'completed' && prev?.status !== 'completed') {
    g.completedAt = nowISO();
    g.progress = 100;
    await log('goal_done', g.id, g.category);
  }
  if (g.status !== 'completed' && prev?.status === 'completed') {
    g.completedAt = undefined;
    await unlog('goal_done', g.id);
  }
  if (!prev || prev.progress !== g.progress) {
    g.history = [...(g.history || []), { at: nowISO(), progress: g.progress }].slice(-200);
  }
  await db.goals.put(g);
  if (g.parentId) await recomputeGoal(g.parentId);
  return g;
}

export async function deleteGoal(id: ID) {
  await db.transaction('rw', db.goals, db.tasks, async () => {
    const g = await db.goals.get(id);
    await db.goals.delete(id);
    // Unterziele lösen, Aufgaben entkoppeln, Verknüpfungen entfernen
    await db.goals.where('parentId').equals(id).modify({ parentId: undefined });
    await db.tasks.where('goalId').equals(id).modify({ goalId: undefined, milestoneId: undefined });
    const linked = await db.goals.filter((x) => x.linkedGoalIds.includes(id)).toArray();
    for (const l of linked) await db.goals.update(l.id, { linkedGoalIds: l.linkedGoalIds.filter((x) => x !== id) });
    if (g?.parentId) await recomputeGoal(g.parentId);
  });
}

export async function duplicateGoal(id: ID) {
  const g = await db.goals.get(id);
  if (!g) return;
  const copy = newGoal({
    ...g, id: uid(), title: `${g.title} (Kopie)`, status: 'not_started', progress: 0, history: [], completedAt: undefined,
    achievementNote: undefined, archived: false,
    milestones: g.milestones.map((m) => ({ ...m, id: uid(), done: false, doneAt: undefined })),
  });
  await db.goals.put(copy);
  return copy;
}

/** Fortschritt aus Meilensteinen, Unterzielen und verknüpften Aufgaben berechnen. */
export async function recomputeGoal(id: ID) {
  const g = await db.goals.get(id);
  if (!g || !g.autoProgress) return;
  const [subs, tasks] = await Promise.all([
    db.goals.where('parentId').equals(id).filter((x) => !x.archived && x.status !== 'abandoned').toArray(),
    db.tasks.where('goalId').equals(id).toArray(),
  ]);
  const parts: number[] = [];
  for (const m of g.milestones) parts.push(m.done ? 100 : 0);
  for (const s of subs) parts.push(s.status === 'completed' ? 100 : s.progress);
  for (const t of tasks) if (!t.recurrence) parts.push(t.status === 'done' ? 100 : 0);
  if (!parts.length) return;
  const progress = Math.round(parts.reduce((a, b) => a + b, 0) / parts.length);
  if (progress !== g.progress) {
    await db.goals.update(id, { progress, updatedAt: nowISO(), history: [...g.history, { at: nowISO(), progress }].slice(-200) });
    await log('goal_progress', id, g.category);
    if (g.parentId) await recomputeGoal(g.parentId);
  }
}

export async function toggleMilestone(goalId: ID, msId: ID) {
  const g = await db.goals.get(goalId);
  if (!g) return;
  const milestones: Milestone[] = g.milestones.map((m) =>
    m.id === msId ? { ...m, done: !m.done, doneAt: !m.done ? nowISO() : undefined } : m);
  const ms = milestones.find((m) => m.id === msId)!;
  if (ms.done) await log('milestone_done', msId, g.category); else await unlog('milestone_done', msId);
  await db.goals.update(goalId, { milestones, updatedAt: nowISO() });
  await recomputeGoal(goalId);
}

// ---------- Aufgaben ----------
export function newTask(partial: Partial<Task> = {}): Task {
  const t = nowISO();
  return {
    id: uid(), createdAt: t, updatedAt: t, title: '', description: '', status: 'todo', priority: 'medium', category: 'personal',
    checklist: [], order: Date.now(), ...partial,
  };
}

export async function saveTask(task: Task) {
  const prev = await db.tasks.get(task.id);
  const t = { ...task, updatedAt: nowISO() };
  if (t.status === 'done' && prev?.status !== 'done') return completeTask(t);
  if (t.status !== 'done') t.completedAt = undefined;
  if (prev?.status === 'done' && t.status !== 'done') await unlog('task_done', t.id);
  await db.tasks.put(t);
  if (t.goalId) await recomputeGoal(t.goalId);
  if (prev?.goalId && prev.goalId !== t.goalId) await recomputeGoal(prev.goalId);
  return t;
}

/** Aufgabe erledigen. Wiederkehrende Aufgaben erzeugen automatisch das nächste Vorkommen. */
export async function completeTask(task: Task) {
  const done: Task = { ...task, status: 'done', completedAt: nowISO(), updatedAt: nowISO() };
  await db.tasks.put(done);
  await log('task_done', task.id, task.category, task.estimateMinutes);
  if (task.recurrence && task.dueDate) {
    const next = nextOccurrence(task.dueDate, task.recurrence, task.dueDate < today() ? today() : task.dueDate);
    if (next && (!task.recurrence.until || next <= task.recurrence.until)) {
      await db.tasks.put(newTask({
        ...task, id: uid(), status: 'todo', completedAt: undefined, dueDate: next,
        scheduledDate: task.scheduledDate ? next : undefined, checklist: task.checklist.map((c) => ({ ...c, done: false })),
      }));
      // Wiederholung gehört nun zur neuen Instanz
      await db.tasks.update(task.id, { recurrence: undefined });
    }
  }
  if (task.goalId) await recomputeGoal(task.goalId);
  return done;
}

export async function toggleTask(task: Task) {
  if (task.status === 'done') return saveTask({ ...task, status: 'todo' });
  return completeTask(task);
}

export async function deleteTask(id: ID) {
  const t = await db.tasks.get(id);
  await db.tasks.delete(id);
  if (t?.goalId) await recomputeGoal(t.goalId);
}

// ---------- Termine ----------
export function newEvent(partial: Partial<CalendarEvent> = {}): CalendarEvent {
  const t = nowISO();
  return {
    id: uid(), createdAt: t, updatedAt: t, title: '', notes: '', location: '', category: 'personal', allDay: false,
    start: `${today()}T09:00`, end: `${today()}T10:00`, source: 'local', ...partial,
  };
}
export async function saveEvent(e: CalendarEvent) {
  await db.events.put({ ...e, updatedAt: nowISO() });
}
export async function deleteEvent(id: ID) {
  await db.events.delete(id);
}
export async function skipEventOccurrence(id: ID, date: string) {
  const e = await db.events.get(id);
  if (!e) return;
  await db.events.update(id, { exceptions: [...(e.exceptions || []), date], updatedAt: nowISO() });
}

// ---------- Routinen ----------
export function newRoutine(partial: Partial<Routine> = {}): Routine {
  const t = nowISO();
  return {
    id: uid(), createdAt: t, updatedAt: t, title: '', description: '', category: 'habit', frequency: 'daily',
    weekdays: [0, 1, 2, 3, 4, 5, 6], timesPerWeek: 3, color: 'ios-blue', icon: 'Repeat', paused: false, archived: false,
    completions: [], ...partial,
  };
}
export async function saveRoutine(r: Routine) {
  await db.routines.put({ ...r, updatedAt: nowISO() });
}
export async function toggleRoutine(r: Routine, date = today()) {
  const has = r.completions.includes(date);
  const completions = has ? r.completions.filter((d) => d !== date) : [...r.completions, date].sort();
  await db.routines.update(r.id, { completions, updatedAt: nowISO() });
  if (has) await unlog('routine_done', r.id, date);
  else await db.activity.add({ at: nowISO(), date, type: 'routine_done', refId: r.id, category: r.category });
}
export async function deleteRoutine(id: ID) {
  await db.routines.delete(id);
}

// ---------- Notizen ----------
export function newNote(partial: Partial<Note> = {}): Note {
  const t = nowISO();
  return { id: uid(), createdAt: t, updatedAt: t, text: '', pinned: false, ...partial };
}
export async function saveNote(n: Note) {
  await db.notes.put({ ...n, updatedAt: nowISO() });
}
export async function deleteNote(id: ID) {
  await db.notes.delete(id);
}

// ---------- Checklisten ----------
export async function saveChecklist(c: Checklist) {
  await db.checklists.put({ ...c, updatedAt: nowISO() });
}
export async function patchChecklist(id: ID, changes: Partial<Checklist>) {
  await db.checklists.update(id, { ...changes, updatedAt: nowISO() });
}
export async function deleteChecklist(id: ID) {
  await db.checklists.delete(id);
}
