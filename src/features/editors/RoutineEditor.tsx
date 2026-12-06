import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { useLiveQuery } from 'dexie-react-hooks';
import { Sheet, SheetButton } from '@/components/ui/Sheet';
import { List, Button } from '@/components/ui/primitives';
import { DateField, SelectField, TextArea, TextField, WeekdayPicker } from '@/components/ui/fields';
import { Icon } from '@/components/ui/Icon';
import { useFeedback } from '@/components/ui/feedback';
import { db } from '@/db/db';
import { deleteRoutine, newRoutine, saveRoutine } from '@/db/repo';
import { ROUTINE_CATEGORY, ROUTINE_COLORS, tone } from '@/lib/meta';
import type { Routine, RoutineCategory } from '@/types';

const ICONS = ['Repeat', 'Dumbbell', 'BookOpen', 'HeartPulse', 'Leaf', 'Zap', 'Droplets', 'Moon', 'Sun', 'Bike', 'Footprints', 'Brain', 'Code', 'PenLine', 'Music', 'Coffee', 'Apple', 'Bed', 'Languages', 'PiggyBank'];

export function RoutineEditor({ initial, onClose }: { initial: Partial<Routine>; onClose: () => void }) {
  const [r, setR] = useState<Routine | null>(null);
  const [isNew, setIsNew] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { toast, confirm } = useFeedback();
  const goals = useLiveQuery(() => db.goals.filter((g) => !g.archived && g.status !== 'completed').toArray(), [], []);

  useEffect(() => {
    (async () => {
      const existing = initial.id ? await db.routines.get(initial.id) : undefined;
      setIsNew(!existing);
      setR(existing ? { ...existing } : newRoutine(initial));
    })();
  }, [initial]);
  if (!r) return null;
  const set = <K extends keyof Routine>(k: K, v: Routine[K]) => setR((x) => (x ? { ...x, [k]: v } : x));

  const save = async () => {
    const e: Record<string, string> = {};
    if (!r.title.trim()) e.title = 'Bitte einen Namen eingeben.';
    if (r.frequency === 'daily' && r.weekdays.length === 0) e.days = 'Bitte mindestens einen Tag wählen.';
    setErrors(e);
    if (Object.keys(e).length) return;
    await saveRoutine({ ...r, title: r.title.trim() });
    toast(isNew ? 'Routine erstellt' : 'Gespeichert', { icon: 'Repeat' });
    onClose();
  };
  const remove = async () => {
    if (await confirm({ title: 'Routine löschen?', message: 'Der gesamte Verlauf geht verloren. Tipp: Stattdessen archivieren.', confirmLabel: 'Löschen', destructive: true })) {
      await deleteRoutine(r.id);
      toast('Routine gelöscht', { icon: 'Trash2' });
      onClose();
    }
  };

  return (
    <Sheet open onClose={onClose} title={isNew ? 'Neue Routine' : 'Routine bearbeiten'} labelledBy="routine-editor"
      left={<SheetButton onClick={onClose}>Abbrechen</SheetButton>}
      right={<SheetButton bold onClick={save}>{isNew ? 'Hinzufügen' : 'Fertig'}</SheetButton>}>
      <div className="mb-5 flex justify-center">
        <span className={clsx('grid h-20 w-20 place-items-center rounded-[22px] text-white shadow-lg', tone(r.color).bg)}><Icon name={r.icon} size={40} /></span>
      </div>
      <List>
        <TextField label="Name" value={r.title} onChange={(v) => set('title', v)} placeholder="z. B. 10 Min. Meditation" autoFocus={isNew} error={errors.title} />
        <TextArea label="Beschreibung" value={r.description} onChange={(v) => set('description', v)} placeholder="Warum ist dir das wichtig?" rows={2} />
      </List>
      <List header="Farbe & Symbol">
        <div className="flex flex-wrap justify-between gap-2 px-4 py-3">
          {ROUTINE_COLORS.map((c) => (
            <button key={c} type="button" aria-label={`Farbe ${c}`} aria-pressed={r.color === c} onClick={() => set('color', c)}
              className={clsx('h-8 w-8 rounded-full ring-offset-2 ring-offset-card', tone(c).bg, r.color === c && 'ring-2 ring-label3')} />
          ))}
        </div>
        <div className="grid grid-cols-10 gap-1 px-3 py-3">
          {ICONS.map((i) => (
            <button key={i} type="button" aria-label={`Symbol ${i}`} aria-pressed={r.icon === i} onClick={() => set('icon', i)}
              className={clsx('grid aspect-square place-items-center rounded-lg', r.icon === i ? 'bg-accent/20 text-accent' : 'text-label2')}>
              <Icon name={i} size={19} />
            </button>
          ))}
        </div>
      </List>
      <List footer={errors.days ? <span className="text-ios-red">{errors.days}</span> : r.frequency === 'weekly' ? 'Flexibel: beliebige Tage, Hauptsache das Wochenziel wird erreicht.' : undefined}>
        <SelectField<RoutineCategory> label="Kategorie" icon="Tag" iconBg="ios-teal" value={r.category}
          onChange={(v) => setR({ ...r, category: v, icon: isNew ? ROUTINE_CATEGORY[v].icon : r.icon })}
          options={Object.entries(ROUTINE_CATEGORY).map(([value, m]) => ({ value: value as RoutineCategory, label: m.label }))} />
        <SelectField<'daily' | 'weekly'> label="Rhythmus" icon="Repeat" iconBg="ios-blue" value={r.frequency} onChange={(v) => set('frequency', v)}
          options={[{ value: 'daily', label: 'An festen Tagen' }, { value: 'weekly', label: 'x-mal pro Woche' }]} />
        {r.frequency === 'daily' ? <WeekdayPicker value={r.weekdays} onChange={(v) => set('weekdays', v)} /> : (
          <SelectField label="Pro Woche" value={String(r.timesPerWeek)} onChange={(v) => set('timesPerWeek', Number(v))}
            options={[1, 2, 3, 4, 5, 6, 7].map((n) => ({ value: String(n), label: `${n}×` }))} />
        )}
        <DateField label="Erinnerung" type="time" icon="BellRing" iconBg="ios-purple" value={r.reminderTime} onChange={(v) => set('reminderTime', v)} />
        <SelectField label="Gehört zu Ziel" icon="Target" iconBg="ios-green" value={r.goalId || ''} onChange={(v) => set('goalId', v || undefined)}
          options={[{ value: '', label: 'Keinem' }, ...goals.map((g) => ({ value: g.id, label: g.title }))]} />
      </List>
      {!isNew && (
        <div className="space-y-3">
          <Button variant="gray" block icon={r.paused ? 'Play' : 'Pause'} onClick={async () => { await saveRoutine({ ...r, paused: !r.paused }); toast(r.paused ? 'Fortgesetzt' : 'Pausiert'); onClose(); }}>
            {r.paused ? 'Routine fortsetzen' : 'Routine pausieren'}
          </Button>
          <Button variant="gray" block icon={r.archived ? 'ArchiveRestore' : 'Archive'} onClick={async () => { await saveRoutine({ ...r, archived: !r.archived }); toast(r.archived ? 'Wiederhergestellt' : 'Archiviert'); onClose(); }}>
            {r.archived ? 'Aus Archiv holen' : 'Archivieren'}
          </Button>
          <Button variant="destructive" block icon="Trash2" onClick={remove}>Routine löschen</Button>
        </div>
      )}
    </Sheet>
  );
}
