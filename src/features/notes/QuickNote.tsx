import { useState } from 'react';
import clsx from 'clsx';
import { Icon } from '@/components/ui/Icon';
import { useFeedback } from '@/components/ui/feedback';
import { deleteNote, newNote, saveNote } from '@/db/repo';

/** Kleines Notizfeld: tippen, sichern, fertig. */
export function QuickNote({ className, bare }: { className?: string; bare?: boolean }) {
  const [text, setText] = useState('');
  const { toast } = useFeedback();
  const save = async () => {
    if (!text.trim()) return;
    const n = newNote({ text: text.trim() });
    await saveNote(n);
    setText('');
    toast('Notiz gespeichert', { icon: 'StickyNote', action: { label: 'Rückgängig', onClick: () => deleteNote(n.id) } });
  };
  return (
    <div className={clsx(!bare && 'card', 'px-3 py-2', className)}>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={text.includes('\n') || text.length > 40 ? 3 : 1}
        onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); save(); } }}
        placeholder="Notiz schreiben …" aria-label="Neue Notiz" maxLength={20000}
        className="input block w-full resize-none py-1.5 text-[17px] leading-snug focus-visible:outline-none" />
      {text.trim() && (
        <div className="flex justify-end gap-2 pb-1 pt-1.5">
          <button type="button" onClick={() => setText('')} className="tap rounded-lg px-3 py-1.5 text-[15px] text-label2">Verwerfen</button>
          <button type="button" onClick={save} className="tap flex items-center gap-1 rounded-lg bg-accent px-3 py-1.5 text-[15px] font-semibold text-white"><Icon name="Check" size={16} />Sichern</button>
        </div>
      )}
    </div>
  );
}
