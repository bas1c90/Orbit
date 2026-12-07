import type { ISODate, Recurrence } from '@/types';
import { addDays, addMonths, parseDate, toISODate } from './date';

const NAMES = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const LONG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const monFirst = (a: number, b: number) => ((a + 6) % 7) - ((b + 6) % 7);

/** n-ter Wochentag eines Monats (n = 1…5) bzw. letzter (n = -1). */
function nthWeekday(year: number, month: number, weekday: number, n: number): Date | null {
  if (n === -1) {
    const last = new Date(year, month + 1, 0);
    return addDays(last, -((last.getDay() - weekday + 7) % 7));
  }
  const first = new Date(year, month, 1);
  const d = addDays(first, ((weekday - first.getDay() + 7) % 7) + (n - 1) * 7);
  return d.getMonth() === month ? d : null;
}

/** Position des Starttags im Monat: 1.–5. bzw. ob es der letzte dieses Wochentags ist. */
export function weekdayPosition(iso: ISODate): { n: number; isLast: boolean; weekday: number } {
  const d = parseDate(iso);
  return { n: Math.ceil(d.getDate() / 7), isLast: addDays(d, 7).getMonth() !== d.getMonth(), weekday: d.getDay() };
}

/** Wochentage der i-ten Woche (berücksichtigt Wechsel-Muster). */
function daysForWeek(rec: Recurrence, i: number): number[] {
  if (rec.weekPattern?.length) return rec.weekPattern[i % rec.weekPattern.length] || [];
  return rec.byWeekday || [];
}

/**
 * Liefert alle Vorkommen im Bereich [from, to]. Es wird immer ab dem Startdatum gezählt,
 * damit „endet nach n Terminen“ und Wechsel-Muster korrekt bleiben.
 */
export function occurrences(startISO: ISODate, rec: Recurrence | undefined, from: ISODate, to: ISODate, limit = 500): ISODate[] {
  if (!rec) return startISO >= from && startISO <= to ? [startISO] : [];
  const start = parseDate(startISO);
  const out: ISODate[] = [];
  const until = rec.until && rec.until < to ? rec.until : to;
  const interval = Math.max(1, Math.floor(rec.interval || 1));
  const maxCount = rec.count && rec.count > 0 ? rec.count : Infinity;
  let counted = 0;
  /** true = weiter, false = abbrechen */
  const emit = (iso: ISODate): boolean => {
    if (iso < startISO) return true;
    if (iso > until || counted >= maxCount) return false;
    counted++;
    if (iso >= from) out.push(iso);
    return out.length < limit;
  };

  if (rec.freq === 'weekly' && (rec.weekPattern?.length || rec.byWeekday?.length)) {
    const weekStart = addDays(start, -((start.getDay() + 6) % 7));
    for (let i = 0; i < 6000; i++) {
      const ws = addDays(weekStart, i * interval * 7);
      if (toISODate(ws) > until) break;
      const days = [...daysForWeek(rec, i)].sort(monFirst);
      for (const wd of days) {
        if (!emit(toISODate(addDays(ws, (wd + 6) % 7)))) return out;
      }
    }
    return out;
  }

  if (rec.freq === 'monthly' && (rec.monthlyBy === 'nth' || rec.monthlyBy === 'last')) {
    const pos = weekdayPosition(startISO);
    const n = rec.monthlyBy === 'last' ? -1 : pos.n;
    for (let i = 0; i < 3000; i++) {
      const m = addMonths(new Date(start.getFullYear(), start.getMonth(), 1), i * interval);
      if (toISODate(m) > until) break;
      const d = nthWeekday(m.getFullYear(), m.getMonth(), pos.weekday, n);
      if (d && !emit(toISODate(d))) return out;
    }
    return out;
  }

  for (let n = 0; n < 20000; n++) {
    let d: Date;
    if (rec.freq === 'daily') d = addDays(start, n * interval);
    else if (rec.freq === 'weekly') d = addDays(start, n * 7 * interval);
    else if (rec.freq === 'monthly') d = addMonths(start, n * interval);
    else d = addMonths(start, n * 12 * interval);
    if (!emit(toISODate(d))) break;
  }
  return out;
}

/** Nächstes Datum nach `afterISO` (für wiederkehrende Aufgaben). */
export function nextOccurrence(startISO: ISODate, rec: Recurrence, afterISO: ISODate): ISODate | undefined {
  const far = toISODate(addDays(parseDate(afterISO), 3700));
  return occurrences(startISO, rec, toISODate(addDays(parseDate(afterISO), 1)), far, 1)[0];
}

/** Gibt einen Fehlertext zurück, wenn die Regel nichts erzeugen würde. */
export function recurrenceError(rec?: Recurrence): string | undefined {
  if (!rec) return;
  if (rec.freq === 'weekly') {
    if (rec.weekPattern?.length) { if (!rec.weekPattern.some((w) => w.length)) return 'Bitte in mindestens einer Woche einen Tag wählen.'; }
    else if (!rec.byWeekday?.length) return 'Bitte mindestens einen Wochentag wählen.';
  }
  if (!(rec.interval >= 1)) return 'Das Intervall muss mindestens 1 sein.';
}

const days = (list: number[]) => (list.length ? [...list].sort(monFirst).map((d) => NAMES[d]).join(', ') : '–');

export function describeRecurrence(rec?: Recurrence, startISO?: ISODate): string {
  if (!rec) return 'Nie';
  const n = Math.max(1, rec.interval || 1);
  let base: string;
  switch (rec.freq) {
    case 'daily': base = n === 1 ? 'Täglich' : `Alle ${n} Tage`; break;
    case 'weekly': {
      const every = n === 1 ? 'Wöchentlich' : `Alle ${n} Wochen`;
      if (rec.weekPattern && rec.weekPattern.length > 1) base = `${n === 1 ? 'Wöchentlich' : every} im Wechsel: ${rec.weekPattern.map(days).join(' / ')}`;
      else {
        const list = rec.weekPattern?.[0] || rec.byWeekday || [];
        base = list.length === 5 && [1, 2, 3, 4, 5].every((d) => list.includes(d)) && n === 1 ? 'Werktags (Mo–Fr)' : list.length ? `${every} (${days(list)})` : every;
      }
      break;
    }
    case 'monthly': {
      const every = n === 1 ? 'Monatlich' : `Alle ${n} Monate`;
      if (startISO && (rec.monthlyBy === 'nth' || rec.monthlyBy === 'last')) {
        const p = weekdayPosition(startISO);
        base = `${every} am ${rec.monthlyBy === 'last' ? 'letzten' : `${p.n}.`} ${LONG[p.weekday]}`;
      } else base = startISO ? `${every} am ${parseDate(startISO).getDate()}.` : every;
      break;
    }
    case 'yearly': base = n === 1 ? 'Jährlich' : `Alle ${n} Jahre`; break;
  }
  if (rec.count) base += `, ${rec.count}×`;
  else if (rec.until) base += `, bis ${parseDate(rec.until).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric', year: '2-digit' })}`;
  return base;
}
