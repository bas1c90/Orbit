import { useEffect, useState } from 'react';
import { Sheet, SheetButton } from '@/components/ui/Sheet';
import { List, Button } from '@/components/ui/primitives';
import { DateField, SelectField, TextArea, TextField, ToggleField } from '@/components/ui/fields';
import { useFeedback } from '@/components/ui/feedback';
import { db } from '@/db/db';
import { deleteEvent, newEvent, saveEvent } from '@/db/repo';
import { EVENT_CATEGORY } from '@/lib/meta';
import { parseDateTime, toLocalDateTime } from '@/lib/date';
import type { CalendarEvent, EventCategory } from '@/types';
import { RecurrenceFields, REMINDER_OPTIONS } from './shared';

export function EventEditor({ initial, onClose }: { initial: Partial<CalendarEvent>; onClose: () => void }) {
  const [ev, setEv] = useState<CalendarEvent | null>(null);
  const [isNew, setIsNew] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { toast, confirm } = useFeedback();

  useEffect(() => {
    (async () => {
      const existing = initial.id ? await db.events.get(initial.id) : undefined;
      setIsNew(!existing);
      setEv(existing ? { ...existing } : newEvent(initial));
    })();
  }, [initial]);
  if (!ev) return null;
  const set = <K extends keyof CalendarEvent>(k: K, v: CalendarEvent[K]) => setEv((e) => (e ? { ...e, [k]: v } : e));

  const setStart = (v?: string) => {
    if (!v) return;
    // Dauer beibehalten
    const dur = parseDateTime(ev.end).getTime() - parseDateTime(ev.start).getTime();
    const s = ev.allDay ? `${v}T00:00` : v;
    setEv({ ...ev, start: s, end: toLocalDateTime(new Date(parseDateTime(s).getTime() + Math.max(dur, ev.allDay ? 0 : 1800000))) });
  };

  const save = async () => {
    const e: Record<string, string> = {};
    if (!ev.title.trim()) e.title = 'Bitte einen Titel eingeben.';
    if (ev.end < ev.start) e.time = 'Das Ende liegt vor dem Beginn.';
    if (ev.recurrence?.freq === 'weekly' && !ev.recurrence.byWeekday?.length) e.time = 'Bitte mindestens einen Wochentag wählen.';
    setErrors(e);
    if (Object.keys(e).length) return;
    await saveEvent({ ...ev, title: ev.title.trim() });
    toast(isNew ? 'Termin erstellt' : 'Gespeichert', { icon: 'CalendarCheck' });
    onClose();
  };
  const remove = async () => {
    if (await confirm({ title: 'Termin löschen?', message: ev.recurrence ? 'Alle Wiederholungen dieses Termins werden gelöscht.' : undefined, confirmLabel: 'Löschen', destructive: true })) {
      await deleteEvent(ev.id);
      toast('Termin gelöscht', { icon: 'Trash2' });
      onClose();
    }
  };

  return (
    <Sheet open onClose={onClose} title={isNew ? 'Neuer Termin' : 'Termin bearbeiten'} labelledBy="event-editor"
      left={<SheetButton onClick={onClose}>Abbrechen</SheetButton>}
      right={<SheetButton bold onClick={save}>{isNew ? 'Hinzufügen' : 'Fertig'}</SheetButton>}>
      <List>
        <TextField label="Titel" value={ev.title} onChange={(v) => set('title', v)} placeholder="Titel" autoFocus={isNew} error={errors.title} />
        <TextField label="Ort" value={ev.location} onChange={(v) => set('location', v)} placeholder="Ort oder Videoanruf" />
      </List>
      <List footer={errors.time ? <span className="text-ios-red">{errors.time}</span> : undefined}>
        <ToggleField label="Ganztägig" checked={ev.allDay} onChange={(v) => setEv({ ...ev, allDay: v, start: `${ev.start.slice(0, 10)}T${v ? '00:00' : '09:00'}`, end: `${ev.end.slice(0, 10)}T${v ? '00:00' : '10:00'}` })} />
        {ev.allDay ? (
          <>
            <DateField label="Beginn" clearable={false} value={ev.start.slice(0, 10)} onChange={(v) => setStart(v)} />
            <DateField label="Ende" clearable={false} value={ev.end.slice(0, 10)} min={ev.start.slice(0, 10)} onChange={(v) => v && set('end', `${v}T00:00`)} />
          </>
        ) : (
          <>
            <DateField label="Beginn" type="datetime-local" clearable={false} value={ev.start.slice(0, 16)} onChange={setStart} />
            <DateField label="Ende" type="datetime-local" clearable={false} value={ev.end.slice(0, 16)} min={ev.start.slice(0, 16)} onChange={(v) => v && set('end', v)} />
          </>
        )}
        <RecurrenceFields value={ev.recurrence} onChange={(r) => set('recurrence', r)} startDate={ev.start.slice(0, 10)} />
        <SelectField label="Hinweis" icon="BellRing" iconBg="ios-purple" value={ev.reminder ? String(ev.reminder.minutesBefore) : ''}
          onChange={(v) => set('reminder', v === '' ? undefined : { minutesBefore: Number(v) })} options={REMINDER_OPTIONS} />
      </List>
      <List>
        <SelectField<EventCategory> label="Kalender" icon="Tag" iconBg="ios-teal" value={ev.category} onChange={(v) => set('category', v)}
          options={Object.entries(EVENT_CATEGORY).map(([value, m]) => ({ value: value as EventCategory, label: m.label }))} />
        <TextArea label="Notizen" value={ev.notes} onChange={(v) => set('notes', v)} placeholder="Notizen" />
      </List>
      {!isNew && <Button variant="destructive" block icon="Trash2" onClick={remove}>Termin löschen</Button>}
    </Sheet>
  );
}
