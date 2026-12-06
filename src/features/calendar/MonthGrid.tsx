import clsx from 'clsx';
import { addDays, startOfMonth, startOfWeek, toISODate, today } from '@/lib/date';
import { tone } from '@/lib/meta';

/** Monatsraster im Stil von Apple Kalender. `dots` liefert farbige Punkte je Tag. */
export function MonthGrid({ month, selected, onSelect, dots, large, renderDay }: {
  month: Date; selected: string; onSelect: (iso: string) => void; dots: (iso: string) => string[]; large?: boolean;
  renderDay?: (iso: string) => React.ReactNode;
}) {
  const first = startOfMonth(month);
  const start = startOfWeek(first);
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const weeks = days[35].getMonth() !== month.getMonth() ? 5 : 6;
  const t = today();
  return (
    <div role="grid" aria-label="Monat">
      <div className="grid grid-cols-7 pb-1 text-center text-[12px] font-medium text-label3" role="row">
        {['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((d) => <div key={d} role="columnheader">{d}</div>)}
      </div>
      <div className={clsx('grid grid-cols-7', large && 'md:border-l md:border-t md:border-sep/25')}>
        {days.slice(0, weeks * 7).map((d) => {
          const iso = toISODate(d);
          const inMonth = d.getMonth() === month.getMonth();
          const isSel = iso === selected;
          const isToday = iso === t;
          const ds = dots(iso);
          return (
            <button key={iso} type="button" role="gridcell" aria-selected={isSel} aria-label={d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}
              onClick={() => onSelect(iso)}
              className={clsx('flex flex-col items-center py-1', large ? 'min-h-[52px] md:min-h-[104px] md:items-stretch md:border-b md:border-r md:border-sep/25 md:p-1.5 md:text-left md:hover:bg-fill/10' : 'min-h-[48px]')}>
              <span className={clsx('grid h-8 w-8 place-items-center rounded-full text-[17px] tabular-nums md:text-[15px]',
                large && 'md:h-7 md:w-7 md:self-end',
                isSel ? (isToday ? 'bg-ios-red font-semibold text-white' : 'bg-label font-semibold text-bg') : isToday ? 'font-semibold text-ios-red' : inMonth ? 'text-label' : 'text-label3/50')}>
                {d.getDate()}
              </span>
              {large && renderDay ? (
                <>
                  <span className="mt-1 flex h-1.5 justify-center gap-0.5 md:hidden">{ds.slice(0, 3).map((c, i) => <span key={i} className={clsx('h-1.5 w-1.5 rounded-full', tone(c).bg)} />)}</span>
                  <div className="hidden min-w-0 md:block">{renderDay(iso)}</div>
                </>
              ) : (
                <span className="mt-1 flex h-1.5 gap-0.5">{ds.slice(0, 3).map((c, i) => <span key={i} className={clsx('h-1.5 w-1.5 rounded-full', tone(c).bg, !inMonth && 'opacity-40')} />)}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
