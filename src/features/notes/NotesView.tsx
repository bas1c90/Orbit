import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Icon } from '@/components/ui/Icon';
import { EmptyState, Button } from '@/components/ui/primitives';
import { useEditors } from '@/features/editors/EditorContext';
import { db } from '@/db/db';
import { timeAgo } from '@/lib/date';
import type { Note } from '@/types';
import { sortNotes, splitNote } from './notes';
import { QuickNote } from './QuickNote';

export function NotesView() {
  const notes = useLiveQuery(() => db.notes.toArray(), []);
  const [q, setQ] = useState('');
  const { openNote } = useEditors();
  if (!notes) return null;
  const query = q.trim().toLowerCase();
  const list = sortNotes(query ? notes.filter((n) => n.text.toLowerCase().includes(query)) : notes);
  const pinned = list.filter((n) => n.pinned), rest = list.filter((n) => !n.pinned);

  return (
    <div className="mx-auto max-w-3xl">
      <QuickNote className="mb-4" />
      {notes.length > 3 && (
        <label className="mb-4 flex h-10 items-center gap-2 rounded-[10px] bg-fill/15 px-3">
          <Icon name="Search" size={17} className="text-label3" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Notizen durchsuchen" aria-label="Notizen durchsuchen" className="min-w-0 flex-1 bg-transparent text-[17px] outline-none" />
          {q && <button type="button" aria-label="Suche löschen" onClick={() => setQ('')} className="text-label3"><Icon name="XCircle" size={17} /></button>}
        </label>
      )}
      {notes.length === 0 ? (
        <EmptyState icon="StickyNote" title="Noch keine Notizen" text="Halte Gedanken, Ideen oder Listen fest. Die erste Zeile wird zum Titel."
          action={<Button icon="Plus" onClick={() => openNote()}>Neue Notiz</Button>} />
      ) : list.length === 0 ? (
        <p className="py-10 text-center text-label3">Keine Treffer für „{q}“.</p>
      ) : (
        <>
          {pinned.length > 0 && <Group title="Angeheftet" icon="Pin" notes={pinned} onOpen={(n) => openNote({ id: n.id })} />}
          {rest.length > 0 && <Group title={pinned.length ? 'Notizen' : `${rest.length} ${rest.length === 1 ? 'Notiz' : 'Notizen'}`} notes={rest} onOpen={(n) => openNote({ id: n.id })} />}
        </>
      )}
    </div>
  );
}

function Group({ title, icon, notes, onOpen }: { title: string; icon?: string; notes: Note[]; onOpen: (n: Note) => void }) {
  return (
    <section className="mb-6">
      <h3 className="flex items-center gap-1 px-4 pb-1.5 text-[13px] uppercase tracking-wide text-label3">{icon && <Icon name={icon} size={12} />}{title}</h3>
      <ul className="card divide-y divide-sep/20 overflow-hidden dark:divide-sep/40">
        {notes.map((n) => {
          const { title: t, body } = splitNote(n);
          return (
            <li key={n.id}>
              <button type="button" onClick={() => onOpen(n)} className="row-tap block w-full px-4 py-2.5 text-left">
                <span className="block truncate text-[17px] font-semibold">{t}</span>
                <span className="flex gap-2 text-[14px] text-label3">
                  <span className="shrink-0 text-label2">{timeAgo(n.updatedAt)}</span>
                  <span className="truncate">{body || 'Kein weiterer Text'}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
