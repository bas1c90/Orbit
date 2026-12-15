import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { Sheet, SheetButton } from '@/components/ui/Sheet';
import { Icon } from '@/components/ui/Icon';
import { List } from '@/components/ui/primitives';
import { TextField, ToggleField, WeekdayPicker } from '@/components/ui/fields';
import { useFeedback } from '@/components/ui/feedback';
import { db } from '@/db/db';
import { deleteChecklist, saveChecklist } from '@/db/repo';
import { CHECKLIST_COLORS, CHECKLIST_ICONS, newChecklist, splitItems } from '@/lib/checklists';
import { uid } from '@/lib/id';
import { tone } from '@/lib/meta';
import type { Checklist } from '@/types';

/** Checkliste anlegen/bearbeiten: Name, Symbol, Punkte und wann sie automatisch erscheinen soll. */
export function ChecklistEditor({ initial, onClose }: { initial: Partial<Checklist>; onClose: () => void }) {
  const [c, setC] = useState<Checklist | null>(null);
  const [isNew, setIsNew] = useState(true);
  const [byTime, setByTime] = useState(false);
  const [byEvent, setByEvent] = useState(false);
  const [keywords, setKeywords] = useState('');
  const [newItem, setNewItem] = useState('');
  const { toast, confirm } = useFeedback();

  useEffect(() => {
    (async () => {
      const existing = initial.id ? await db.checklists.get(initial.id) : undefined;
      setIsNew(!existing);
      const x = existing ? { ...existing } : newChecklist(initial);
      setByTime(x.days.length > 0); setByEvent(x.keywords.length > 0); setKeywords(x.keywords.join(', '));
      setC(x);
    })();
  }, [initial]);
  if (!c) return null;
  const set = (p: Partial<Checklist>) => setC({ ...c, ...p });

  const pending = splitItems(newItem);
  const save = async () => {
    const items = [...c.items.filter((i) => i.text.trim()), ...pending.map((text) => ({ id: uid(), text }))];
    const title = c.title.trim() || 'Checkliste';
    await saveChecklist({
      ...c, title, items,
      days: byTime ? c.days : [], time: byTime ? c.time || '07:00' : undefined,
      keywords: byEvent ? keywords.split(',').map((k) => k.trim()).filter(Boolean) : [],
    });
    toast(isNew ? `Checkliste „${title}“ angelegt` : 'Gespeichert', { icon: 'CheckCircle2' });
    onClose();
  };
  const remove = async () => {
    if (await confirm({ title: `„${c.title}“ löschen?`, confirmLabel: 'Löschen', destructive: true })) {
      await deleteChecklist(c.id);
      toast('Checkliste gelöscht', { icon: 'Trash2', action: { label: 'Rückgängig', onClick: () => saveChecklist(c) } });
      onClose();
    }
  };
  const move = (i: number, d: -1 | 1) => {
    const items = [...c.items]; const j = i + d;
    if (j < 0 || j >= items.length) return;
    [items[i], items[j]] = [items[j], items[i]];
    set({ items });
  };

  return (
    <Sheet open onClose={onClose} title={isNew ? 'Neue Checkliste' : 'Checkliste bearbeiten'} size="lg"
      left={<SheetButton onClick={onClose}>Abbrechen</SheetButton>}
      right={<SheetButton bold onClick={save}>{isNew ? 'Anlegen' : 'Fertig'}</SheetButton>}>
      <List>
        <TextField label="Name" placeholder="Name, z. B. Gym" value={c.title} onChange={(v) => set({ title: v })} autoFocus={isNew} maxLength={60} />
        <div className="flex flex-wrap gap-2 px-4 py-2.5" role="radiogroup" aria-label="Symbol">
          {CHECKLIST_ICONS.map((ic) => (
            <button key={ic} type="button" role="radio" aria-checked={c.icon === ic} aria-label={ic} onClick={() => set({ icon: ic })}
              className={clsx('tap grid h-10 w-10 place-items-center rounded-full', c.icon === ic ? `${tone(c.color).bg} text-white` : 'bg-fill/15 text-label2')}>
              <Icon name={ic} size={19} />
            </button>
          ))}
        </div>
        <div className="flex gap-2.5 px-4 py-2.5" role="radiogroup" aria-label="Farbe">
          {CHECKLIST_COLORS.map((col) => (
            <button key={col} type="button" role="radio" aria-checked={c.color === col} aria-label={col} onClick={() => set({ color: col })}
              className={clsx('tap h-7 w-7 rounded-full', tone(col).bg, c.color === col && 'ring-2 ring-label ring-offset-2 ring-offset-bg2')} />
          ))}
        </div>
      </List>

      <List header={`Punkte (${c.items.length})`} footer="Mehrere auf einmal: mit Komma trennen, z. B. „Handtuch, Trinkflasche, Kopfhörer“.">
        {c.items.map((i, n) => (
          <div key={i.id} className="flex items-center gap-1 py-0.5 pl-4 pr-2">
            <input value={i.text} aria-label={`Punkt ${n + 1}`} maxLength={120} onChange={(e) => set({ items: c.items.map((x) => (x.id === i.id ? { ...x, text: e.target.value } : x)) })}
              className="min-w-0 flex-1 bg-transparent py-2 text-[17px] outline-none" />
            <button type="button" aria-label="Nach oben" disabled={n === 0} onClick={() => move(n, -1)} className="grid h-9 w-8 place-items-center text-label3 disabled:opacity-25"><Icon name="ChevronUp" size={18} /></button>
            <button type="button" aria-label="Nach unten" disabled={n === c.items.length - 1} onClick={() => move(n, 1)} className="grid h-9 w-8 place-items-center text-label3 disabled:opacity-25"><Icon name="ChevronDown" size={18} /></button>
            <button type="button" aria-label="Punkt entfernen" onClick={() => set({ items: c.items.filter((x) => x.id !== i.id) })} className="grid h-9 w-9 place-items-center text-ios-red"><Icon name="MinusCircle" size={20} /></button>
          </div>
        ))}
        <div className="flex items-center gap-2 py-0.5 pl-4 pr-2">
          <input value={newItem} onChange={(e) => setNewItem(e.target.value)} placeholder="Neuer Punkt …" aria-label="Neuer Punkt" maxLength={500}
            onKeyDown={(e) => { if (e.key === 'Enter' && pending.length) { set({ items: [...c.items, ...pending.map((text) => ({ id: uid(), text }))] }); setNewItem(''); } }}
            className="min-w-0 flex-1 bg-transparent py-2 text-[17px] outline-none placeholder:text-label3" />
          <button type="button" aria-label="Hinzufügen" disabled={!pending.length} onClick={() => { set({ items: [...c.items, ...pending.map((text) => ({ id: uid(), text }))] }); setNewItem(''); }}
            className="grid h-9 w-9 place-items-center text-ios-green disabled:opacity-30"><Icon name="PlusCircle" size={20} /></button>
        </div>
      </List>

      <List header="Automatisch auf Home anzeigen" footer="Die Liste erscheint oben bei „Heute“ – an festen Tagen ab der Uhrzeit (für 6 Std.) oder 4 Std. vor einem passenden Termin. Abgehakt verschwindet sie, am nächsten Tag ist sie wieder leer.">
        <ToggleField label="An festen Tagen" icon="CalendarDays" iconBg="ios-blue" checked={byTime} onChange={(v) => { setByTime(v); if (v && !c.days.length) set({ days: [1, 2, 3, 4, 5], time: c.time || '07:00' }); }} />
        {byTime && (
          <>
            <WeekdayPicker value={c.days} onChange={(days) => set({ days })} />
            <label className="flex min-h-[44px] items-center gap-3 px-4 py-1.5">
              <span className="flex-1 text-[17px]">Ab Uhrzeit</span>
              <input type="time" value={c.time || '07:00'} onChange={(e) => e.target.value && set({ time: e.target.value })} aria-label="Ab Uhrzeit" className="rounded-lg bg-fill/15 px-2 py-1 text-[16px] text-label outline-none" />
            </label>
          </>
        )}
        <ToggleField label="Bei passenden Terminen" icon="Calendar" iconBg="ios-red" checked={byEvent} onChange={(v) => { setByEvent(v); if (v && !keywords.trim()) setKeywords(c.title.trim().toLowerCase()); }} />
        {byEvent && <TextField label="Stichwörter" placeholder="Stichwörter, z. B. gym, training" value={keywords} onChange={setKeywords} maxLength={200} />}
      </List>
      {!isNew && <button type="button" onClick={remove} className="tap mx-auto mb-4 flex items-center gap-1.5 rounded-lg px-3 py-2 text-[16px] text-ios-red"><Icon name="Trash2" size={17} />Checkliste löschen</button>}
    </Sheet>
  );
}
