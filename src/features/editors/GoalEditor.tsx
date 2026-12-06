import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Sheet, SheetButton } from '@/components/ui/Sheet';
import { List, Button } from '@/components/ui/primitives';
import { DateField, SelectField, SliderField, TextArea, TextField, ToggleField } from '@/components/ui/fields';
import { Icon } from '@/components/ui/Icon';
import { useFeedback } from '@/components/ui/feedback';
import { db } from '@/db/db';
import { newGoal, saveGoal } from '@/db/repo';
import { GOAL_CATEGORY, GOAL_STATUS, GOAL_TIMEFRAME } from '@/lib/meta';
import { uid } from '@/lib/id';
import { addDays, addMonths, endOfWeekISO, toISODate, today } from './goalDates';
import type { Goal, GoalCategory, GoalStatus, GoalTimeframe, Priority } from '@/types';
import { prioOptions } from './shared';

function defaultDue(tf: GoalTimeframe): string {
  const d = new Date();
  switch (tf) {
    case 'day': return today();
    case 'week': return endOfWeekISO();
    case 'month': return toISODate(new Date(d.getFullYear(), d.getMonth() + 1, 0));
    case 'weeks': return toISODate(addDays(d, 28));
    case 'year': return toISODate(new Date(d.getFullYear(), 11, 31));
    case 'multiyear': return toISODate(addMonths(d, 36));
  }
}

export function GoalEditor({ initial, onClose }: { initial: Partial<Goal>; onClose: () => void }) {
  const [goal, setGoal] = useState<Goal | null>(null);
  const [isNew, setIsNew] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [ms, setMs] = useState('');
  const { toast } = useFeedback();
  const allGoals = useLiveQuery(() => db.goals.filter((g) => !g.archived).toArray(), [], []);

  useEffect(() => {
    (async () => {
      const existing = initial.id ? await db.goals.get(initial.id) : undefined;
      setIsNew(!existing);
      if (existing) setGoal({ ...existing });
      else {
        const tf = initial.timeframe || (initial.horizon === 'long' ? 'year' : 'month');
        setGoal(newGoal({ dueDate: defaultDue(tf), ...initial, timeframe: tf, horizon: GOAL_TIMEFRAME[tf].horizon }));
      }
    })();
  }, [initial]);
  if (!goal) return null;
  const set = <K extends keyof Goal>(k: K, v: Goal[K]) => setGoal((g) => (g ? { ...g, [k]: v } : g));
  const others = allGoals.filter((g) => g.id !== goal.id);
  // Zyklen vermeiden: ein Ziel darf nicht Unterziel seiner eigenen Unterziele werden
  const descendants = new Set<string>();
  const walk = (id: string) => others.filter((o) => o.parentId === id).forEach((c) => { if (!descendants.has(c.id)) { descendants.add(c.id); walk(c.id); } });
  walk(goal.id);
  const parentOptions = others.filter((o) => !descendants.has(o.id));

  const save = async () => {
    const e: Record<string, string> = {};
    if (!goal.title.trim()) e.title = 'Bitte einen Titel eingeben.';
    if (goal.startDate && goal.dueDate && goal.dueDate < goal.startDate) e.dates = 'Das Zieldatum liegt vor dem Startdatum.';
    setErrors(e);
    if (Object.keys(e).length) return;
    await saveGoal({ ...goal, title: goal.title.trim(), milestones: goal.milestones.filter((m) => m.title.trim()) });
    toast(isNew ? 'Ziel erstellt' : 'Gespeichert', { icon: 'Target' });
    onClose();
  };
  const addMs = () => {
    if (!ms.trim()) return;
    set('milestones', [...goal.milestones, { id: uid(), title: ms.trim(), done: false }]);
    setMs('');
  };

  return (
    <Sheet open onClose={onClose} title={isNew ? 'Neues Ziel' : 'Ziel bearbeiten'} labelledBy="goal-editor"
      left={<SheetButton onClick={onClose}>Abbrechen</SheetButton>}
      right={<SheetButton bold onClick={save}>{isNew ? 'Hinzufügen' : 'Fertig'}</SheetButton>}>
      <List>
        <TextField label="Titel" value={goal.title} onChange={(v) => set('title', v)} placeholder="Was möchtest du erreichen?" autoFocus={isNew} error={errors.title} />
        <TextArea label="Beschreibung" value={goal.description} onChange={(v) => set('description', v)} placeholder="Beschreibung & Motivation" />
      </List>
      <List footer={errors.dates ? <span className="text-ios-red">{errors.dates}</span> : undefined}>
        <SelectField<GoalTimeframe> label="Zeitraum" icon="Hourglass" iconBg="ios-indigo" value={goal.timeframe}
          onChange={(v) => setGoal({ ...goal, timeframe: v, horizon: GOAL_TIMEFRAME[v].horizon, dueDate: isNew ? defaultDue(v) : goal.dueDate })}
          options={Object.entries(GOAL_TIMEFRAME).map(([value, m]) => ({ value: value as GoalTimeframe, label: `${m.label} (${m.horizon === 'short' ? 'kurzfristig' : 'langfristig'})` }))} />
        <SelectField<GoalCategory> label="Kategorie" icon="Tag" iconBg="ios-teal" value={goal.category} onChange={(v) => set('category', v)}
          options={Object.entries(GOAL_CATEGORY).map(([value, m]) => ({ value: value as GoalCategory, label: m.label }))} />
        <SelectField<Priority> label="Priorität" icon="AlertTriangle" iconBg="ios-orange" value={goal.priority} onChange={(v) => set('priority', v)} options={prioOptions()} />
        <SelectField<GoalStatus> label="Status" icon="CircleDot" iconBg="ios-gray" value={goal.status} onChange={(v) => set('status', v)}
          options={Object.entries(GOAL_STATUS).map(([value, m]) => ({ value: value as GoalStatus, label: m.label }))} />
        <DateField label="Start" icon="Play" iconBg="ios-green" value={goal.startDate} onChange={(v) => set('startDate', v)} />
        <DateField label="Zieldatum" icon="Flag" iconBg="ios-red" value={goal.dueDate} onChange={(v) => set('dueDate', v)} min={goal.startDate} />
      </List>
      <List header="Fortschritt" footer={goal.autoProgress ? 'Automatisch aus Meilensteinen, Unterzielen und verknüpften Aufgaben berechnet.' : 'Fortschritt manuell festlegen.'}>
        <ToggleField label="Automatisch berechnen" checked={goal.autoProgress} onChange={(v) => set('autoProgress', v)} />
        {!goal.autoProgress && <SliderField label="Fortschritt" value={goal.progress} onChange={(v) => set('progress', v)} />}
      </List>
      <List header="Meilensteine">
        {goal.milestones.map((m) => (
          <div key={m.id} className="flex items-center gap-2 px-4 py-2">
            <Icon name={m.done ? 'CheckCircle2' : 'Diamond'} size={18} className={m.done ? 'text-ios-green' : 'text-ios-yellow'} />
            <input className="input min-w-0 flex-1 text-[17px]" value={m.title} aria-label="Meilenstein"
              onChange={(e) => set('milestones', goal.milestones.map((x) => x.id === m.id ? { ...x, title: e.target.value } : x))} />
            <input type="date" value={m.dueDate || ''} aria-label="Datum" className="w-[130px] rounded-md bg-fill/15 px-1.5 py-1 text-[14px]"
              onChange={(e) => set('milestones', goal.milestones.map((x) => x.id === m.id ? { ...x, dueDate: e.target.value || undefined } : x))} />
            <button type="button" aria-label="Meilenstein entfernen" onClick={() => set('milestones', goal.milestones.filter((x) => x.id !== m.id))}><Icon name="MinusCircle" size={20} className="text-ios-red" /></button>
          </div>
        ))}
        <div className="flex items-center gap-3 px-4 py-2">
          <Icon name="PlusCircle" size={22} className="text-ios-green" />
          <input className="input text-[17px]" placeholder="Meilenstein hinzufügen" value={ms} aria-label="Neuer Meilenstein"
            onChange={(e) => setMs(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addMs(); } }} onBlur={addMs} />
        </div>
      </List>
      <List header="Struktur & Verknüpfungen" footer="Langfristige Ziele lassen sich in Zwischenziele unterteilen. Verknüpfte Ziele zeigen Zusammenhänge.">
        <SelectField label="Übergeordnetes Ziel" icon="GitBranch" iconBg="ios-purple" value={goal.parentId || ''} onChange={(v) => set('parentId', v || undefined)}
          options={[{ value: '', label: 'Keines' }, ...parentOptions.map((g) => ({ value: g.id, label: g.title }))]} />
        <div className="px-4 py-2.5">
          <p className="mb-2 text-[15px] text-label3">Verknüpfte Ziele</p>
          <div className="flex flex-wrap gap-2">
            {others.length === 0 && <span className="text-[15px] text-label3">Noch keine weiteren Ziele.</span>}
            {others.map((o) => {
              const on = goal.linkedGoalIds.includes(o.id);
              return (
                <button key={o.id} type="button" aria-pressed={on} onClick={() => set('linkedGoalIds', on ? goal.linkedGoalIds.filter((x) => x !== o.id) : [...goal.linkedGoalIds, o.id])}
                  className={`tap rounded-full px-3 py-1.5 text-[14px] ${on ? 'bg-accent text-white' : 'bg-fill/15 text-label'}`}>{o.title}</button>
              );
            })}
          </div>
        </div>
      </List>
      <List header="Notizen">
        <TextArea label="Notizen" value={goal.notes} onChange={(v) => set('notes', v)} placeholder="Gedanken, Strategie, Ressourcen …" rows={4} />
      </List>
      {goal.status === 'completed' && (
        <List header="Zielerreichung dokumentieren">
          <TextArea label="Zielerreichung" value={goal.achievementNote || ''} onChange={(v) => set('achievementNote', v)} placeholder="Was hast du erreicht? Was hast du gelernt?" rows={3} />
        </List>
      )}
      {!isNew && <Button variant="gray" block onClick={onClose}>Schließen</Button>}
    </Sheet>
  );
}
