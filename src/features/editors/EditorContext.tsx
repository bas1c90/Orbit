import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import type { CalendarEvent, Goal, Note, Routine, Task } from '@/types';
import { TaskEditor } from './TaskEditor';
import { GoalEditor } from './GoalEditor';
import { EventEditor } from './EventEditor';
import { RoutineEditor } from './RoutineEditor';
import { NoteEditor } from '@/features/notes/NoteEditor';

type Open<T> = (initial?: Partial<T> & { id?: string }) => void;
interface Ctx { openTask: Open<Task>; openGoal: Open<Goal>; openEvent: Open<CalendarEvent>; openRoutine: Open<Routine>; openNote: Open<Note> }

const EditorCtx = createContext<Ctx>(null as unknown as Ctx);
export const useEditors = () => useContext(EditorCtx);

/** Globale Editoren: Aufgaben, Ziele, Termine und Routinen lassen sich von überall anlegen/bearbeiten. */
export function EditorProvider({ children }: { children: ReactNode }) {
  const [task, setTask] = useState<Partial<Task> | null>(null);
  const [goal, setGoal] = useState<Partial<Goal> | null>(null);
  const [event, setEvent] = useState<Partial<CalendarEvent> | null>(null);
  const [routine, setRoutine] = useState<Partial<Routine> | null>(null);
  const [note, setNote] = useState<Partial<Note> | null>(null);
  const ctx: Ctx = {
    openTask: useCallback((i) => setTask(i || {}), []),
    openGoal: useCallback((i) => setGoal(i || {}), []),
    openEvent: useCallback((i) => setEvent(i || {}), []),
    openRoutine: useCallback((i) => setRoutine(i || {}), []),
    openNote: useCallback((i) => setNote(i || {}), []),
  };
  return (
    <EditorCtx.Provider value={ctx}>
      {children}
      {task && <TaskEditor initial={task} onClose={() => setTask(null)} />}
      {goal && <GoalEditor initial={goal} onClose={() => setGoal(null)} />}
      {event && <EventEditor initial={event} onClose={() => setEvent(null)} />}
      {routine && <RoutineEditor initial={routine} onClose={() => setRoutine(null)} />}
      {note && <NoteEditor initial={note} onClose={() => setNote(null)} />}
    </EditorCtx.Provider>
  );
}
