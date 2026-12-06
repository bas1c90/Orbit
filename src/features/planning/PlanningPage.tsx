import { Navigate, NavLink, useParams } from 'react-router-dom';
import clsx from 'clsx';
import { Page } from '@/components/layout/Page';
import { IconButton } from '@/components/ui/primitives';
import { useEditors } from '@/features/editors/EditorContext';
import { useSettings } from '@/lib/settings';
import { TasksView } from '@/features/tasks/TasksView';
import { CalendarView } from '@/features/calendar/CalendarView';
import { RoutinesView } from '@/features/routines/RoutinesView';
import { PLANNING_SUB } from '@/components/layout/nav';
import { HeaderButtons } from '@/features/shared/HeaderButtons';

const MAP = { aufgaben: 'tasks', kalender: 'calendar', routinen: 'routines' } as const;
const REV = { tasks: 'aufgaben', calendar: 'kalender', routines: 'routinen' } as const;

export function PlanningPage() {
  const { section } = useParams();
  const { defaultPlanningView } = useSettings();
  const { openTask, openEvent, openRoutine } = useEditors();
  if (!section || !(section in MAP)) return <Navigate to={`/planung/${REV[defaultPlanningView]}`} replace />;
  const view = MAP[section as keyof typeof MAP];
  const title = view === 'tasks' ? 'Aufgaben' : view === 'calendar' ? 'Kalender' : 'Routinen';
  const add = () => (view === 'tasks' ? openTask() : view === 'calendar' ? openEvent() : openRoutine());
  return (
    <Page title={title} wide={view !== 'routines'} actions={<><HeaderButtons /><IconButton icon="Plus" label="Neu" onClick={add} /></>}
      toolbar={
        <nav className="grid grid-cols-3 gap-1 rounded-[10px] bg-fill/20 p-[2px] md:hidden" aria-label="Planung">
          {PLANNING_SUB.map((s) => (
            <NavLink key={s.to} to={s.to} className={({ isActive }) => clsx('flex h-8 items-center justify-center rounded-[8px] text-[14px] font-medium transition-all', isActive ? 'bg-white text-black shadow dark:bg-[#636366] dark:text-white' : 'text-label')}>
              {s.label}
            </NavLink>
          ))}
        </nav>
      }>
      {view === 'tasks' ? <TasksView /> : view === 'calendar' ? <CalendarView /> : <RoutinesView />}
    </Page>
  );
}
