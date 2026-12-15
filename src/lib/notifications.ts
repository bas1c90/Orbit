import { db } from '@/db/db';
import type { NotificationItem, NotificationKind } from '@/types';
import { getSettings } from './settings';
import { addDaysISO, daysBetween, formatTime, parseDateTime, startOfWeek, toISODate, today } from './date';
import { occurrences } from './recurrence';
import { activeChecklists, progress } from './checklists';
import { buildItems } from '@/features/calendar/items';
import { EVENT_CATEGORY } from './meta';

/**
 * Leitet Benachrichtigungen deterministisch aus den lokalen Daten ab. Jede Benachrichtigung hat eine
 * stabile ID, damit der Gelesen/Verworfen-Status erhalten bleibt. Läuft beim Start, bei Fokus und minütlich.
 * Für echte zeitgesteuerte Push-Nachrichten bei geschlossener App ist später ein Push-Server nötig.
 */
export async function syncNotifications(): Promise<NotificationItem[]> {
  const prefs = getSettings().notifications;
  const t = today();
  const now = new Date();
  const out: Omit<NotificationItem, 'read' | 'dismissed'>[] = [];
  const add = (kind: NotificationKind, id: string, title: string, body: string, link?: string, at = now.toISOString()) => {
    if (prefs[kind]) out.push({ id: `${kind}:${id}`, kind, title, body, link, at });
  };

  const [tasks, goals, events, articles] = await Promise.all([
    db.tasks.filter((x) => x.status !== 'done').toArray(),
    db.goals.filter((g) => !g.archived).toArray(),
    db.events.toArray(),
    db.articles.where('fetchedAt').aboveOrEqual(`${t}T00:00`).count(),
  ]);

  for (const task of tasks) {
    if (!task.dueDate) continue;
    const d = daysBetween(t, task.dueDate);
    if (d < 0) add('task_overdue', `${task.id}:${t}`, 'Aufgabe überfällig', `„${task.title}“ war am ${task.dueDate.split('-').reverse().join('.')} fällig.`, `/planung/aufgaben?task=${task.id}`);
    else if (d <= prefs.deadlineDays) add('deadline_soon', `${task.id}:${task.dueDate}`, d === 0 ? 'Deadline heute' : 'Deadline nähert sich', `„${task.title}“ ${d === 0 ? 'ist heute fällig' : d === 1 ? 'ist morgen fällig' : `ist in ${d} Tagen fällig`}${task.dueTime ? ` (${task.dueTime} Uhr)` : ''}.`, `/planung/aufgaben?task=${task.id}`);
    if (task.reminder && task.dueDate) {
      const due = parseDateTime(`${task.dueDate}T${task.dueTime || '09:00'}`);
      const remindAt = new Date(due.getTime() - task.reminder.minutesBefore * 60000);
      if (remindAt <= now && due >= new Date(now.getTime() - 3600000)) add('reminder', `task:${task.id}:${task.dueDate}`, 'Erinnerung', `„${task.title}“${task.dueTime ? ` um ${task.dueTime} Uhr` : ''}`, `/planung/aufgaben?task=${task.id}`, remindAt.toISOString());
    }
  }

  for (const g of goals) {
    if (g.status === 'completed' || g.status === 'abandoned') continue;
    if (g.dueDate && g.dueDate < t) add('goal_overdue', `${g.id}:${g.dueDate}`, 'Ziel überfällig', `„${g.title}“ hat die Zieldauer überschritten (${g.progress} %).`, `/ziele/${g.id}`);
    if (g.timeframe === 'day' && (g.dueDate === t || g.startDate === t)) add('daily_goal', `${g.id}:${t}`, 'Tagesziel', g.title, `/ziele/${g.id}`);
    for (const m of g.milestones) {
      if (m.done || !m.dueDate) continue;
      const d = daysBetween(t, m.dueDate);
      if (d >= 0 && d <= Math.max(prefs.deadlineDays, 3)) add('milestone_upcoming', `${m.id}:${m.dueDate}`, 'Meilenstein steht an', `${m.title} · ${g.title} (${d === 0 ? 'heute' : d === 1 ? 'morgen' : `in ${d} Tagen`})`, `/ziele/${g.id}`);
    }
  }
  // Wochenziel nicht erreicht: Wochenziele mit Deadline in der Vorwoche
  const lastWeekStart = toISODate(startOfWeek(new Date(Date.now() - 7 * 86400000)));
  const thisWeekStart = toISODate(startOfWeek(now));
  for (const g of goals) {
    if (g.timeframe === 'week' && g.status !== 'completed' && g.dueDate && g.dueDate >= lastWeekStart && g.dueDate < thisWeekStart)
      add('weekly_goal_missed', `${g.id}:${g.dueDate}`, 'Wochenziel nicht erreicht', `„${g.title}“ wurde mit ${g.progress} % abgeschlossen.`, `/ziele/${g.id}`);
  }

  const horizon = addDaysISO(t, 1);
  for (const e of events) {
    const dates = occurrences(e.start.slice(0, 10), e.recurrence, t, horizon).filter((d) => !e.exceptions?.includes(d));
    for (const d of dates) {
      const start = parseDateTime(e.allDay ? d : `${d}T${e.start.slice(11, 16)}`);
      const mins = (start.getTime() - now.getTime()) / 60000;
      const lead = e.reminder?.minutesBefore ?? 60;
      if (!e.allDay && mins >= -5 && mins <= lead) add('event_upcoming', `${e.id}:${d}`, 'Termin beginnt bald', `${e.title} um ${formatTime(`${d}T${e.start.slice(11, 16)}`)} Uhr${e.location ? ` · ${e.location}` : ''}`, `/planung/kalender?date=${d}`);
      if (e.allDay && d === t) add('event_upcoming', `${e.id}:${d}`, 'Heute ganztägig', e.title, `/planung/kalender?date=${d}`);
    }
    // neuer Termin (in den letzten 24 h angelegt)
    if (Date.now() - new Date(e.createdAt).getTime() < 86400000 && e.start.slice(0, 10) >= t)
      add('event_upcoming', `new:${e.id}`, 'Neuer Termin', `${e.title} am ${e.start.slice(0, 10).split('-').reverse().join('.')}`, `/planung/kalender?date=${e.start.slice(0, 10)}`, e.createdAt);
  }

  // Checklisten, die gerade dran sind (feste Zeit oder passender Termin)
  const lists = await db.checklists.toArray();
  if (lists.length) {
    const todays = buildItems(t, t, { events, tasks: [], goals: [] }, { cats: new Set(Object.keys(EVENT_CATEGORY)), tasks: false, milestones: false }).filter((i) => i.kind === 'event');
    for (const a of activeChecklists(lists, events, todays, now)) {
      const p = progress(a.list, t);
      add('checklist', `${a.list.id}:${t}`, `Checkliste ${a.list.title}`, `${a.reason} – hast du alles? ${p.done}/${p.total} abgehakt.`, `/planung/checklisten?open=${a.list.id}`);
    }
  }

  if (articles > 0) add('news_digest', `daily:${t}`, 'Neuer Nachrichtenüberblick', `${articles} neue Artikel aus deinen Quellen – deine Top 5 sind bereit.`, '/news');

  // Persistieren: vorhandene Status übernehmen, veraltete (nicht mehr gültige, ungelesene) entfernen
  const existing = await db.notifications.toArray();
  const byId = new Map(existing.map((n) => [n.id, n]));
  const ids = new Set(out.map((o) => o.id));
  const merged: NotificationItem[] = out.map((o) => {
    const prev = byId.get(o.id);
    return { ...o, at: prev?.at ?? o.at, read: prev?.read ?? false, dismissed: prev?.dismissed ?? false };
  });
  await db.transaction('rw', db.notifications, async () => {
    const stale = existing.filter((n) => !ids.has(n.id) && (!n.read || !(n.kind in prefs) || Date.now() - new Date(n.at).getTime() > 14 * 86400000)).map((n) => n.id);
    if (stale.length) await db.notifications.bulkDelete(stale);
    // Nur Geändertes schreiben – vermeidet unnötige Re-Renders der Live-Abfragen
    const changed = merged.filter((m) => { const p = byId.get(m.id); return !p || p.title !== m.title || p.body !== m.body || p.link !== m.link; });
    if (changed.length) await db.notifications.bulkPut(changed);
  });

  // Browser-Benachrichtigungen für neue Einträge (nur solange die App geöffnet ist)
  if (prefs.browserPush && 'Notification' in window && Notification.permission === 'granted') {
    for (const n of merged) {
      if (!byId.has(n.id) && !n.dismissed) {
        try {
          const reg = await navigator.serviceWorker?.getRegistration();
          if (reg) await reg.showNotification(n.title, { body: n.body, tag: n.id, icon: './icon-192.png' });
          else new Notification(n.title, { body: n.body, tag: n.id });
        } catch { /* ignore */ }
      }
    }
  }
  return merged;
}
