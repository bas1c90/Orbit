import { useMemo, useState } from 'react';
import clsx from 'clsx';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { db } from '@/db/db';
import { Page } from '@/components/layout/Page';
import { Button, EmptyState, IconButton, ProgressBar } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/Icon';
import { useEditors } from '@/features/editors/EditorContext';
import { GoalCard, isGoalOverdue } from './GoalCard';
import { HeaderButtons } from '@/features/shared/HeaderButtons';
import { GOAL_CATEGORY, PRIORITY, tone } from '@/lib/meta';
import { daysBetween, formatDate, today } from '@/lib/date';
import type { Goal, GoalCategory } from '@/types';

type Tab = 'active' | 'short' | 'long' | 'done' | 'archive';

export function GoalsPage() {
  const [tab, setTab] = useState<Tab>('active');
  const [cat, setCat] = useState<GoalCategory | ''>('');
  const [sort, setSort] = useState<'due' | 'priority' | 'progress'>('due');
  const { openGoal } = useEditors();
  const goals = useLiveQuery(() => db.goals.toArray(), [], undefined);

  const subCounts = useMemo(() => {
    const m = new Map<string, number>();
    goals?.forEach((g) => g.parentId && m.set(g.parentId, (m.get(g.parentId) || 0) + 1));
    return m;
  }, [goals]);

  if (!goals) return <Page title="Ziele"><div className="py-20 text-center text-label3">Lade …</div></Page>;
  const live = goals.filter((g) => !g.archived);
  const open = live.filter((g) => g.status !== 'completed' && g.status !== 'abandoned');
  const overdue = open.filter(isGoalOverdue);
  const completed = live.filter((g) => g.status === 'completed');
  const t = today();
  const milestones = open.flatMap((g) => g.milestones.filter((m) => !m.done && m.dueDate).map((m) => ({ m, g })))
    .sort((a, b) => a.m.dueDate!.localeCompare(b.m.dueDate!)).slice(0, 4);

  const byCategory = (Object.keys(GOAL_CATEGORY) as GoalCategory[]).map((c) => {
    const gs = live.filter((g) => g.category === c && g.status !== 'abandoned');
    return { c, count: gs.length, avg: gs.length ? Math.round(gs.reduce((a, g) => a + (g.status === 'completed' ? 100 : g.progress), 0) / gs.length) : 0 };
  }).filter((x) => x.count);

  let list: Goal[] = tab === 'active' ? open : tab === 'short' ? open.filter((g) => g.horizon === 'short') : tab === 'long' ? open.filter((g) => g.horizon === 'long')
    : tab === 'done' ? completed : goals.filter((g) => g.archived);
  if (cat) list = list.filter((g) => g.category === cat);
  // Nur Top-Level, Unterziele erscheinen unter dem Elternziel (außer Filter würden sie verstecken)
  const ids = new Set(list.map((g) => g.id));
  const top = list.filter((g) => !g.parentId || !ids.has(g.parentId));
  top.sort((a, b) => sort === 'priority' ? PRIORITY[b.priority].rank - PRIORITY[a.priority].rank
    : sort === 'progress' ? b.progress - a.progress : (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));

  return (
    <Page title="Ziele" wide actions={<><HeaderButtons /><IconButton icon="Plus" label="Neues Ziel" onClick={() => openGoal({ horizon: tab === 'long' ? 'long' : 'short' })} /></>}>
      <Link to="/insights" className="card row-tap mb-4 flex items-center gap-3 px-4 py-3 md:hidden">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-ios-indigo text-white"><Icon name="ChartNoAxesColumn" size={18} /></span>
        <span className="flex-1"><span className="block text-[16px] font-medium">Insights</span><span className="block text-[13px] text-label3">Fortschritt, Trends und Auswertungen</span></span>
        <Icon name="ChevronRight" size={18} className="text-label3" />
      </Link>
      {live.length > 0 && (
        <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            { label: 'Aktiv', value: open.length, icon: 'Target', color: 'ios-blue', onClick: () => setTab('active') },
            { label: 'Erreicht', value: completed.length, icon: 'Trophy', color: 'ios-green', onClick: () => setTab('done') },
            { label: 'Überfällig', value: overdue.length, icon: 'AlertCircle', color: overdue.length ? 'ios-red' : 'ios-gray', onClick: () => setTab('active') },
            { label: 'Ø Fortschritt', value: `${open.length ? Math.round(open.reduce((a, g) => a + g.progress, 0) / open.length) : 0}%`, icon: 'TrendingUp', color: 'ios-purple' },
          ].map((s) => (
            <button key={s.label} onClick={s.onClick} className="card tap flex flex-col items-start gap-2 p-3.5 text-left">
              <span className={clsx('grid h-8 w-8 place-items-center rounded-full text-white', tone(s.color).bg)}><Icon name={s.icon} size={17} /></span>
              <span className="text-[26px] font-bold leading-none tabular-nums">{s.value}</span>
              <span className="text-[13px] font-medium text-label3">{s.label}</span>
            </button>
          ))}
        </div>
      )}

      <div className="md:grid md:grid-cols-[minmax(0,1fr)_300px] md:gap-6">
        <div>
          <div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-none md:mx-0 md:px-0" role="tablist" aria-label="Zielfilter">
            {([['active', 'Aktiv', open.length], ['short', 'Kurzfristig', open.filter((g) => g.horizon === 'short').length], ['long', 'Langfristig', open.filter((g) => g.horizon === 'long').length], ['done', 'Erreicht', completed.length], ['archive', 'Archiv', goals.filter((g) => g.archived).length]] as [Tab, string, number][]).map(([v, l, n]) => (
              <button key={v} role="tab" aria-selected={tab === v} onClick={() => setTab(v)}
                className={clsx('tap flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[14px] font-medium', tab === v ? 'bg-accent text-white' : 'bg-card text-label')}>
                {l}<span className={clsx('text-[12px] tabular-nums', tab === v ? 'text-white/75' : 'text-label3')}>{n}</span>
              </button>
            ))}
          </div>
          <div className="mb-4 flex gap-2">
            <select className="pill-select min-w-0 flex-1" value={cat} onChange={(e) => setCat(e.target.value as GoalCategory)} aria-label="Kategorie">
              <option value="">Alle Kategorien</option>
              {Object.entries(GOAL_CATEGORY).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}
            </select>
            <select className="pill-select min-w-0 flex-1" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label="Sortierung">
              <option value="due">Zieldatum</option><option value="priority">Priorität</option><option value="progress">Fortschritt</option>
            </select>
          </div>
          {overdue.length > 0 && tab === 'active' && (
            <div className="mb-4 flex items-center gap-3 rounded-card bg-ios-red/12 p-3 text-[15px] text-ios-red" role="status">
              <Icon name="AlertCircle" size={20} /><span><b>{overdue.length}</b> {overdue.length === 1 ? 'Ziel hat' : 'Ziele haben'} das Zieldatum überschritten.</span>
            </div>
          )}
          {top.length === 0 ? (
            <EmptyState icon="Target" title={tab === 'done' ? 'Noch keine Ziele erreicht' : tab === 'archive' ? 'Archiv ist leer' : 'Keine Ziele'}
              text={tab === 'long' ? 'Langfristige Ziele: Jahresziele, Karriere, Finanzen, Gesundheit …' : 'Setze dir ein klares Ziel und zerlege es in Meilensteine.'}
              action={tab !== 'done' && tab !== 'archive' && <Button icon="Plus" onClick={() => openGoal({ horizon: tab === 'long' ? 'long' : 'short' })}>Ziel erstellen</Button>} />
          ) : (
            <div className="space-y-3">
              {top.map((g) => (
                <div key={g.id}>
                  <GoalCard goal={g} subCount={subCounts.get(g.id)} />
                  {list.filter((s) => s.parentId === g.id).length > 0 && (
                    <div className="ml-6 mt-2 space-y-2 border-l-2 border-sep/30 pl-3">
                      {list.filter((s) => s.parentId === g.id).map((s) => <GoalCard key={s.id} goal={s} subCount={subCounts.get(s.id)} />)}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <aside className="mt-8 space-y-6 md:mt-0">
          {milestones.length > 0 && (
            <section>
              <h3 className="mb-1.5 px-1 text-[15px] font-semibold">Bevorstehende Meilensteine</h3>
              <div className="card divide-y divide-sep/20 dark:divide-sep/40">
                {milestones.map(({ m, g }) => {
                  const d = daysBetween(t, m.dueDate!);
                  return (
                    <Link key={m.id} to={`/ziele/${g.id}`} className="row-tap flex items-center gap-3 px-4 py-2.5">
                      <Icon name="Diamond" size={16} className={d < 0 ? 'text-ios-red' : 'text-ios-yellow'} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[15px]">{m.title}</p>
                        <p className="truncate text-[12px] text-label3">{g.title}</p>
                      </div>
                      <span className={clsx('text-[13px]', d < 0 ? 'text-ios-red' : d <= 3 ? 'text-ios-orange' : 'text-label3')}>{formatDate(m.dueDate)}</span>
                    </Link>
                  );
                })}
              </div>
            </section>
          )}
          {byCategory.length > 0 && (
            <section>
              <h3 className="mb-1.5 px-1 text-[15px] font-semibold">Fortschritt nach Kategorie</h3>
              <div className="card space-y-3 p-4">
                {byCategory.map(({ c, count, avg }) => (
                  <button key={c} className="block w-full text-left" onClick={() => setCat(cat === c ? '' : c)}>
                    <div className="mb-1 flex justify-between text-[14px]">
                      <span className={clsx('flex items-center gap-1.5', cat === c && 'font-semibold')}><Icon name={GOAL_CATEGORY[c].icon} size={14} className={tone(GOAL_CATEGORY[c].color).text} />{GOAL_CATEGORY[c].label} <span className="text-label3">({count})</span></span>
                      <span className="tabular-nums text-label3">{avg}%</span>
                    </div>
                    <ProgressBar value={avg} color={GOAL_CATEGORY[c].color} />
                  </button>
                ))}
              </div>
            </section>
          )}
        </aside>
      </div>
    </Page>
  );
}
