import { useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { Icon } from '@/components/ui/Icon';
import { useFeedback } from '@/components/ui/feedback';
import { useEditors } from '@/features/editors/EditorContext';
import { deleteEvent, deleteTask, newEvent, newTask, saveEvent, saveTask } from '@/db/repo';
import { parseQuick, type QuickResult } from '@/lib/quickParse';
import { describeRecurrence } from '@/lib/recurrence';
import { parseDate } from '@/lib/date';
import type { CalendarEvent, Task } from '@/types';

const EXAMPLES = [
  'Mo 05.07 um 13:00 Meeting',
  'morgen 9 Uhr Zahnarzt @Praxis Weber',
  'Fr 14:30–15:15 Call mit Team',
  'jeden Mittwoch 18 Uhr Training',
  'Mi und Do im Wechsel 19 Uhr Volleyball',
  'alle 3 Wochen Fr 8:00 Friseur 45 min',
  'Aufgabe: Steuer abgeben bis 31.7.',
];

function toEvent(r: QuickResult): Partial<CalendarEvent> {
  const d = r.date!;
  return { title: r.title, location: r.location || '', allDay: r.allDay, recurrence: r.recurrence,
    start: `${d}T${r.allDay ? '00:00' : r.start}`, end: `${d}T${r.allDay ? '00:00' : r.end}` };
}
function toTask(r: QuickResult): Partial<Task> {
  return { title: r.title, dueDate: r.date, recurrence: r.date ? r.recurrence : undefined, description: r.location ? `Ort: ${r.location}` : '' };
}

/**
 * Schnelleingabe in natürlicher Sprache: „Montag 05.07 um 13:00 Meeting“ wird direkt als Termin eingetragen.
 * Vor dem Speichern zeigt eine Vorschau, was erkannt wurde.
 */
export function QuickAdd({ className, compact }: { className?: string; compact?: boolean }) {
  const [text, setText] = useState('');
  const [kind, setKind] = useState<'auto' | 'event' | 'task'>('auto');
  const [help, setHelp] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const { toast } = useFeedback();
  const { openEvent, openTask } = useEditors();
  const parsed = useMemo(() => (text.trim() ? parseQuick(text) : null), [text]);
  const effKind = kind === 'auto' ? parsed?.kind ?? 'event' : kind;
  const canSave = !!parsed?.title && (effKind === 'task' || !!parsed.date);

  const reset = () => { setText(''); setKind('auto'); };
  const submit = async () => {
    if (!parsed) return;
    if (!parsed.title) { toast('Bitte noch einen Titel angeben', { icon: 'AlertCircle' }); return; }
    if (effKind === 'event') {
      if (!parsed.date) { toast('Kein Datum erkannt – z. B. „morgen“ oder „05.07“', { icon: 'AlertCircle' }); return; }
      const ev = newEvent(toEvent(parsed));
      await saveEvent(ev);
      toast(`Termin „${ev.title}“ eingetragen`, { icon: 'CalendarCheck', action: { label: 'Rückgängig', onClick: () => deleteEvent(ev.id) } });
    } else {
      const t = newTask(toTask(parsed));
      await saveTask(t);
      toast(`Aufgabe „${t.title}“ angelegt`, { icon: 'CheckCircle2', action: { label: 'Rückgängig', onClick: () => deleteTask(t.id) } });
    }
    reset();
  };
  const details = () => {
    if (!parsed) return;
    if (effKind === 'event') openEvent(parsed.date ? toEvent(parsed) : { title: parsed.title, location: parsed.location || '' });
    else openTask(toTask(parsed));
    reset();
  };

  const dateLine = parsed?.date
    ? `${parseDate(parsed.date).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: parseDate(parsed.date).getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined })}`
      + (effKind === 'event' ? (parsed.allDay ? ' · ganztägig' : ` · ${parsed.start}–${parsed.end} Uhr`) : parsed.start ? ` · ${parsed.start} Uhr` : '')
    : effKind === 'task' ? 'Ohne Fälligkeit' : 'Kein Datum erkannt';

  return (
    <section className={clsx('card overflow-hidden', className)} aria-label="Schnell eintragen">
      <form className="flex items-center gap-2 px-3" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <Icon name="Sparkles" size={18} className="shrink-0 text-accent" />
        <input ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} enterKeyHint="done" autoComplete="off" autoCorrect="off" spellCheck={false}
          aria-label="Schnell eintragen" placeholder={compact ? 'Schnell eintragen …' : 'z. B. „Mo 13:00 Meeting“'}
          className="h-12 min-w-0 flex-1 bg-transparent text-[17px] outline-none placeholder:text-label3 focus-visible:outline-none" />
        {text ? (
          <button type="button" aria-label="Eingabe löschen" onClick={() => { reset(); inputRef.current?.focus(); }} className="grid h-9 w-8 place-items-center text-label3"><Icon name="XCircle" size={18} /></button>
        ) : (
          <button type="button" aria-label="Beispiele anzeigen" aria-expanded={help} onClick={() => setHelp((h) => !h)} className="grid h-9 w-8 place-items-center text-label3"><Icon name="Info" size={18} /></button>
        )}
      </form>

      {!parsed && help && (
        <div className="border-t border-sep/20 px-4 py-3 text-[14px] dark:border-sep/40">
          <p className="mb-2 text-label3">Einfach so schreiben, wie du es sagen würdest. Antippen zum Ausprobieren:</p>
          <div className="flex flex-wrap gap-1.5">
            {EXAMPLES.map((e) => (
              <button key={e} type="button" onClick={() => { setText(e); inputRef.current?.focus(); }} className="tap rounded-full bg-fill/15 px-3 py-1 text-[13px] text-label2">{e}</button>
            ))}
          </div>
          <p className="mt-2 text-[12px] leading-snug text-label3">Erkannt werden Datum, Wochentag, „heute/morgen“, Uhrzeit oder Zeitraum, Dauer („45 min“), Ort mit @, Wiederholungen („jeden Mo“, „alle 2 Wochen“, „im Wechsel“) und „Aufgabe:“.</p>
        </div>
      )}

      {parsed && (
        <div className="border-t border-sep/20 px-4 pb-3 pt-2.5 dark:border-sep/40" aria-live="polite">
          <div className="mb-2 flex gap-1.5" role="radiogroup" aria-label="Art">
            {(['event', 'task'] as const).map((k) => (
              <button key={k} type="button" role="radio" aria-checked={effKind === k} onClick={() => setKind(k)}
                className={clsx('tap flex items-center gap-1 rounded-full px-3 py-1 text-[13px] font-medium', effKind === k ? 'bg-accent text-white' : 'bg-fill/15 text-label2')}>
                <Icon name={k === 'event' ? 'Calendar' : 'CircleCheck'} size={14} />{k === 'event' ? 'Termin' : 'Aufgabe'}
              </button>
            ))}
          </div>
          <p className={clsx('text-[17px] font-semibold leading-snug', !parsed.title && 'text-label3')}>{parsed.title || 'Titel fehlt noch'}</p>
          <p className={clsx('mt-0.5 flex items-center gap-1.5 text-[14px]', parsed.date || effKind === 'task' ? 'text-label2' : 'text-ios-orange')}>
            <Icon name="Clock" size={14} className="shrink-0" /><span className="first-letter:uppercase">{dateLine}</span>
          </p>
          {parsed.recurrence && (effKind === 'event' || parsed.date) && (
            <p className="mt-0.5 flex items-center gap-1.5 text-[14px] text-label2"><Icon name="Repeat" size={14} className="shrink-0" />{describeRecurrence(parsed.recurrence, parsed.date)}</p>
          )}
          {parsed.location && <p className="mt-0.5 flex items-center gap-1.5 text-[14px] text-label2"><Icon name="MapPin" size={14} className="shrink-0" />{parsed.location}</p>}
          {parsed.notes.map((n) => <p key={n} className="mt-1 flex items-start gap-1.5 text-[13px] text-ios-orange"><Icon name="AlertTriangle" size={14} className="mt-px shrink-0" />{n}</p>)}
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={details} className="tap h-10 flex-1 rounded-xl bg-fill/15 text-[15px] font-medium text-accent">Details …</button>
            <button type="button" onClick={submit} disabled={!canSave} className="tap h-10 flex-[2] rounded-xl bg-accent text-[15px] font-semibold text-white disabled:opacity-40">Eintragen</button>
          </div>
        </div>
      )}
    </section>
  );
}
