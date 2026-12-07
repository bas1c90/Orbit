import clsx from 'clsx';
import { DateField, SelectField, ToggleField, WeekdayPicker } from '@/components/ui/fields';
import { Icon } from '@/components/ui/Icon';
import type { Recurrence, RecurrenceFreq } from '@/types';
import { addDays, addDaysISO, parseDate, today } from '@/lib/date';
import { describeRecurrence, occurrences, weekdayPosition } from '@/lib/recurrence';

const UNIT: Record<RecurrenceFreq, [string, string]> = { daily: ['Tag', 'Tage'], weekly: ['Woche', 'Wochen'], monthly: ['Monat', 'Monate'], yearly: ['Jahr', 'Jahre'] };
const SHORT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

/** Zahlenfeld mit −/+ (frei eintippbar). */
export function StepperRow({ label, value, onChange, min = 1, max = 999, suffix }: { label: string; value: number; onChange: (n: number) => void; min?: number; max?: number; suffix?: string }) {
  const clamp = (n: number) => Math.min(max, Math.max(min, Math.round(n) || min));
  return (
    <div className="flex min-h-[44px] items-center gap-2 px-4 py-1.5">
      <span className="shrink-0 text-[17px]">{label}</span>
      <div className="ml-auto flex items-center gap-1.5">
        <button type="button" aria-label="Weniger" disabled={value <= min} onClick={() => onChange(clamp(value - 1))} className="tap grid h-8 w-8 place-items-center rounded-full bg-fill/15 text-accent disabled:opacity-30"><Icon name="Minus" size={18} strokeWidth={2.5} /></button>
        <input inputMode="numeric" pattern="[0-9]*" aria-label={label} value={value}
          onChange={(e) => { const n = parseInt(e.target.value.replace(/\D/g, ''), 10); if (!Number.isNaN(n)) onChange(Math.min(max, n)); }}
          onBlur={() => onChange(clamp(value))}
          className="h-8 w-14 rounded-lg bg-fill/15 text-center text-[17px] tabular-nums outline-none" />
        <button type="button" aria-label="Mehr" disabled={value >= max} onClick={() => onChange(clamp(value + 1))} className="tap grid h-8 w-8 place-items-center rounded-full bg-fill/15 text-accent disabled:opacity-30"><Icon name="Plus" size={18} strokeWidth={2.5} /></button>
        {suffix && <span className="w-[4.5rem] text-[15px] text-label2">{suffix}</span>}
      </div>
    </div>
  );
}

function isoWeek(d: Date): number {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t.getTime() - y.getTime()) / 86400000 + 1) / 7);
}

/**
 * Wiederholung wie in Apple Kalender „Eigene“: beliebiges Intervall, Wochentage,
 * wechselnde Wochen (z. B. Mi / Do im Wechsel), monatlich nach Datum oder Wochentag, Ende nach Datum oder Anzahl.
 */
export function RecurrenceFields({ value, onChange, startDate }: { value?: Recurrence; onChange: (r?: Recurrence) => void; startDate?: string }) {
  const start = startDate || today();
  const startDay = parseDate(start).getDay();
  const freq = value?.freq ?? '';
  const n = value?.interval || 1;
  const alternating = !!value?.weekPattern && value.weekPattern.length > 1;
  const endMode = value?.count ? 'count' : value?.until ? 'date' : 'never';
  const pos = weekdayPosition(start);

  const setFreq = (v: RecurrenceFreq | 'none') => {
    if (v === 'none') return onChange(undefined);
    onChange({
      freq: v, interval: value?.interval || 1, until: value?.until, count: value?.count,
      byWeekday: v === 'weekly' ? (value?.byWeekday?.length ? value.byWeekday : [startDay]) : undefined,
      weekPattern: v === 'weekly' ? value?.weekPattern : undefined,
      monthlyBy: v === 'monthly' ? value?.monthlyBy || 'day' : undefined,
    });
  };

  const weekStart = addDays(parseDate(start), -((startDay + 6) % 7));
  const next = value ? occurrences(start, value, start, addDaysISO(start, 3 * 366), 6) : [];

  return (
    <>
      <SelectField<RecurrenceFreq | 'none'> label="Wiederholen" icon="Repeat" iconBg="ios-gray" value={freq || 'none'} onChange={setFreq}
        options={[{ value: 'none', label: 'Nie' }, { value: 'daily', label: 'Täglich' }, { value: 'weekly', label: 'Wöchentlich' }, { value: 'monthly', label: 'Monatlich' }, { value: 'yearly', label: 'Jährlich' }]} />
      {value && (
        <>
          <StepperRow label="Alle" value={n} max={365} suffix={UNIT[value.freq][n === 1 ? 0 : 1]} onChange={(v) => onChange({ ...value, interval: v })} />

          {value.freq === 'weekly' && (
            <>
              <ToggleField label="Wochen im Wechsel" checked={alternating}
                onChange={(on) => onChange(on
                  ? { ...value, weekPattern: [value.byWeekday?.length ? value.byWeekday : [startDay], [(startDay + 1) % 7]] }
                  : { ...value, byWeekday: value.weekPattern?.[0]?.length ? value.weekPattern[0] : value.byWeekday?.length ? value.byWeekday : [startDay], weekPattern: undefined })} />
              {!alternating ? (
                <WeekdayPicker value={value.byWeekday || []} onChange={(d) => onChange({ ...value, byWeekday: d })} />
              ) : (
                <div className="px-4 py-2">
                  <p className="mb-2 text-[13px] leading-snug text-label3">
                    Die Wochen wechseln sich der Reihe nach ab{n > 1 ? ` (jeweils mit ${n} Wochen Abstand)` : ''}. Woche 1 ist die Woche des Startdatums.
                  </p>
                  {value.weekPattern!.map((w, i) => {
                    const ws = addDays(weekStart, i * n * 7);
                    return (
                      <div key={i} className="mb-2 rounded-xl bg-fill/10 py-1">
                        <div className="flex items-center justify-between px-3 pt-1 text-[14px]">
                          <span className="font-semibold">Woche {i + 1} <span className="font-normal text-label3">· zuerst KW {isoWeek(ws)}</span></span>
                          {value.weekPattern!.length > 2 && (
                            <button type="button" aria-label={`Woche ${i + 1} entfernen`} className="grid h-8 w-8 place-items-center text-ios-red"
                              onClick={() => onChange({ ...value, weekPattern: value.weekPattern!.filter((_, j) => j !== i) })}><Icon name="Trash2" size={16} /></button>
                          )}
                        </div>
                        <WeekdayPicker value={w} onChange={(d) => onChange({ ...value, weekPattern: value.weekPattern!.map((x, j) => (j === i ? d : x)) })} />
                      </div>
                    );
                  })}
                  {value.weekPattern!.length < 8 && (
                    <button type="button" className="tap flex items-center gap-1.5 py-1.5 text-[15px] text-accent"
                      onClick={() => onChange({ ...value, weekPattern: [...value.weekPattern!, []] })}><Icon name="Plus" size={17} />Woche hinzufügen</button>
                  )}
                </div>
              )}
            </>
          )}

          {value.freq === 'monthly' && (
            <div className="flex flex-wrap gap-2 px-4 py-2.5" role="radiogroup" aria-label="Monatlich am">
              {([
                ['day', `Am ${parseDate(start).getDate()}.`],
                ...(pos.n <= 4 ? [['nth', `Am ${pos.n}. ${SHORT[pos.weekday]}`]] : []),
                ...(pos.isLast ? [['last', `Am letzten ${SHORT[pos.weekday]}`]] : []),
              ] as [Recurrence['monthlyBy'], string][]).map(([k, label]) => {
                const on = (value.monthlyBy || 'day') === k;
                return (
                  <button key={k} type="button" role="radio" aria-checked={on} onClick={() => onChange({ ...value, monthlyBy: k })}
                    className={clsx('tap rounded-full px-3.5 py-1.5 text-[15px]', on ? 'bg-accent text-white' : 'bg-fill/15 text-label2')}>{label}</button>
                );
              })}
            </div>
          )}

          <SelectField<'never' | 'date' | 'count'> label="Endet" value={endMode}
            onChange={(v) => onChange({ ...value, until: v === 'date' ? value.until || addDaysISO(start, 90) : undefined, count: v === 'count' ? value.count || 10 : undefined })}
            options={[{ value: 'never', label: 'Nie' }, { value: 'date', label: 'Am Datum' }, { value: 'count', label: 'Nach Anzahl' }]} />
          {endMode === 'date' && <DateField label="Endet am" clearable={false} value={value.until} onChange={(v) => v && onChange({ ...value, until: v })} min={start} />}
          {endMode === 'count' && <StepperRow label="Nach" value={value.count || 10} max={999} suffix={value.count === 1 ? 'Termin' : 'Terminen'} onChange={(v) => onChange({ ...value, count: v })} />}

          <div className="px-4 py-2.5 text-[13px] leading-snug" aria-live="polite">
            <p className="font-medium text-label2">{describeRecurrence(value, start)}</p>
            <p className="mt-0.5 text-label3">
              {next.length ? <>Nächste: {next.map((d) => { const x = parseDate(d); return `${SHORT[x.getDay()]} ${x.getDate()}.${x.getMonth() + 1}.${x.getFullYear() !== new Date().getFullYear() ? String(x.getFullYear()).slice(2) : ''}`; }).join(' · ')}</> : 'Diese Regel ergibt keine Termine.'}
            </p>
          </div>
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
