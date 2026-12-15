import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import type { CalendarEvent, Checklist, Goal, Note, Task } from '@/types';
import { TaskEditor } from './TaskEditor';
import { GoalEditor } from './GoalEditor';
import { EventEditor } from './EventEditor';
import { NoteEditor } from '@/features/notes/NoteEditor';
import { ChecklistSheet } from '@/features/checklists/ChecklistSheet';
import { ChecklistEditor } from '@/features/checklists/ChecklistEditor';

type Open<T> = (initial?: Partial<T> & { id?: string }) => void;
interface Ctx { openTask: Open<Task>; openGoal: Open<Goal>; openEvent: Open<CalendarEvent>; openNote: Open<Note>; openChecklist: (id: string) => void; editChecklist: Open<Checklist> }

const EditorCtx = createContext<Ctx>(null as unknown as Ctx);
export const useEditors = () => useContext(EditorCtx);

/** Globale Editoren: Aufgaben, Ziele, Termine und Notizen lassen sich von überall anlegen/bearbeiten. */
export function EditorProvider({ children }: { children: ReactNode }) {
  const [task, setTask] = useState<Partial<Task> | null>(null);
  const [goal, setGoal] = useState<Partial<Goal> | null>(null);
  const [event, setEvent] = useState<Partial<CalendarEvent> | null>(null);
  const [note, setNote] = useState<Partial<Note> | null>(null);
  const [checklist, setChecklist] = useState<string | null>(null);
  const [checklistEdit, setChecklistEdit] = useState<Partial<Checklist> | null>(null);
  const ctx: Ctx = {
    openTask: useCallback((i) => setTask(i || {}), []),
    openGoal: useCallback((i) => setGoal(i || {}), []),
    openEvent: useCallback((i) => setEvent(i || {}), []),
    openNote: useCallback((i) => setNote(i || {}), []),
    openChecklist: useCallback((id: string) => setChecklist(id), []),
    editChecklist: useCallback((i) => setChecklistEdit(i || {}), []),
  };
  return (
    <EditorCtx.Provider value={ctx}>
      {children}
      {task && <TaskEditor initial={task} onClose={() => setTask(null)} />}
      {goal && <GoalEditor initial={goal} onClose={() => setGoal(null)} />}
      {event && <EventEditor initial={event} onClose={() => setEvent(null)} />}
      {note && <NoteEditor initial={note} onClose={() => setNote(null)} />}
      {checklist && !checklistEdit && <ChecklistSheet id={checklist} onClose={() => setChecklist(null)} onEdit={() => setChecklistEdit({ id: checklist })} />}
      {checklistEdit && <ChecklistEditor initial={checklistEdit} onClose={() => setChecklistEdit(null)} />}
    </EditorCtx.Provider>
  );
}
