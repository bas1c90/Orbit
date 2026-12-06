import clsx from 'clsx';
import type { ReactNode } from 'react';
import { Icon } from './Icon';
import { Toggle } from './primitives';
import { tone } from '@/lib/meta';

/** Formularfelder im Stil iOS-Einstellungen. Werden innerhalb von <List> verwendet. */
export function TextField({ value, onChange, placeholder, label, autoFocus, error, type = 'text', inputMode, maxLength = 300 }: {
  value: string; onChange: (v: string) => void; placeholder?: string; label?: string; autoFocus?: boolean; error?: string; type?: string; inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode']; maxLength?: number;
}) {
  return (
    <label className="block px-4 py-2.5">
      {label && <span className="sr-only">{label}</span>}
      <input data-autofocus={autoFocus || undefined} className="input h-7 text-[17px]" value={value} onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder} aria-label={label || placeholder} aria-invalid={!!error} type={type} inputMode={inputMode} maxLength={maxLength} />
      {error && <span className="mt-1 flex items-center gap-1 text-[13px] text-ios-red"><Icon name="AlertCircle" size={14} />{error}</span>}
    </label>
  );
}

export function TextArea({ value, onChange, placeholder, rows = 3, label }: { value: string; onChange: (v: string) => void; placeholder?: string; rows?: number; label?: string }) {
  return (
    <label className="block px-4 py-2.5">
      <span className="sr-only">{label || placeholder}</span>
      <textarea className="input resize-none text-[17px] leading-snug" rows={rows} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} maxLength={5000} />
    </label>
  );
}

function FieldRow({ label, children, icon, iconBg }: { label: ReactNode; children: ReactNode; icon?: string; iconBg?: string }) {
  return (
    <div className="flex min-h-[44px] items-center gap-3 px-4 py-1.5">
      {icon && <span className={clsx('grid h-[29px] w-[29px] shrink-0 place-items-center rounded-[7px] text-white', iconBg ? tone(iconBg).bg : 'bg-accent')}><Icon name={icon} size={17} /></span>}
      <span className="flex-1 text-[17px]">{label}</span>
      {children}
    </div>
  );
}

export function SelectField<T extends string>({ label, value, onChange, options, icon, iconBg }: {
  label: ReactNode; value: T | ''; onChange: (v: T) => void; options: { value: T | ''; label: string }[]; icon?: string; iconBg?: string;
}) {
  return (
    <FieldRow label={label} icon={icon} iconBg={iconBg}>
      <div className="relative flex items-center text-label3">
        <select className="appearance-none bg-transparent pr-5 text-right text-[17px] text-label3 outline-none max-w-[200px] truncate" value={value}
          onChange={(e) => onChange(e.target.value as T)} aria-label={typeof label === 'string' ? label : undefined}>
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <Icon name="ChevronsUpDown" size={14} className="pointer-events-none absolute right-0" />
      </div>
    </FieldRow>
  );
}

export function DateField({ label, value, onChange, type = 'date', icon, iconBg, clearable = true, min }: {
  label: ReactNode; value?: string; onChange: (v: string | undefined) => void; type?: 'date' | 'time' | 'datetime-local'; icon?: string; iconBg?: string; clearable?: boolean; min?: string;
}) {
  return (
    <FieldRow label={label} icon={icon} iconBg={iconBg}>
      <div className="flex items-center gap-1">
        <input type={type} value={value || ''} min={min} onChange={(e) => onChange(e.target.value || undefined)}
          aria-label={typeof label === 'string' ? label : undefined}
          className="rounded-md bg-fill/15 px-2 py-1 text-[16px] text-label outline-none [color-scheme:inherit]" />
        {clearable && value && (
          <button type="button" aria-label="Entfernen" onClick={() => onChange(undefined)} className="grid h-8 w-8 place-items-center text-label3"><Icon name="XCircle" size={18} /></button>
        )}
      </div>
    </FieldRow>
  );
}

export function ToggleField({ label, checked, onChange, icon, iconBg, children }: { label: ReactNode; checked: boolean; onChange: (v: boolean) => void; icon?: string; iconBg?: string; children?: ReactNode }) {
  return (
    <FieldRow label={label} icon={icon} iconBg={iconBg}>
      {children}
      <ToggleInline checked={checked} onChange={onChange} label={typeof label === 'string' ? label : undefined} />
    </FieldRow>
  );
}

function ToggleInline(p: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return <Toggle {...p} />;
}

export function SliderField({ label, value, onChange, min = 0, max = 100, step = 5, suffix = '%' }: { label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; suffix?: string }) {
  return (
    <div className="px-4 py-2.5">
      <div className="mb-1 flex justify-between text-[17px]"><span>{label}</span><span className="tabular-nums text-label3">{value}{suffix}</span></div>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label={label}
        className="w-full accent-[rgb(var(--accent))]" />
    </div>
  );
}

export function WeekdayPicker({ value, onChange }: { value: number[]; onChange: (v: number[]) => void }) {
  const days = [1, 2, 3, 4, 5, 6, 0];
  const names = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
  return (
    <div className="flex justify-between gap-1 px-4 py-2.5" role="group" aria-label="Wochentage">
      {days.map((d) => {
        const on = value.includes(d);
        return (
          <button key={d} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== d) : [...value, d])}
            className={clsx('tap h-9 w-9 rounded-full text-[14px] font-semibold', on ? 'bg-accent text-white' : 'bg-fill/15 text-label2')}>
            {names[d]}
          </button>
        );
      })}
    </div>
  );
}
