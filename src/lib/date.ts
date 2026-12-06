import type { ISODate } from '@/types';

export const WEEKDAYS_SHORT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
export const WEEKDAYS_LONG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
export const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

const pad = (n: number) => String(n).padStart(2, '0');

/** Lokales Datum als YYYY-MM-DD (keine UTC-Verschiebung). */
export function toISODate(d: Date): ISODate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export function toLocalDateTime(d: Date): string {
  return `${toISODate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
export function today(): ISODate {
  return toISODate(new Date());
}
export function parseDate(s: ISODate): Date {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}
export function parseDateTime(s: string): Date {
  if (s.length <= 10) return parseDate(s);
  if (/[zZ]|[+-]\d\d:?\d\d$/.test(s)) return new Date(s);
  const [date, time] = s.split('T');
  const d = parseDate(date);
  const [hh, mm] = (time || '00:00').split(':').map(Number);
  d.setHours(hh || 0, mm || 0, 0, 0);
  return d;
}
export function addDays(d: Date, n: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}
export function addMonths(d: Date, n: number): Date {
  const r = new Date(d);
  const day = r.getDate();
  r.setDate(1);
  r.setMonth(r.getMonth() + n);
  const last = new Date(r.getFullYear(), r.getMonth() + 1, 0).getDate();
  r.setDate(Math.min(day, last));
  return r;
}
export function addDaysISO(s: ISODate, n: number): ISODate {
  return toISODate(addDays(parseDate(s), n));
}
export function startOfWeek(d: Date): Date {
  // Woche beginnt am Montag (DE)
  const r = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = (r.getDay() + 6) % 7;
  return addDays(r, -day);
}
export function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}
export function daysBetween(a: ISODate, b: ISODate): number {
  return Math.round((parseDate(b).getTime() - parseDate(a).getTime()) / 86400000);
}
export function isSameDay(a: Date, b: Date) {
  return toISODate(a) === toISODate(b);
}
export function isoWeek(d: Date): number {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

export function formatDate(s: ISODate | undefined, opts: { weekday?: boolean; year?: boolean } = {}): string {
  if (!s) return '';
  const d = parseDate(s);
  const t = today();
  const diff = daysBetween(t, s);
  if (!opts.weekday && !opts.year) {
    if (diff === 0) return 'Heute';
    if (diff === 1) return 'Morgen';
    if (diff === -1) return 'Gestern';
  }
  const showYear = opts.year || d.getFullYear() !== new Date().getFullYear();
  return d.toLocaleDateString('de-DE', {
    weekday: opts.weekday ? 'short' : undefined,
    day: 'numeric',
    month: 'short',
    year: showYear ? 'numeric' : undefined,
  });
}
export function formatLongDate(d: Date): string {
  return d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}
export function formatTime(s: string): string {
  const d = parseDateTime(s);
  return d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
}
export function formatDateTime(s: string | undefined): string {
  if (!s) return '';
  const d = new Date(s);
  if (isNaN(d.getTime())) return s;
  return d.toLocaleString('de-DE', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
export function relativeDue(s: ISODate): { label: string; tone: 'overdue' | 'soon' | 'normal' } {
  const diff = daysBetween(today(), s);
  if (diff < 0) return { label: diff === -1 ? 'Seit gestern überfällig' : `${-diff} Tage überfällig`, tone: 'overdue' };
  if (diff === 0) return { label: 'Heute fällig', tone: 'soon' };
  if (diff === 1) return { label: 'Morgen fällig', tone: 'soon' };
  if (diff <= 3) return { label: `In ${diff} Tagen`, tone: 'soon' };
  if (diff < 60) return { label: `In ${diff} Tagen`, tone: 'normal' };
  return { label: formatDate(s), tone: 'normal' };
}
export function timeAgo(iso: string | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  const s = (Date.now() - d.getTime()) / 1000;
  if (isNaN(s)) return '';
  if (s < 60) return 'gerade eben';
  if (s < 3600) return `vor ${Math.floor(s / 60)} Min.`;
  if (s < 86400) return `vor ${Math.floor(s / 3600)} Std.`;
  if (s < 86400 * 7) return `vor ${Math.floor(s / 86400)} T.`;
  return d.toLocaleDateString('de-DE', { day: 'numeric', month: 'short', year: 'numeric' });
}
export function greeting(d = new Date()): string {
  const h = d.getHours();
  if (h < 5) return 'Gute Nacht';
  if (h < 11) return 'Guten Morgen';
  if (h < 17) return 'Guten Tag';
  if (h < 22) return 'Guten Abend';
  return 'Gute Nacht';
}
