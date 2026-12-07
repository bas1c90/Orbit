import { useEffect, useRef, useState } from 'react';
import { Sheet, SheetButton } from '@/components/ui/Sheet';
import { Icon } from '@/components/ui/Icon';
import { useFeedback } from '@/components/ui/feedback';
import { db } from '@/db/db';
import { deleteNote, newNote, saveNote } from '@/db/repo';
import { formatDateTime } from '@/lib/date';
import type { Note } from '@/types';

/** Notiz wie in Apple Notizen: erste Zeile = Titel, speichert automatisch beim Schließen. */
export function NoteEditor({ initial, onClose }: { initial: Partial<Note>; onClose: () => void }) {
  const [note, setNote] = useState<Note | null>(null);
  const [isNew, setIsNew] = useState(true);
  const original = useRef('');
  const { toast, confirm } = useFeedback();

  useEffect(() => {
    (async () => {
      const existing = initial.id ? await db.notes.get(initial.id) : undefined;
      setIsNew(!existing);
      const n = existing ? { ...existing } : newNote(initial);
      original.current = JSON.stringify([n.text, n.pinned]);
      setNote(n);
    })();
  }, [initial]);
  if (!note) return null;

  const close = async () => {
    const text = note.text.replace(/\s+$/, '');
    const changed = JSON.stringify([text, note.pinned]) !== original.current;
    if (!text.trim()) {
      if (!isNew) await deleteNote(note.id);
    } else if (changed || isNew) {
      await saveNote({ ...note, text });
    }
    onClose();
  };
  const remove = async () => {
    if (await confirm({ title: 'Notiz löschen?', confirmLabel: 'Löschen', destructive: true })) {
      await deleteNote(note.id);
      toast('Notiz gelöscht', { icon: 'Trash2', action: { label: 'Rückgängig', onClick: () => saveNote(note) } });
      onClose();
    }
  };

  return (
    <Sheet open onClose={close} title={isNew ? 'Neue Notiz' : 'Notiz'} size="lg"
      left={<SheetButton onClick={() => setNote({ ...note, pinned: !note.pinned })}>
        <span className="flex items-center gap-1"><Icon name={note.pinned ? 'PinOff' : 'Pin'} size={17} />{note.pinned ? 'Lösen' : 'Anheften'}</span>
      </SheetButton>}
      right={<SheetButton bold onClick={close}>Fertig</SheetButton>}>
      <div className="card px-4 py-3">
        <textarea data-autofocus={isNew || undefined} autoFocus={isNew} value={note.text} onChange={(e) => setNote({ ...note, text: e.target.value })}
          aria-label="Notiztext" placeholder="Notiz schreiben … (erste Zeile wird zum Titel)" rows={12} maxLength={20000}
          className="input focus-visible:outline-none min-h-[40vh] w-full resize-none text-[17px] leading-relaxed first-line:font-semibold" />
      </div>
      <div className="mt-3 flex items-center justify-between px-1 text-[13px] text-label3">
        <span>{isNew ? 'Wird beim Schließen gespeichert' : `Bearbeitet ${formatDateTime(note.updatedAt)}`}</span>
        {!isNew && <button type="button" onClick={remove} className="tap flex items-center gap-1 rounded-lg px-2 py-1.5 text-[15px] text-ios-red"><Icon name="Trash2" size={16} />Löschen</button>}
      </div>
    </Sheet>
  );
}
