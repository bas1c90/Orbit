import type { ISODate, Recurrence } from '@/types';
import { addDays, addMonths, parseDate, toISODate } from './date';

/** Liefert alle Vorkommen eines wiederkehrenden Ereignisses im Bereich [from, to]. */
export function occurrences(startISO: ISODate, rec: Recurrence | undefined, from: ISODate, to: ISODate, limit = 500): ISODate[] {
  const start = parseDate(startISO);
  if (!rec) return startISO >= from && startISO <= to ? [startISO] : [];
  const out: ISODate[] = [];
  const until = rec.until && rec.until < to ? rec.until : to;
  const interval = Math.max(1, rec.interval || 1);
  let i = 0;
  if (rec.freq === 'weekly' && rec.byWeekday && rec.byWeekday.length) {
    // Woche für Woche iterieren
    const weekStart = addDays(start, -((start.getDay() + 6) % 7));
    for (let w = 0; i < limit; w += interval) {
      const ws = addDays(weekStart, w * 7);
      if (toISODate(ws) > until) break;
      for (let k = 0; k < 7; k++) {
        const d = addDays(ws, k);
        const iso = toISODate(d);
        if (iso < startISO || iso > until) continue;
        if (rec.byWeekday.includes(d.getDay()) && iso >= from) { out.push(iso); i++; }
      }
    }
    return out;
  }
  for (let n = 0; i < limit && n < 5000; n++) {
    let d: Date;
    if (rec.freq === 'daily') d = addDays(start, n * interval);
    else if (rec.freq === 'weekly') d = addDays(start, n * 7 * interval);
    else if (rec.freq === 'monthly') d = addMonths(start, n * interval);
    else d = addMonths(start, n * 12 * interval);
    const iso = toISODate(d);
    if (iso > until) break;
    if (iso >= from) { out.push(iso); i++; }
  }
  return out;
}

/** Nächstes Fälligkeitsdatum nach `afterISO` (für wiederkehrende Aufgaben). */
export function nextOccurrence(startISO: ISODate, rec: Recurrence, afterISO: ISODate): ISODate | undefined {
  const far = toISODate(addDays(parseDate(afterISO), 800));
  const list = occurrences(startISO, rec, toISODate(addDays(parseDate(afterISO), 1)), far, 1);
  return list[0];
}

export function describeRecurrence(rec?: Recurrence): string {
  if (!rec) return 'Nie';
  const n = rec.interval || 1;
  const names = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
  switch (rec.freq) {
    case 'daily': return n === 1 ? 'Täglich' : `Alle ${n} Tage`;
    case 'weekly': {
      const base = n === 1 ? 'Wöchentlich' : `Alle ${n} Wochen`;
      return rec.byWeekday?.length ? `${base} (${[...rec.byWeekday].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => names[d]).join(', ')})` : base;
    }
    case 'monthly': return n === 1 ? 'Monatlich' : `Alle ${n} Monate`;
    case 'yearly': return n === 1 ? 'Jährlich' : `Alle ${n} Jahre`;
  }
}
