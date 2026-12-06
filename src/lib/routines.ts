import type { ISODate, Routine } from '@/types';
import { addDays, parseDate, startOfWeek, toISODate, today } from './date';

export function isDueOn(r: Routine, date: ISODate): boolean {
  if (r.paused || r.archived) return false;
  if (date < r.createdAt.slice(0, 10) && !r.completions.includes(date)) return false;
  if (r.frequency === 'weekly') return true; // flexibel innerhalb der Woche
  return r.weekdays.includes(parseDate(date).getDay());
}

export function weekCount(r: Routine, ref: Date = new Date()): number {
  const ws = toISODate(startOfWeek(ref));
  const we = toISODate(addDays(startOfWeek(ref), 6));
  return r.completions.filter((d) => d >= ws && d <= we).length;
}

/** Aktuelle Serie: aufeinanderfolgende fällige Tage (bzw. Wochen) mit Erledigung. */
export function currentStreak(r: Routine): number {
  const set = new Set(r.completions);
  if (r.frequency === 'weekly') {
    let streak = 0;
    let ref = startOfWeek(new Date());
    // laufende Woche zählt, wenn bereits erreicht
    if (weekCount(r, ref) >= r.timesPerWeek) streak++;
    ref = addDays(ref, -7);
    for (let i = 0; i < 520; i++) {
      if (weekCount(r, ref) >= r.timesPerWeek) streak++; else break;
      ref = addDays(ref, -7);
    }
    return streak;
  }
  let streak = 0;
  let d = parseDate(today());
  const created = r.createdAt.slice(0, 10);
  // Heute noch offen? Dann bricht die Serie nicht.
  if (!set.has(toISODate(d))) d = addDays(d, -1);
  for (let i = 0; i < 3650; i++) {
    const iso = toISODate(d);
    if (iso < created && !set.has(iso)) break;
    if (r.weekdays.includes(d.getDay())) {
      if (set.has(iso)) streak++; else break;
    }
    d = addDays(d, -1);
  }
  return streak;
}

export function bestStreak(r: Routine): number {
  if (!r.completions.length) return 0;
  const set = new Set(r.completions);
  let best = 0, cur = 0;
  let d = parseDate(r.completions[0] < r.createdAt.slice(0, 10) ? r.completions[0] : r.createdAt.slice(0, 10));
  const end = today();
  if (r.frequency === 'weekly') {
    let w = startOfWeek(d);
    while (toISODate(w) <= end) {
      if (weekCount(r, w) >= r.timesPerWeek) { cur++; best = Math.max(best, cur); } else if (toISODate(addDays(w, 6)) < end) cur = 0;
      w = addDays(w, 7);
    }
    return best;
  }
  while (toISODate(d) <= end) {
    const iso = toISODate(d);
    if (r.weekdays.includes(d.getDay())) {
      if (set.has(iso)) { cur++; best = Math.max(best, cur); } else if (iso !== end) cur = 0;
    }
    d = addDays(d, 1);
  }
  return best;
}

/** Erfüllungsquote der letzten n Tage (nur fällige Tage). */
export function completionRate(r: Routine, days = 30): number {
  let due = 0, done = 0;
  const set = new Set(r.completions);
  const created = r.createdAt.slice(0, 10);
  if (r.frequency === 'weekly') {
    const weeks = Math.max(1, Math.round(days / 7));
    let ok = 0;
    for (let i = 0; i < weeks; i++) ok += Math.min(1, weekCount(r, addDays(new Date(), -7 * i)) / r.timesPerWeek);
    return Math.round((ok / weeks) * 100);
  }
  for (let i = 0; i < days; i++) {
    const d = addDays(parseDate(today()), -i);
    const iso = toISODate(d);
    if (iso < created) break;
    if (r.weekdays.includes(d.getDay())) { due++; if (set.has(iso)) done++; }
  }
  return due ? Math.round((done / due) * 100) : 0;
}
