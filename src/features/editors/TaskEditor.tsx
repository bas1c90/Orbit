import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Sheet, SheetButton } from '@/components/ui/Sheet';
import { List, Button, Checkbox } from '@/components/ui/primitives';
import { DateField, SelectField, TextArea, TextField } from '@/components/ui/fields';
import { Icon } from '@/components/ui/Icon';
import { useFeedback } from '@/components/ui/feedback';
import { db } from '@/db/db';
import { deleteTask, newTask, saveTask } from '@/db/repo';
import { TASK_CATEGORY, TASK_STATUS } from '@/lib/meta';
import { uid } from '@/lib/id';
import type { Task, TaskCategory, TaskStatus, Priority } from '@/types';
import { recurrenceError } from '@/lib/recurrence';
import { RecurrenceFields, REMINDER_OPTIONS, prioOptions } from './shared';

export function TaskEditor({ initial, onClose }: { initial: Partial<Task>; onClose: () => void }) {
  const [task, setTask] = useState<Task | null>(null);
  const [isNew, setIsNew] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [newItem, setNewItem] = useState('');
  const { toast, confirm } = useFeedback();
  const goals = useLiveQuery(() => db.goals.filter((g) => !g.archived && g.status !== 'completed' && g.status !== 'abandoned').toArray(), [], []);

  useEffect(() => {
    (async () => {
      const existing = initial.id ? await db.tasks.get(initial.id) : undefined;
      setIsNew(!existing);
      setTask(existing ? { ...existing } : newTask(initial));
    })();
  }, [initial]);
  if (!task) return null;
  const set = <K extends keyof Task>(k: K, v: Task[K]) => setTask((t) => (t ? { ...t, [k]: v } : t));
  const goal = goals.find((g) => g.id === task.goalId);

  const save = async () => {
    const e: Record<string, string> = {};
    if (!task.title.trim()) e.title = 'Bitte einen Titel eingeben.';
    if (task.dueTime && !task.dueDate) e.due = 'Für eine Uhrzeit wird ein Fälligkeitsdatum benötigt.';
    if (task.recurrence && !task.dueDate) e.due = 'Wiederkehrende Aufgaben benötigen ein Fälligkeitsdatum.';
    if (task.reminder && !task.dueDate) e.due = 'Erinnerungen benötigen ein Fälligkeitsdatum.';
    const recErr = recurrenceError(task.recurrence);
    if (recErr) e.due = recErr;
    setErrors(e);
    if (Object.keys(e).length) return;
    await saveTask({ ...task, title: task.title.trim(), checklist: task.checklist.filter((c) => c.title.trim()) });
    toast(isNew ? 'Aufgabe erstellt' : 'Gespeichert', { icon: 'CheckCircle2' });
    onClose();
  };
  const remove = async () => {
    if (await confirm({ title: 'Aufgabe löschen?', message: `„${task.title}“ wird endgültig gelöscht.`, confirmLabel: 'Löschen', destructive: true })) {
      await deleteTask(task.id);
      toast('Aufgabe gelöscht', { icon: 'Trash2' });
      onClose();
    }
  };
  const addItem = () => {
    if (!newItem.trim()) return;
    set('checklist', [...task.checklist, { id: uid(), title: newItem.trim(), done: false }]);
    setNewItem('');
  };

  return (
    <Sheet open onClose={onClose} title={isNew ? 'Neue Aufgabe' : 'Aufgabe'} labelledBy="task-editor"
      left={<SheetButton onClick={onClose}>Abbrechen</SheetButton>}
      right={<SheetButton bold onClick={save}>{isNew ? 'Hinzufügen' : 'Fertig'}</SheetButton>}>
      <List>
        <TextField label="Titel" value={task.title} onChange={(v) => set('title', v)} placeholder="Titel" autoFocus={isNew} error={errors.title} />
        <TextArea label="Beschreibung" value={task.description} onChange={(v) => set('description', v)} placeholder="Notizen" />
      </List>
      <List footer={errors.due ? <span className="text-ios-red">{errors.due}</span> : 'Geplant: an welchem Tag du daran arbeiten willst. Fällig: die Deadline.'}>
        <DateField label="Geplant für" icon="CalendarDays" iconBg="ios-blue" value={task.scheduledDate} onChange={(v) => set('scheduledDate', v)} />
        <DateField label="Fällig am" icon="Flag" iconBg="ios-red" value={task.dueDate} onChange={(v) => set('dueDate', v)} />
        {task.dueDate && <DateField label="Uhrzeit" type="time" icon="Clock" iconBg="ios-orange" value={task.dueTime} onChange={(v) => set('dueTime', v)} />}
        <RecurrenceFields value={task.recurrence} onChange={(r) => set('recurrence', r)} startDate={task.dueDate} />
        <SelectField label="Erinnerung" icon="BellRing" iconBg="ios-purple" value={task.reminder ? String(task.reminder.minutesBefore) : ''}
          onChange={(v) => set('reminder', v === '' ? undefined : { minutesBefore: Number(v) })} options={REMINDER_OPTIONS} />
      </List>
      <List>
        <SelectField<TaskStatus> label="Status" icon="CircleDot" iconBg="ios-gray" value={task.status} onChange={(v) => set('status', v)}
          options={Object.entries(TASK_STATUS).map(([value, m]) => ({ value: value as TaskStatus, label: m.label }))} />
        <SelectField<Priority> label="Priorität" icon="AlertTriangle" iconBg="ios-orange" value={task.priority} onChange={(v) => set('priority', v)} options={prioOptions()} />
        <SelectField<TaskCategory> label="Kategorie" icon="Tag" iconBg="ios-teal" value={task.category} onChange={(v) => set('category', v)}
          options={Object.entries(TASK_CATEGORY).map(([value, m]) => ({ value: value as TaskCategory, label: m.label }))} />
        <SelectField label="Zeitaufwand" icon="Timer" iconBg="ios-indigo" value={task.estimateMinutes ? String(task.estimateMinutes) : ''}
          onChange={(v) => set('estimateMinutes', v ? Number(v) : undefined)}
          options={[{ value: '', label: 'Keine Angabe' }, ...[15, 30, 45, 60, 90, 120, 180, 240, 480].map((m) => ({ value: String(m), label: m < 60 ? `${m} Min.` : `${m / 60} Std.` }))]} />
      </List>
      <List header="Ziel">
        <SelectField label="Verknüpftes Ziel" icon="Target" iconBg="ios-green" value={task.goalId || ''}
          onChange={(v) => setTask({ ...task, goalId: v || undefined, milestoneId: undefined })}
          options={[{ value: '', label: 'Keines' }, ...goals.map((g) => ({ value: g.id, label: g.title }))]} />
        {goal && goal.milestones.length > 0 && (
          <SelectField label="Meilenstein" icon="Milestone" iconBg="ios-yellow" value={task.milestoneId || ''} onChange={(v) => set('milestoneId', v || undefined)}
            options={[{ value: '', label: 'Keiner' }, ...goal.milestones.map((m) => ({ value: m.id, label: m.title }))]} />
        )}
      </List>
      <List header={`Checkliste${task.checklist.length ? ` · ${task.checklist.filter((c) => c.done).length}/${task.checklist.length}` : ''}`}>
        {task.checklist.map((c) => (
          <div key={c.id} className="flex items-center gap-3 px-4 py-2">
            <Checkbox checked={c.done} label={c.title} size={22} onChange={() => set('checklist', task.checklist.map((x) => x.id === c.id ? { ...x, done: !x.done } : x))} />
            <input className="input text-[17px]" value={c.title} aria-label="Unteraufgabe"
              onChange={(e) => set('checklist', task.checklist.map((x) => x.id === c.id ? { ...x, title: e.target.value } : x))} />
            <button type="button" aria-label="Entfernen" className="text-label3" onClick={() => set('checklist', task.checklist.filter((x) => x.id !== c.id))}><Icon name="MinusCircle" size={20} className="text-ios-red" /></button>
          </div>
        ))}
        <div className="flex items-center gap-3 px-4 py-2">
          <Icon name="PlusCircle" size={22} className="text-ios-green" />
          <input className="input text-[17px]" placeholder="Unteraufgabe hinzufügen" value={newItem} aria-label="Neue Unteraufgabe"
            onChange={(e) => setNewItem(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addItem(); } }} onBlur={addItem} />
        </div>
      </List>
      {!isNew && <Button variant="destructive" block icon="Trash2" onClick={remove}>Aufgabe löschen</Button>}
    </Sheet>
  );
}
