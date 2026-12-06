import { addDays, addMonths, startOfWeek, toISODate, today } from '@/lib/date';
export { addDays, addMonths, toISODate, today };
export function endOfWeekISO() { return toISODate(addDays(startOfWeek(new Date()), 6)); }
