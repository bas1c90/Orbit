import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db/db';
import { saveChecklist } from '@/db/repo';
import { guessStyle, newChecklist } from '@/lib/checklists';
import { uid } from '@/lib/id';
import clsx from 'clsx';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Page } from '@/components/layout/Page';
import { Icon } from '@/components/ui/Icon';
import { useFeedback } from '@/components/ui/feedback';
import { haptic } from '@/components/ui/primitives';
import { useEditors } from '@/features/editors/EditorContext';
import { deleteEvent, deleteNote, deleteTask, newEvent, newNote, newTask, saveEvent, saveNote, saveTask } from '@/db/repo';
import { interpretAll, type CaptureItem, type CaptureKind } from '@/lib/capture';
import { describeRecurrence } from '@/lib/recurrence';
import { parseDate } from '@/lib/date';
import { attachSpeechSink, clearSpeechError, speechSupported, startSpeech, stopSpeech, useSpeech } from '@/lib/speech';
import type { CalendarEvent, Checklist, Note, Task } from '@/types';

const EXAMPLES = [
  'Montag 18 Uhr Meeting mit Jonas',
  'morgen halb acht Zahnarzt @Praxis Weber',
  'Erinnere mich, dass ich bis Freitag die Steuer abgebe',
  'jeden Mittwoch 18 Uhr Training',
  'Notiz: Messwerte als CSV exportieren',
  'Checkliste Gym: Handtuch, Trinkflasche, Kopfhörer',
];

const KIND: Record<CaptureKind, { label: string; icon: string; color: string }> = {
  event: { label: 'Termin', icon: 'Calendar', color: 'bg-ios-red' },
  task: { label: 'Aufgabe', icon: 'CircleCheck', color: 'bg-ios-blue' },
  note: { label: 'Notiz', icon: 'StickyNote', color: 'bg-ios-yellow' },
  checklist: { label: 'Checkliste', icon: 'ListChecks', color: 'bg-ios-teal' },
};

function toEvent(i: CaptureItem): Partial<CalendarEvent> {
  const p = i.parsed, d = p.date!;
  return { title: i.title, location: p.location || '', allDay: p.allDay, recurrence: p.recurrence,
    start: `${d}T${p.allDay ? '00:00' : p.start}`, end: `${d}T${p.allDay ? '00:00' : p.end}` };
}
function toTask(i: CaptureItem): Partial<Task> {
  const p = i.parsed;
  return { title: i.title, dueDate: p.date, dueTime: p.date && p.start ? p.start : undefined, recurrence: p.date ? p.recurrence : undefined, description: p.location ? `Ort: ${p.location}` : '' };
}
function toNote(i: CaptureItem): Partial<Note> { return { text: i.title }; }

const valid = (i: CaptureItem) => !!i.title && (i.kind !== 'event' || !!i.parsed.date) && (i.kind !== 'checklist' || !!i.list?.items.length);
const findList = (lists: Checklist[] | undefined, name: string) => lists?.find((l) => l.title.trim().toLowerCase() === name.trim().toLowerCase());
const newItems = (l: Checklist | undefined, items: string[]) => items.filter((x) => !l?.items.some((i) => i.text.toLowerCase() === x.toLowerCase()));

function whenLine(i: CaptureItem): string {
  const p = i.parsed;
  if (i.kind === 'note' || i.kind === 'checklist') return '';
  if (!p.date) return i.kind === 'event' ? 'Kein Datum erkannt – bitte ergänzen' : 'Ohne Fälligkeit';
  const d = parseDate(p.date);
  const s = d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: d.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined });
  if (i.kind === 'event') return s + (p.allDay ? ' · ganztägig' : ` · ${p.start}–${p.end} Uhr`);
  return `Fällig ${s}${p.start ? ` · ${p.start} Uhr` : ''}`;
}

/**
 * Eingabe: einfach losschreiben oder -sprechen. Jede Zeile bzw. jeder Satz wird als Termin, Aufgabe oder Notiz erkannt,
 * in einer Vorschau angezeigt und mit einem Tippen eingetragen.
 */
export function CapturePage() {
  const [text, setText] = useState('');
  const [kinds, setKinds] = useState<Record<string, CaptureKind>>({});
  const [removed, setRemoved] = useState<string[]>([]);
  const [recent, setRecent] = useState<{ kind: CaptureKind; title: string; to: string }[]>([]);
  const ta = useRef<HTMLTextAreaElement>(null);
  const speech = useSpeech();
  const { toast } = useFeedback();
  const { openEvent, openTask, openNote, editChecklist } = useEditors();
  const lists = useLiveQuery(() => db.checklists.toArray(), []);
  const loc = useLocation();
  const navigate = useNavigate();

  // Erkannte Sprache an den Text anhängen
  useEffect(() => attachSpeechSink((t) => setText((x) => (x.trim() ? `${x.trimEnd()}\n${t}` : t))), []);
  // Tastatur übernehmen (iOS: siehe primeKeyboard) bzw. Mikrofon über ?mic=1
  useEffect(() => {
    const p = new URLSearchParams(loc.search);
    if (p.get('mic')) navigate(loc.pathname, { replace: true });
    else setTimeout(() => ta.current?.focus({ preventScroll: true }), 60);
    return () => stopSpeech();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Höhe des Textfelds an den Inhalt anpassen
  useEffect(() => {
    const el = ta.current; if (!el) return;
    el.style.height = 'auto'; el.style.height = `${Math.min(Math.max(el.scrollHeight, 132), Math.round(window.innerHeight * 0.45))}px`;
  }, [text]);

  const items = useMemo(() => interpretAll(text).filter((i) => !removed.includes(i.source))
    .map((i) => (kinds[i.source] ? { ...i, kind: kinds[i.source] } : i))
    .map((i) => (i.kind === 'note' && kinds[i.source] ? { ...i, title: i.source } : i)), [text, kinds, removed]);
  const ok = items.filter(valid);

  const reset = () => { setText(''); setKinds({}); setRemoved([]); };
  const saveAll = async () => {
    if (!ok.length) return;
    haptic(12);
    const undo: (() => Promise<void>)[] = [];
    const done: typeof recent = [];
    for (const i of ok) {
      if (i.kind === 'event') { const e = newEvent(toEvent(i)); await saveEvent(e); undo.push(() => deleteEvent(e.id)); done.push({ kind: 'event', title: e.title, to: '/planung/kalender' }); }
      else if (i.kind === 'task') { const t = newTask(toTask(i)); await saveTask(t); undo.push(() => deleteTask(t.id)); done.push({ kind: 'task', title: t.title, to: '/planung/aufgaben' }); }
      else if (i.kind === 'checklist' && i.list) {
        const existing = findList(lists, i.list.name);
        if (existing) {
          const add = newItems(existing, i.list.items).map((text) => ({ id: uid(), text }));
          await saveChecklist({ ...existing, items: [...existing.items, ...add] });
          undo.push(async () => { const cur = await db.checklists.get(existing.id); if (cur) await saveChecklist({ ...cur, items: cur.items.filter((x) => !add.some((a) => a.id === x.id)) }); });
          done.push({ kind: 'checklist', title: `${existing.title} (+${add.length})`, to: `/planung/checklisten?open=${existing.id}` });
        } else {
          const c = newChecklist({ title: i.list.name, ...guessStyle(i.list.name), items: i.list.items.map((text) => ({ id: uid(), text })) });
          await saveChecklist(c); undo.push(async () => { await db.checklists.delete(c.id); });
          done.push({ kind: 'checklist', title: c.title, to: `/planung/checklisten?open=${c.id}` });
        }
      }
      else { const n = newNote(toNote(i)); await saveNote(n); undo.push(() => deleteNote(n.id)); done.push({ kind: 'note', title: n.text, to: '/planung/notizen' }); }
    }
    const skipped = items.length - ok.length;
    toast(`${ok.length === 1 ? '1 Eintrag' : `${ok.length} Einträge`} gespeichert${skipped ? ` · ${skipped} unvollständig` : ''}`,
      { icon: 'CheckCircle2', action: { label: 'Rückgängig', onClick: () => { undo.forEach((u) => u()); setRecent((r) => r.slice(done.length)); } } });
    setRecent((r) => [...done, ...r].slice(0, 8));
    // Unvollständige Einträge bleiben zum Nachbessern stehen
    setText(items.filter((i) => !valid(i)).map((i) => i.source).join('\n'));
    setKinds({}); setRemoved([]);
  };
  const edit = (i: CaptureItem) => {
    if (i.kind === 'event') openEvent(i.parsed.date ? toEvent(i) : { title: i.title, location: i.parsed.location || '' });
    else if (i.kind === 'task') openTask(toTask(i));
    else if (i.kind === 'checklist' && i.list) {
      const ex = findList(lists, i.list.name);
      if (ex) { void saveChecklist({ ...ex, items: [...ex.items, ...newItems(ex, i.list.items).map((text) => ({ id: uid(), text }))] }).then(() => editChecklist({ id: ex.id })); }
      else editChecklist({ title: i.list.name, ...guessStyle(i.list.name), items: i.list.items.map((text) => ({ id: uid(), text })) });
    }
    else openNote(toNote(i));
    setRemoved((r) => [...r, i.source]);
  };

  return (
    <Page title="Eingabe" subtitle="Schreib oder sprich einfach los – Orbit sortiert es ein.">
      <section className="card overflow-hidden" aria-label="Eingabe">
        <textarea ref={ta} value={text} onChange={(e) => setText(e.target.value)} aria-label="Was steht an?"
          placeholder={'Was steht an?\nz. B. „Montag 18 Uhr Meeting mit Jonas“'}
          className="block w-full resize-none bg-transparent px-4 pt-3.5 text-[18px] leading-relaxed outline-none placeholder:text-label3 focus-visible:outline-none" />
        {speech.interim && <p className="px-4 pb-1 text-[17px] italic text-label3" aria-live="polite">{speech.interim} …</p>}
        <div className="flex items-center gap-2 px-3 pb-3 pt-1">
          <button type="button" onClick={() => (speech.listening ? stopSpeech() : startSpeech())}
            aria-label={speech.listening ? 'Aufnahme beenden' : 'Sprechen'} aria-pressed={speech.listening}
            className={clsx('tap flex h-11 items-center gap-2 rounded-full px-4 text-[15px] font-semibold text-white', speech.listening ? 'animate-pulse bg-ios-red' : 'bg-accent')}>
            <Icon name={speech.listening ? 'Square' : 'Mic'} size={18} />{speech.listening ? 'Stopp' : 'Sprechen'}
          </button>
          <span className="flex-1" />
          {text && <button type="button" onClick={() => { reset(); ta.current?.focus(); }} className="tap h-11 rounded-full px-3 text-[15px] text-label3">Leeren</button>}
        </div>
      </section>
      {speech.error && (
        <p className="mt-2 flex items-start gap-2 px-1 text-[14px] text-ios-orange" role="status">
          <Icon name="MicOff" size={16} className="mt-0.5 shrink-0" /><span className="flex-1">{speech.error}</span>
          <button onClick={clearSpeechError} aria-label="Hinweis schließen" className="text-label3"><Icon name="XCircle" size={16} /></button>
        </p>
      )}
      {!speechSupported && !speech.error && <p className="mt-2 px-1 text-[13px] text-label3">Tipp: Zum Sprechen das Mikrofon-Symbol auf der Tastatur verwenden.</p>}

      {items.length > 0 ? (
        <>
          <h2 className="mb-1.5 mt-6 px-4 text-[13px] uppercase tracking-wide text-label3">Erkannt ({items.length})</h2>
          <ul className="space-y-2.5">
            {items.map((i) => {
              const p = i.parsed;
              return (
                <li key={i.id} className="card p-3.5">
                  <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Art">
                    {(Object.keys(KIND) as CaptureKind[]).filter((k) => k !== 'checklist' || i.list).map((k) => (
                      <button key={k} type="button" role="radio" aria-checked={i.kind === k} onClick={() => setKinds((x) => ({ ...x, [i.source]: k }))}
                        className={clsx('tap flex items-center gap-1 rounded-full px-2.5 py-1 text-[13px] font-medium', i.kind === k ? `${KIND[k].color} text-white` : 'bg-fill/15 text-label2')}>
                        <Icon name={KIND[k].icon} size={13} />{KIND[k].label}
                      </button>
                    ))}
                    <span className="flex-1" />
                    <button type="button" aria-label="Verwerfen" onClick={() => setRemoved((r) => [...r, i.source])} className="grid h-8 w-8 place-items-center text-label3"><Icon name="XCircle" size={18} /></button>
                  </div>
                  <p className={clsx('mt-2 text-[17px] font-semibold leading-snug', i.kind === 'note' && 'font-normal', !i.title && 'text-label3')}>{i.title || 'Titel fehlt noch'}</p>
                  {i.kind === 'checklist' && i.list && (() => {
                    const ex = findList(lists, i.list.name);
                    const add = newItems(ex, i.list.items);
                    return (
                      <>
                        <p className="mt-0.5 flex items-center gap-1.5 text-[14px] text-label2"><Icon name="ListChecks" size={14} className="shrink-0" />{ex ? `${add.length} neue Punkte für „${ex.title}“` : `Neue Checkliste mit ${i.list.items.length} Punkten`}</p>
                        <p className="mt-1 flex flex-wrap gap-1">{i.list.items.map((x) => <span key={x} className={clsx('rounded-full px-2 py-0.5 text-[13px]', add.includes(x) ? 'bg-ios-teal/15 text-label' : 'bg-fill/15 text-label3 line-through')}>{x}</span>)}</p>
                      </>
                    );
                  })()}
                  {whenLine(i) && <p className={clsx('mt-0.5 flex items-center gap-1.5 text-[14px] first-letter:uppercase', valid(i) ? 'text-label2' : 'text-ios-orange')}><Icon name="Clock" size={14} className="shrink-0" />{whenLine(i)}</p>}
                  {p.recurrence && i.kind !== 'note' && p.date && <p className="mt-0.5 flex items-center gap-1.5 text-[14px] text-label2"><Icon name="Repeat" size={14} className="shrink-0" />{describeRecurrence(p.recurrence, p.date)}</p>}
                  {p.location && i.kind !== 'note' && <p className="mt-0.5 flex items-center gap-1.5 text-[14px] text-label2"><Icon name="MapPin" size={14} className="shrink-0" />{p.location}</p>}
                  {i.kind !== 'note' && p.notes.map((n) => <p key={n} className="mt-1 flex items-start gap-1.5 text-[13px] text-ios-orange"><Icon name="AlertTriangle" size={14} className="mt-px shrink-0" />{n}</p>)}
                  <button type="button" onClick={() => edit(i)} className="mt-2 text-[14px] font-medium text-accent">Details bearbeiten …</button>
                </li>
              );
            })}
          </ul>
          <div className="sticky bottom-[calc(50px+env(safe-area-inset-bottom)+12px)] z-10 mt-4 md:bottom-6">
            <button type="button" onClick={saveAll} disabled={!ok.length}
              className="tap h-12 w-full rounded-2xl bg-accent text-[17px] font-semibold text-white shadow-lg disabled:opacity-40">
              {ok.length === items.length ? (ok.length === 1 ? 'Eintragen' : `Alle ${ok.length} eintragen`) : `${ok.length} von ${items.length} eintragen`}
            </button>
          </div>
        </>
      ) : (
        <div className="mt-6">
          <h2 className="mb-1.5 px-4 text-[13px] uppercase tracking-wide text-label3">So geht’s</h2>
          <div className="card p-4 text-[15px] leading-relaxed text-label2">
            <p>Mehrere Dinge auf einmal? Einfach neue Zeile, Punkt oder „und dann“.</p>
            <p className="mt-1">Mit Datum oder Uhrzeit wird’s ein <b className="text-label">Termin</b>, ohne eine <b className="text-label">Aufgabe</b>, mit „Notiz:“ eine <b className="text-label">Notiz</b>, mit „Checkliste Gym: …“ eine <b className="text-label">Checkliste</b> – vor dem Speichern kannst du alles ändern.</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {EXAMPLES.map((e) => (
                <button key={e} type="button" onClick={() => setText((x) => (x.trim() ? `${x.trimEnd()}\n${e}` : e))} className="tap rounded-full bg-fill/15 px-3 py-1 text-[13px] text-label2">{e}</button>
              ))}
            </div>
          </div>
        </div>
      )}

      {recent.length > 0 && (
        <>
          <h2 className="mb-1.5 mt-6 px-4 text-[13px] uppercase tracking-wide text-label3">Gerade eingetragen</h2>
          <ul className="card divide-y divide-sep/20 dark:divide-sep/40">
            {recent.map((r, n) => (
              <li key={n}>
                <Link to={r.to} className="row-tap flex items-center gap-3 px-4 py-2.5">
                  <span className={clsx('grid h-7 w-7 shrink-0 place-items-center rounded-lg text-white', KIND[r.kind].color)}><Icon name={KIND[r.kind].icon} size={15} /></span>
                  <span className="min-w-0 flex-1 truncate text-[15px]">{r.title}</span>
                  <Icon name="ChevronRight" size={16} className="text-label3" />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="h-6" />
    </Page>
  );
}
