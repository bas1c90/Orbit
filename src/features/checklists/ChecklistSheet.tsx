import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { useLiveQuery } from 'dexie-react-hooks';
import { Sheet, SheetButton } from '@/components/ui/Sheet';
import { Icon } from '@/components/ui/Icon';
import { Checkbox, ProgressBar, haptic } from '@/components/ui/primitives';
import { db } from '@/db/db';
import { patchChecklist } from '@/db/repo';
import { checkedToday, describeTrigger, progress, toggled } from '@/lib/checklists';
import { uid } from '@/lib/id';
import { tone } from '@/lib/meta';

/** Checkliste abhaken – große Zeilen, Fortschritt oben, „Alles dabei“ wenn fertig. */
export function ChecklistSheet({ id, onClose, onEdit }: { id: string; onClose: () => void; onEdit: () => void }) {
  const c = useLiveQuery(() => db.checklists.get(id), [id]);
  const [add, setAdd] = useState('');
  const wasComplete = useRef<boolean | null>(null);
  const [celebrate, setCelebrate] = useState(false);
  const p = c ? progress(c) : { done: 0, total: 0, complete: false };
  useEffect(() => {
    if (!c) return;
    if (wasComplete.current === false && p.complete) { haptic(30); setCelebrate(true); }
    if (!p.complete) setCelebrate(false);
    wasComplete.current = p.complete;
  }, [c, p.complete]);
  if (c === undefined) return null;
  if (c === null || !c) { onClose(); return null; }
  const done = checkedToday(c);
  const toggle = (itemId: string) => void patchChecklist(c.id, toggled(c, itemId));
  const addItem = () => {
    const text = add.trim();
    if (!text) return;
    void patchChecklist(c.id, { items: [...c.items, { id: uid(), text }] });
    setAdd('');
  };
  const trigger = describeTrigger(c);

  return (
    <Sheet open onClose={onClose} size="lg"
      title={<span className="flex items-center justify-center gap-2"><Icon name={c.icon} size={18} className={tone(c.color).text} />{c.title}</span>}
      left={<SheetButton onClick={onEdit}>Bearbeiten</SheetButton>}
      right={<SheetButton bold onClick={onClose}>Fertig</SheetButton>}>
      <div className="mb-3 px-1">
        <div className="mb-1.5 flex items-baseline justify-between text-[15px]">
          <span className="font-semibold tabular-nums">{p.done} von {p.total}</span>
          {p.done > 0 && <button type="button" className="text-[15px] text-accent" onClick={() => void patchChecklist(c.id, { checked: [], checkedOn: undefined })}>Neu starten</button>}
        </div>
        <ProgressBar value={p.total ? (p.done / p.total) * 100 : 0} color={p.complete ? 'ios-green' : c.color} height={8} />
        {trigger && <p className="mt-1.5 text-[13px] text-label3">Erscheint automatisch: {trigger}</p>}
      </div>

      {celebrate && (
        <div className="card mb-3 flex items-center gap-3 bg-ios-green/15 px-4 py-3 animate-pop-in" role="status">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-ios-green text-white"><Icon name="Check" size={20} strokeWidth={3} /></span>
          <span className="flex-1"><span className="block text-[17px] font-semibold">Alles dabei!</span><span className="block text-[14px] text-label2">Morgen ist die Liste wieder leer.</span></span>
        </div>
      )}

      <ul className="card divide-y divide-sep/20 dark:divide-sep/40">
        {c.items.map((i) => {
          const on = done.has(i.id);
          return (
            <li key={i.id}>
              <div role="button" tabIndex={0} onClick={() => { haptic(); toggle(i.id); }} onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(i.id); } }}
                className="row-tap flex min-h-[52px] cursor-pointer items-center gap-3.5 px-4 py-2">
                <Checkbox checked={on} onChange={() => toggle(i.id)} label={i.text} size={26} color={c.color} />
                <span className={clsx('flex-1 text-[17px] leading-snug transition-colors', on && 'text-label3 line-through')}>{i.text}</span>
              </div>
            </li>
          );
        })}
        <li className="flex items-center gap-3.5 px-4 py-2">
          <Icon name="Plus" size={22} className="mx-0.5 text-label3" />
          <input value={add} onChange={(e) => setAdd(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addItem()} onBlur={addItem}
            placeholder="Punkt hinzufügen" aria-label="Punkt hinzufügen" className="min-w-0 flex-1 bg-transparent py-2 text-[17px] outline-none placeholder:text-label3" />
        </li>
      </ul>
    </Sheet>
  );
}
