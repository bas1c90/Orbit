import { useParams, useNavigate, Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import clsx from 'clsx';
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { db } from '@/db/db';
import { Page } from '@/components/layout/Page';
import { Badge, Button, Checkbox, EmptyState, IconButton, ProgressRing } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/Icon';
import { useEditors } from '@/features/editors/EditorContext';
import { useFeedback } from '@/components/ui/feedback';
import { deleteGoal, duplicateGoal, saveGoal, toggleMilestone } from '@/db/repo';
import { GOAL_CATEGORY, GOAL_STATUS, GOAL_TIMEFRAME, PRIORITY, tone } from '@/lib/meta';
import { daysBetween, formatDate, relativeDue, today } from '@/lib/date';
import { TaskRow } from '@/features/tasks/TaskRow';
import { GoalCard, isGoalOverdue } from './GoalCard';
import { sortTasks } from '@/hooks/data';

export function GoalDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const { openGoal, openTask } = useEditors();
  const { confirm, toast, actions } = useFeedback();
  const data = useLiveQuery(async () => {
    const goal = await db.goals.get(id!);
    if (!goal) return { goal: null };
    const [subs, tasks, linked, parent, routines] = await Promise.all([
      db.goals.where('parentId').equals(goal.id).toArray(),
      db.tasks.where('goalId').equals(goal.id).toArray(),
      db.goals.bulkGet(goal.linkedGoalIds),
      goal.parentId ? db.goals.get(goal.parentId) : undefined,
      db.routines.filter((r) => r.goalId === goal.id).toArray(),
    ]);
    return { goal, subs, tasks, linked: linked.filter(Boolean), parent, routines };
  }, [id]);

  if (!data) return <Page title="Ziel" back={{ label: 'Ziele', to: '/ziele' }} largeTitle={false}><div className="py-20 text-center text-label3">Lade …</div></Page>;
  if (!data.goal) return <Page title="Ziel" back={{ label: 'Ziele', to: '/ziele' }} largeTitle={false}><EmptyState icon="SearchX" title="Ziel nicht gefunden" action={<Button onClick={() => nav('/ziele')}>Zur Übersicht</Button>} /></Page>;
  const { goal, subs = [], tasks = [], linked = [], parent, routines = [] } = data;
  const cat = GOAL_CATEGORY[goal.category];
  const overdue = isGoalOverdue(goal);
  const t = today();
  const totalDays = goal.startDate && goal.dueDate ? Math.max(1, daysBetween(goal.startDate, goal.dueDate)) : 0;
  const elapsed = goal.startDate ? Math.max(0, Math.min(totalDays, daysBetween(goal.startDate, t))) : 0;
  const timePct = totalDays ? Math.round((elapsed / totalDays) * 100) : 0;
  const history = goal.history.map((h) => ({ date: h.at.slice(0, 10), progress: h.progress }));
  const dedup = Object.values(Object.fromEntries(history.map((h) => [h.date, h])));

  const menu = () => actions(goal.title, [
    { label: 'Bearbeiten', icon: 'Pencil', onClick: () => openGoal({ id: goal.id }) },
    { label: 'Zwischenziel hinzufügen', icon: 'GitBranchPlus', onClick: () => openGoal({ parentId: goal.id, category: goal.category, horizon: 'short', timeframe: 'month' }) },
    { label: 'Duplizieren', icon: 'Copy', onClick: async () => { const c = await duplicateGoal(goal.id); if (c) { toast('Ziel dupliziert'); nav(`/ziele/${c.id}`); } } },
    { label: goal.archived ? 'Aus Archiv holen' : 'Archivieren', icon: goal.archived ? 'ArchiveRestore' : 'Archive', onClick: async () => { await saveGoal({ ...goal, archived: !goal.archived }); toast(goal.archived ? 'Wiederhergestellt' : 'Archiviert'); } },
    { label: 'Löschen', icon: 'Trash2', destructive: true, onClick: async () => {
      if (await confirm({ title: 'Ziel löschen?', message: 'Unterziele und Aufgaben bleiben erhalten, werden aber entkoppelt.', confirmLabel: 'Löschen', destructive: true })) {
        await deleteGoal(goal.id); toast('Ziel gelöscht'); nav('/ziele');
      }
    } },
  ]);

  const complete = async () => {
    if (goal.status === 'completed') { await saveGoal({ ...goal, status: 'active' }); return; }
    await saveGoal({ ...goal, status: 'completed' });
    toast('Ziel erreicht! 🎉', { icon: 'Trophy' });
    openGoal({ id: goal.id });
  };

  return (
    <Page title={goal.title} back={{ label: parent ? parent.title : 'Ziele', to: parent ? `/ziele/${parent.id}` : '/ziele' }} largeTitle={false}
      actions={<><IconButton icon="Pencil" label="Bearbeiten" onClick={() => openGoal({ id: goal.id })} /><IconButton icon="Ellipsis" label="Mehr" onClick={menu} /></>}>
      <div className="pt-4 md:grid md:grid-cols-[minmax(0,1fr)_320px] md:gap-6">
        <div>
          <div className="mb-5 flex items-start gap-4">
            <ProgressRing value={goal.progress} size={92} stroke={9} color={goal.status === 'completed' ? 'var(--c-green)' : tone(cat.color).hex}>
              <span className="text-[22px] font-bold tabular-nums">{goal.progress}<span className="text-[13px]">%</span></span>
            </ProgressRing>
            <div className="min-w-0 flex-1">
              <div className="mb-1 flex flex-wrap gap-1.5">
                <Badge color={cat.color}><Icon name={cat.icon} size={12} />{cat.label}</Badge>
                <Badge color={GOAL_STATUS[goal.status].color}>{GOAL_STATUS[goal.status].label}</Badge>
                <Badge color={PRIORITY[goal.priority].color}>{PRIORITY[goal.priority].label}</Badge>
                {goal.archived && <Badge>Archiviert</Badge>}
              </div>
              <h1 className="text-[26px] font-bold leading-tight tracking-tight">{goal.title}</h1>
              <p className="mt-1 text-[14px] text-label3">{GOAL_TIMEFRAME[goal.timeframe].label} · {goal.horizon === 'long' ? 'Langfristig' : 'Kurzfristig'}</p>
            </div>
          </div>
          {goal.description && <p className="mb-5 whitespace-pre-wrap text-[16px] leading-relaxed text-label2">{goal.description}</p>}

          <div className="mb-5 grid grid-cols-2 gap-3">
            <div className="card p-3.5">
              <p className="text-[12px] font-medium uppercase text-label3">Zeitraum</p>
              <p className="mt-1 text-[15px]">{goal.startDate ? formatDate(goal.startDate, { year: true }) : '—'} → {goal.dueDate ? formatDate(goal.dueDate, { year: true }) : 'offen'}</p>
              {goal.dueDate && goal.status !== 'completed' && (
                <p className={clsx('mt-1 text-[13px] font-medium', overdue ? 'text-ios-red' : relativeDue(goal.dueDate).tone === 'soon' ? 'text-ios-orange' : 'text-label3')}>{relativeDue(goal.dueDate).label}</p>
              )}
            </div>
            <div className="card p-3.5">
              <p className="text-[12px] font-medium uppercase text-label3">Zeit vs. Fortschritt</p>
              {totalDays ? (
                <>
                  <div className="mt-2 space-y-1.5">
                    <div className="h-1.5 rounded-full bg-fill/20"><div className="h-full rounded-full bg-label3" style={{ width: `${timePct}%` }} /></div>
                    <div className="h-1.5 rounded-full bg-fill/20"><div className={clsx('h-full rounded-full', tone(cat.color).bg)} style={{ width: `${goal.progress}%` }} /></div>
                  </div>
                  <p className={clsx('mt-1.5 text-[13px]', goal.progress >= timePct ? 'text-ios-green' : 'text-ios-orange')}>{goal.progress >= timePct ? 'Im Plan' : `${timePct - goal.progress} % hinter Plan`}</p>
                </>
              ) : <p className="mt-1 text-[15px] text-label3">Kein Zeitraum</p>}
            </div>
          </div>

          <Button block size="lg" variant={goal.status === 'completed' ? 'gray' : 'filled'} icon={goal.status === 'completed' ? 'RotateCcw' : 'Trophy'} className="mb-7" onClick={complete}>
            {goal.status === 'completed' ? 'Wieder öffnen' : 'Als erreicht markieren'}
          </Button>

          {goal.status === 'completed' && goal.achievementNote && (
            <section className="mb-7 rounded-card bg-ios-green/12 p-4">
              <p className="mb-1 flex items-center gap-1.5 text-[13px] font-semibold text-ios-green"><Icon name="Trophy" size={14} />Erreicht am {goal.completedAt ? formatDate(goal.completedAt.slice(0, 10), { year: true }) : ''}</p>
              <p className="whitespace-pre-wrap text-[15px]">{goal.achievementNote}</p>
            </section>
          )}

          <section className="mb-7">
            <div className="mb-1.5 flex items-center justify-between px-1">
              <h3 className="text-[15px] font-semibold">Meilensteine</h3>
              <button className="text-[15px] text-accent" onClick={() => openGoal({ id: goal.id })}>Bearbeiten</button>
            </div>
            <div className="card divide-y divide-sep/20 dark:divide-sep/40">
              {goal.milestones.length === 0 && <p className="px-4 py-3 text-[15px] text-label3">Zerlege dein Ziel in überprüfbare Etappen.</p>}
              {goal.milestones.map((m) => (
                <div key={m.id} className="flex items-center gap-3 px-4 py-2.5">
                  <Checkbox checked={m.done} onChange={() => toggleMilestone(goal.id, m.id)} label={m.title} color="ios-green" />
                  <span className={clsx('flex-1 text-[16px]', m.done && 'text-label3 line-through')}>{m.title}</span>
                  {m.dueDate && <span className={clsx('text-[13px]', !m.done && m.dueDate < t ? 'text-ios-red' : 'text-label3')}>{formatDate(m.dueDate)}</span>}
                </div>
              ))}
            </div>
          </section>

          <section className="mb-7">
            <div className="mb-1.5 flex items-center justify-between px-1">
              <h3 className="text-[15px] font-semibold">Zwischenziele</h3>
              <button className="text-[15px] text-accent" onClick={() => openGoal({ parentId: goal.id, category: goal.category, horizon: 'short', timeframe: 'month' })}>Hinzufügen</button>
            </div>
            {subs.length ? <div className="space-y-2">{subs.map((s) => <GoalCard key={s.id} goal={s} />)}</div>
              : <p className="card px-4 py-3 text-[15px] text-label3">Teile langfristige Ziele in kleinere, umsetzbare Schritte.</p>}
          </section>

          <section className="mb-7">
            <div className="mb-1.5 flex items-center justify-between px-1">
              <h3 className="text-[15px] font-semibold">Aufgaben <span className="font-normal text-label3">{tasks.filter((x) => x.status === 'done').length}/{tasks.length}</span></h3>
              <button className="text-[15px] text-accent" onClick={() => openTask({ goalId: goal.id, category: goal.category === 'career' ? 'work' : goal.category === 'health' ? 'health' : goal.category === 'education' ? 'learning' : goal.category === 'finance' ? 'finance' : 'personal' })}>Hinzufügen</button>
            </div>
            <div className="card divide-y divide-sep/20 overflow-hidden dark:divide-sep/40">
              {tasks.length === 0 && <p className="px-4 py-3 text-[15px] text-label3">Noch keine verknüpften Aufgaben.</p>}
              {[...tasks].sort(sortTasks).map((x) => <TaskRow key={x.id} task={x} showCategory={false} />)}
            </div>
          </section>
        </div>

        <aside className="space-y-7">
          {dedup.length > 1 && (
            <section>
              <h3 className="mb-1.5 px-1 text-[15px] font-semibold">Fortschrittsverlauf</h3>
              <div className="card h-44 p-3">
                <ResponsiveContainer>
                  <AreaChart data={dedup} margin={{ top: 5, right: 5, left: -25, bottom: 0 }}>
                    <defs><linearGradient id="gp" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={tone(cat.color).hex} stopOpacity={0.4} /><stop offset="100%" stopColor={tone(cat.color).hex} stopOpacity={0} /></linearGradient></defs>
                    <XAxis dataKey="date" tickFormatter={(d) => d.slice(8, 10) + '.' + d.slice(5, 7)} axisLine={false} tickLine={false} minTickGap={20} />
                    <YAxis domain={[0, 100]} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ background: 'rgb(var(--card))', border: 'none', borderRadius: 10 }} formatter={(v) => [`${v} %`, 'Fortschritt']} />
                    <Area type="monotone" dataKey="progress" stroke={tone(cat.color).hex} strokeWidth={2} fill="url(#gp)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}
          {(linked.length > 0 || parent) && (
            <section>
              <h3 className="mb-1.5 px-1 text-[15px] font-semibold">Verknüpft</h3>
              <div className="card divide-y divide-sep/20 dark:divide-sep/40">
                {parent && <Link to={`/ziele/${parent.id}`} className="row-tap flex items-center gap-3 px-4 py-2.5"><Icon name="CornerLeftUp" size={16} className="text-label3" /><span className="flex-1 truncate">{parent.title}</span><span className="text-[12px] text-label3">Übergeordnet</span></Link>}
                {linked.map((l) => l && <Link key={l.id} to={`/ziele/${l.id}`} className="row-tap flex items-center gap-3 px-4 py-2.5"><Icon name="Link" size={16} className="text-label3" /><span className="flex-1 truncate">{l.title}</span><span className="text-[13px] tabular-nums text-label3">{l.progress}%</span></Link>)}
              </div>
            </section>
          )}
          {routines.length > 0 && (
            <section>
              <h3 className="mb-1.5 px-1 text-[15px] font-semibold">Routinen</h3>
              <div className="card divide-y divide-sep/20 dark:divide-sep/40">
                {routines.map((r) => <Link key={r.id} to="/planung/routinen" className="row-tap flex items-center gap-3 px-4 py-2.5"><Icon name={r.icon} size={16} className={tone(r.color).text} /><span className="flex-1 truncate">{r.title}</span></Link>)}
              </div>
            </section>
          )}
          {goal.notes && (
            <section>
              <h3 className="mb-1.5 px-1 text-[15px] font-semibold">Notizen</h3>
              <p className="card whitespace-pre-wrap p-4 text-[15px] leading-relaxed">{goal.notes}</p>
            </section>
          )}
          <section>
            <h3 className="mb-1.5 px-1 text-[15px] font-semibold">Historie</h3>
            <div className="card max-h-64 divide-y divide-sep/20 overflow-y-auto dark:divide-sep/40">
              {[...goal.history].reverse().slice(0, 30).map((h, i) => (
                <div key={i} className="flex justify-between px-4 py-2 text-[14px]"><span className="text-label3">{new Date(h.at).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })}</span><span className="tabular-nums">{h.progress} %</span></div>
              ))}
              {goal.history.length === 0 && <p className="px-4 py-3 text-[14px] text-label3">Noch keine Einträge.</p>}
            </div>
          </section>
        </aside>
      </div>
    </Page>
  );
}
