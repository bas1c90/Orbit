import { useMemo, useState } from 'react';
import clsx from 'clsx';
import { useLiveQuery } from 'dexie-react-hooks';
import { useSearchParams } from 'react-router-dom';
import { db } from '@/db/db';
import { Button, EmptyState } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/Icon';
import { useEditors } from '@/features/editors/EditorContext';
import { useFeedback } from '@/components/ui/feedback';
import { TaskRow } from './TaskRow';
import { isTodayTask, sortTasks, useGoalsMap } from '@/hooks/data';
import { addDays, addMonths, formatDate, MONTHS, parseDate, startOfWeek, toISODate, today, WEEKDAYS_LONG } from '@/lib/date';
import { PRIORITY, TASK_CATEGORY, TASK_STATUS } from '@/lib/meta';
import { saveTask } from '@/db/repo';
import { MonthGrid } from '@/features/calendar/MonthGrid';
import { setSettings, useSettings } from '@/lib/settings';
import type { Task, TaskCategory, TaskStatus } from '@/types';
import { useEffect } from 'react';

type View = 'today' | 'week' | 'all' | 'kanban' | 'calendar' | 'done' | 'overdue';
const VIEWS: { value: View; label: string; icon: string }[] = [
  { value: 'today', label: 'Heute', icon: 'Sun' },
  { value: 'week', label: 'Woche', icon: 'CalendarRange' },
  { value: 'all', label: 'Alle', icon: 'Inbox' },
  { value: 'overdue', label: 'Überfällig', icon: 'AlertCircle' },
  { value: 'kanban', label: 'Kanban', icon: 'Columns3' },
  { value: 'calendar', label: 'Kalender', icon: 'Calendar' },
  { value: 'done', label: 'Erledigt', icon: 'CheckCircle2' },
];

function Group({ title, tasks, goals, emptyHint, tone: toneCls }: { title?: React.ReactNode; tasks: Task[]; goals: ReturnType<typeof useGoalsMap>; emptyHint?: string; tone?: string }) {
  if (!tasks.length && !emptyHint) return null;
  return (
    <section className="mb-6">
      {title && <h3 className={clsx('mb-1.5 px-1 text-[15px] font-semibold', toneCls)}>{title}</h3>}
      <div className="card divide-y divide-sep/20 overflow-hidden dark:divide-sep/40">
        {tasks.length ? tasks.map((t) => <TaskRow key={t.id} task={t} goal={t.goalId ? goals.get(t.goalId) : undefined} />)
          : <p className="px-4 py-3 text-[15px] text-label3">{emptyHint}</p>}
      </div>
    </section>
  );
}

export function TasksView() {
  const settings = useSettings();
  const [params, setParams] = useSearchParams();
  const [view, setViewState] = useState<View>((params.get('view') as View) || settings.defaultTaskView);
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState<TaskCategory | ''>('');
  const [prio, setPrio] = useState<string>('');
  const [calMonth, setCalMonth] = useState(new Date());
  const [calSel, setCalSel] = useState(today());
  const { openTask } = useEditors();
  const { actions, toast } = useFeedback();
  const goals = useGoalsMap();
  const tasks = useLiveQuery(() => db.tasks.toArray(), [], undefined);
  const setView = (v: View) => { setViewState(v); setParams((p) => { p.set('view', v); return p; }, { replace: true }); };

  // Ansicht folgt der URL (z. B. Link „Überfällig“ von der Startseite)
  const urlView = params.get('view') as View | null;
  useEffect(() => { if (urlView && VIEWS.some((v) => v.value === urlView)) setViewState(urlView); }, [urlView]);

  // Deep-Link: ?task=<id> öffnet den Editor
  useEffect(() => {
    const id = params.get('task');
    if (id) { openTask({ id }); setParams((p) => { p.delete('task'); return p; }, { replace: true }); }
  }, [params, openTask, setParams]);

  const filtered = useMemo(() => {
    if (!tasks) return [];
    const q = query.trim().toLowerCase();
    return tasks.filter((t) => (!q || t.title.toLowerCase().includes(q) || t.description.toLowerCase().includes(q))
      && (!cat || t.category === cat) && (!prio || t.priority === prio)).sort(sortTasks);
  }, [tasks, query, cat, prio]);

  if (!tasks) return <div className="py-20 text-center text-label3">Lade …</div>;
  const t = today();
  const open = filtered.filter((x) => x.status !== 'done');
  const defaults: Partial<Task> = view === 'today' ? { scheduledDate: t } : view === 'calendar' ? { dueDate: calSel } : {};

  let content: React.ReactNode;
  if (view === 'today') {
    const list = filtered.filter((x) => isTodayTask(x));
    const overdue = list.filter((x) => x.status !== 'done' && x.dueDate && x.dueDate < t);
    const rest = list.filter((x) => x.status !== 'done' && !(x.dueDate && x.dueDate < t));
    const done = list.filter((x) => x.status === 'done');
    content = list.length ? (
      <>
        <Group title={<span className="flex items-center gap-1.5"><Icon name="AlertCircle" size={16} />Überfällig</span>} tone="text-ios-red" tasks={overdue} goals={goals} />
        <Group title="Heute" tasks={rest} goals={goals} emptyHint={overdue.length ? undefined : 'Alles erledigt. Stark!'} />
        <Group title={`Erledigt (${done.length})`} tone="text-label3" tasks={done} goals={goals} />
      </>
    ) : <EmptyState icon="Sun" title="Nichts für heute geplant" text="Plane Aufgaben für heute oder setze eine Deadline." action={<Button icon="Plus" onClick={() => openTask({ scheduledDate: t })}>Aufgabe für heute</Button>} />;
  } else if (view === 'week') {
    const ws = startOfWeek(new Date());
    const days = Array.from({ length: 7 }, (_, i) => toISODate(addDays(ws, i)));
    content = (
      <>
        <Group title={<span className="text-ios-red">Überfällig</span>} tasks={open.filter((x) => (x.dueDate || x.scheduledDate || '9') < days[0])} goals={goals} />
        {days.map((d) => {
          const list = filtered.filter((x) => (x.scheduledDate || x.dueDate) === d && (x.status !== 'done' || x.completedAt));
          return <Group key={d} title={<span className={d === t ? 'text-accent' : ''}>{WEEKDAYS_LONG[parseDate(d).getDay()]} <span className="font-normal text-label3">{formatDate(d, { weekday: false, year: false }).replace(/^(Heute|Morgen|Gestern)$/, (m) => m)}</span></span>}
            tasks={list} goals={goals} emptyHint="—" />;
        })}
        <Group title="Ohne Datum" tone="text-label3" tasks={open.filter((x) => !x.dueDate && !x.scheduledDate)} goals={goals} />
      </>
    );
  } else if (view === 'all') {
    content = open.length ? (
      <>
        {(['critical', 'high', 'medium', 'low'] as const).map((p) => (
          <Group key={p} title={PRIORITY[p].label} tasks={open.filter((x) => x.priority === p)} goals={goals} />
        ))}
      </>
    ) : <EmptyState icon="Inbox" title="Keine offenen Aufgaben" text="Lege eine neue Aufgabe an." action={<Button icon="Plus" onClick={() => openTask()}>Neue Aufgabe</Button>} />;
  } else if (view === 'overdue') {
    const list = open.filter((x) => x.dueDate && x.dueDate < t);
    content = list.length ? (
      <>
        <div className="mb-3 flex justify-end">
          <Button size="sm" variant="tinted" icon="CalendarArrowUp" onClick={async () => {
            for (const x of list) await saveTask({ ...x, dueDate: t });
            toast(`${list.length} Aufgaben auf heute verschoben`, { icon: 'CalendarArrowUp' });
          }}>Alle auf heute</Button>
        </div>
        <Group tasks={list} goals={goals} />
      </>
    ) : <EmptyState icon="PartyPopper" title="Keine überfälligen Aufgaben" text="Du bist auf dem Laufenden." />;
  } else if (view === 'done') {
    const list = filtered.filter((x) => x.status === 'done').sort((a, b) => (b.completedAt || '').localeCompare(a.completedAt || ''));
    const byDay = new Map<string, Task[]>();
    for (const x of list.slice(0, 300)) {
      const k = (x.completedAt || x.updatedAt).slice(0, 10);
      byDay.set(k, [...(byDay.get(k) || []), x]);
    }
    content = list.length ? [...byDay.entries()].map(([d, l]) => <Group key={d} title={formatDate(d, { weekday: true })} tasks={l} goals={goals} />)
      : <EmptyState icon="CheckCircle2" title="Noch nichts erledigt" />;
  } else if (view === 'kanban') {
    content = <Kanban tasks={filtered.filter((x) => x.status !== 'done' || (x.completedAt && Date.now() - new Date(x.completedAt).getTime() < 7 * 86400000))} goals={goals}
      onMove={(task) => actions('Status ändern', (Object.keys(TASK_STATUS) as TaskStatus[]).filter((s) => s !== task.status).map((s) => ({ label: TASK_STATUS[s].label, onClick: () => saveTask({ ...task, status: s }) })))} />;
  } else {
    const dots = (iso: string) => filtered.filter((x) => x.dueDate === iso).slice(0, 3).map((x) => x.status === 'done' ? 'ios-gray' : PRIORITY[x.priority].color);
    content = (
      <>
        <div className="card mb-4 p-3">
          <div className="mb-2 flex items-center justify-between">
            <button className="tap grid h-9 w-9 place-items-center text-accent" aria-label="Vorheriger Monat" onClick={() => setCalMonth(addMonths(calMonth, -1))}><Icon name="ChevronLeft" /></button>
            <span className="text-[17px] font-semibold">{MONTHS[calMonth.getMonth()]} {calMonth.getFullYear()}</span>
            <button className="tap grid h-9 w-9 place-items-center text-accent" aria-label="Nächster Monat" onClick={() => setCalMonth(addMonths(calMonth, 1))}><Icon name="ChevronRight" /></button>
          </div>
          <MonthGrid month={calMonth} selected={calSel} onSelect={setCalSel} dots={dots} />
        </div>
        <Group title={formatDate(calSel, { weekday: true })} tasks={filtered.filter((x) => x.dueDate === calSel)} goals={goals} emptyHint="Keine Deadlines an diesem Tag." />
      </>
    );
  }

  return (
    <div>
      <div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-none md:mx-0 md:flex-wrap md:px-0" role="tablist" aria-label="Ansicht">
        {VIEWS.map((v) => {
          const count = v.value === 'overdue' ? (tasks || []).filter((x) => x.status !== 'done' && x.dueDate && x.dueDate < t).length : 0;
          return (
            <button key={v.value} role="tab" aria-selected={view === v.value} onClick={() => setView(v.value)}
              className={clsx('tap flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[14px] font-medium', view === v.value ? 'bg-accent text-white' : 'bg-card text-label')}>
              <Icon name={v.icon} size={15} />{v.label}
              {count > 0 && <span className={clsx('rounded-full px-1.5 text-[11px] font-bold', view === v.value ? 'bg-white/25' : 'bg-ios-red text-white')}>{count}</span>}
            </button>
          );
        })}
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        <label className="card flex h-9 w-full items-center gap-2 px-3 md:w-auto md:min-w-[220px] md:flex-1">
          <Icon name="Search" size={16} className="text-label3" />
          <input className="input text-[16px]" placeholder="Suchen" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Aufgaben durchsuchen" />
        </label>
        <select className="pill-select min-w-0 flex-1 md:flex-none" value={cat} onChange={(e) => setCat(e.target.value as TaskCategory)} aria-label="Kategorie filtern">
          <option value="">Kategorie</option>
          {Object.entries(TASK_CATEGORY).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}
        </select>
        <select className="pill-select min-w-0 flex-1 md:flex-none" value={prio} onChange={(e) => setPrio(e.target.value)} aria-label="Priorität filtern">
          <option value="">Priorität</option>
          {Object.entries(PRIORITY).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}
        </select>
        <Button size="sm" className="hidden h-9 md:inline-flex" icon="Plus" onClick={() => openTask(defaults)}>Neu</Button>
      </div>
      {content}
      {view !== settings.defaultTaskView && (
        <p className="mt-2 text-center"><button className="text-[13px] text-accent" onClick={() => { setSettings({ defaultTaskView: view }); toast('Als Standardansicht gespeichert'); }}>Als Standardansicht festlegen</button></p>
      )}
    </div>
  );
}

function Kanban({ tasks, goals, onMove }: { tasks: Task[]; goals: ReturnType<typeof useGoalsMap>; onMove: (t: Task) => void }) {
  const [over, setOver] = useState<TaskStatus | null>(null);
  const cols = Object.keys(TASK_STATUS) as TaskStatus[];
  return (
    <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-4 scrollbar-none md:mx-0 md:grid md:grid-cols-4 md:overflow-visible md:px-0">
      {cols.map((s) => {
        const list = tasks.filter((x) => x.status === s);
        return (
          <section key={s} aria-label={TASK_STATUS[s].label}
            onDragOver={(e) => { e.preventDefault(); setOver(s); }} onDragLeave={() => setOver(null)}
            onDrop={async (e) => { e.preventDefault(); setOver(null); const id = e.dataTransfer.getData('text/plain'); const task = tasks.find((x) => x.id === id); if (task && task.status !== s) await saveTask({ ...task, status: s }); }}
            className={clsx('w-[82vw] max-w-[320px] shrink-0 snap-center rounded-card bg-fill/10 p-2 transition-colors md:w-auto md:max-w-none', over === s && 'bg-accent/15')}>
            <h3 className="mb-2 flex items-center justify-between px-2 pt-1 text-[15px] font-semibold">
              {TASK_STATUS[s].label}<span className="text-label3">{list.length}</span>
            </h3>
            <div className="space-y-2">
              {list.map((t) => (
                <div key={t.id} draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', t.id)} className="card relative overflow-hidden">
                  <TaskRow task={t} goal={t.goalId ? goals.get(t.goalId) : undefined} compact swipe={false} />
                  <button aria-label="Status ändern" className="absolute right-1 top-1 grid h-8 w-8 place-items-center text-label3" onClick={() => onMove(t)}><Icon name="ArrowLeftRight" size={16} /></button>
                </div>
              ))}
              {!list.length && <p className="px-2 py-4 text-center text-[13px] text-label3">Hierher ziehen</p>}
            </div>
          </section>
        );
      })}
    </div>
  );
}
