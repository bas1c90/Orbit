import { DateField, SelectField } from '@/components/ui/fields';
import { WeekdayPicker } from '@/components/ui/fields';
import type { Recurrence, RecurrenceFreq } from '@/types';
import { parseDate } from '@/lib/date';

export function RecurrenceFields({ value, onChange, startDate }: { value?: Recurrence; onChange: (r?: Recurrence) => void; startDate?: string }) {
  const freq = value?.freq ?? '';
  return (
    <>
      <SelectField<RecurrenceFreq | 'none'> label="Wiederholen" icon="Repeat" iconBg="ios-gray" value={freq || 'none'}
        onChange={(v) => onChange(v === 'none' ? undefined : { freq: v, interval: value?.interval || 1, byWeekday: v === 'weekly' ? (value?.byWeekday?.length ? value.byWeekday : startDate ? [parseDate(startDate).getDay()] : [1]) : undefined, until: value?.until })}
        options={[{ value: 'none', label: 'Nie' }, { value: 'daily', label: 'Täglich' }, { value: 'weekly', label: 'Wöchentlich' }, { value: 'monthly', label: 'Monatlich' }, { value: 'yearly', label: 'Jährlich' }]} />
      {value && (
        <>
          <SelectField label="Intervall" value={String(value.interval)} onChange={(v) => onChange({ ...value, interval: Number(v) })}
            options={[1, 2, 3, 4, 6].map((n) => ({ value: String(n), label: n === 1 ? 'Jedes Mal' : `Alle ${n}` }))} />
          {value.freq === 'weekly' && <WeekdayPicker value={value.byWeekday || []} onChange={(d) => onChange({ ...value, byWeekday: d })} />}
          <DateField label="Endet am" value={value.until} onChange={(v) => onChange({ ...value, until: v })} min={startDate} />
        </>
      )}
    </>
  );
}

export const REMINDER_OPTIONS = [
  { value: '', label: 'Keine' },
  { value: '0', label: 'Zum Zeitpunkt' },
  { value: '10', label: '10 Min. vorher' },
  { value: '30', label: '30 Min. vorher' },
  { value: '60', label: '1 Std. vorher' },
  { value: '1440', label: '1 Tag vorher' },
  { value: '2880', label: '2 Tage vorher' },
];

export function prioOptions() {
  return [
    { value: 'low' as const, label: 'Niedrig' }, { value: 'medium' as const, label: 'Mittel' },
    { value: 'high' as const, label: 'Hoch' }, { value: 'critical' as const, label: 'Kritisch' },
  ];
}
