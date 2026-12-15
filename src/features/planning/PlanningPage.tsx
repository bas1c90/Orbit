import { Navigate, NavLink, useParams } from 'react-router-dom';
import clsx from 'clsx';
import { Page } from '@/components/layout/Page';
import { IconButton } from '@/components/ui/primitives';
import { useEditors } from '@/features/editors/EditorContext';
import { useSettings } from '@/lib/settings';
import { TasksView } from '@/features/tasks/TasksView';
import { CalendarView } from '@/features/calendar/CalendarView';
import { NotesView } from '@/features/notes/NotesView';
import { ChecklistsView } from '@/features/checklists/ChecklistsView';
import { QuickAdd } from '@/features/quick/QuickAdd';
import { PLANNING_SUB } from '@/components/layout/nav';
import { HeaderButtons } from '@/features/shared/HeaderButtons';

const MAP = { aufgaben: 'tasks', kalender: 'calendar', checklisten: 'checklists', notizen: 'notes' } as const;
const REV = { tasks: 'aufgaben', calendar: 'kalender', checklists: 'checklisten', notes: 'notizen' } as const;
const TITLE = { tasks: 'Aufgaben', calendar: 'Kalender', checklists: 'Checklisten', notes: 'Notizen' } as const;

export function PlanningPage() {
  const { section } = useParams();
  const { defaultPlanningView } = useSettings();
  const { openTask, openEvent, openNote, editChecklist } = useEditors();
  if (!section || !(section in MAP)) return <Navigate to={`/planung/${REV[defaultPlanningView] || 'aufgaben'}`} replace />;
  const view = MAP[section as keyof typeof MAP];
  const title = TITLE[view];
  const add = () => (view === 'tasks' ? openTask() : view === 'calendar' ? openEvent() : view === 'checklists' ? editChecklist() : openNote());
  return (
    <Page title={title} wide={view === 'tasks' || view === 'calendar'} actions={<><HeaderButtons /><IconButton icon="Plus" label="Neu" onClick={add} /></>}
      toolbar={
        <nav className="grid grid-cols-4 gap-1 rounded-[10px] bg-fill/20 p-[2px] md:hidden" aria-label="Planung">
          {PLANNING_SUB.map((s) => (
            <NavLink key={s.to} to={s.to} replace className={({ isActive }) => clsx('flex h-8 items-center justify-center rounded-[8px] text-[13px] font-medium transition-all min-[380px]:text-[14px]', isActive ? 'bg-white text-black shadow dark:bg-[#636366] dark:text-white' : 'text-label')}>
              {s.label}
            </NavLink>
          ))}
        </nav>
      }>
      {(view === 'calendar' || view === 'tasks') && <QuickAdd compact className="mb-4" />}
      {view === 'tasks' ? <TasksView /> : view === 'calendar' ? <CalendarView /> : view === 'checklists' ? <ChecklistsView /> : <NotesView />}
    </Page>
  );
}
