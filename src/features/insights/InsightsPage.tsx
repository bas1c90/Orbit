import { useMemo, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { db } from '@/db/db';
import { Page } from '@/components/layout/Page';
import { EmptyState, ProgressBar, Segmented } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/Icon';
import { HeaderButtons } from '@/features/shared/HeaderButtons';
import { addDays, isoWeek, MONTHS, startOfWeek, toISODate, today } from '@/lib/date';
import { GOAL_CATEGORY, TASK_CATEGORY, tone } from '@/lib/meta';
import { completionRate, currentStreak } from '@/lib/routines';
import type { GoalCategory, TaskCategory } from '@/types';

type Range = '4w' | '3m' | '12m';
const tooltipStyle = { background: 'rgb(var(--card))', border: '0.5px solid var(--c-sep)', borderRadius: 10, fontSize: 13, color: 'rgb(var(--label))' };
const axis = { axisLine: false, tickLine: false } as const;

function Chart({ title, subtitle, children, table }: { title: string; subtitle?: string; children: ReactNode; table?: { head: string[]; rows: (string | number)[][] } }) {
  const [showTable, setShowTable] = useState(false);
  return (
    <section className="card min-w-0 p-4">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div><h2 className="text-[17px] font-semibold">{title}</h2>{subtitle && <p className="text-[13px] text-label3">{subtitle}</p>}</div>
        {table && <button className="shrink-0 text-[13px] text-accent" onClick={() => setShowTable(!showTable)} aria-pressed={showTable}>{showTable ? 'Diagramm' : 'Tabelle'}</button>}
      </div>
      {showTable && table ? (
        <div className="max-h-56 overflow-auto text-[13px]">
          <table className="w-full"><thead><tr>{table.head.map((h) => <th key={h} className="pb-1 text-left font-medium text-label3">{h}</th>)}</tr></thead>
            <tbody>{table.rows.map((r, i) => <tr key={i} className="hairline-t">{r.map((c, j) => <td key={j} className="py-1 tabular-nums">{c}</td>)}</tr>)}</tbody></table>
        </div>
      ) : children}
    </section>
  );
}

function Kpi({ label, value, sub, icon, color, className }: { label: string; value: ReactNode; sub?: string; icon: string; color: string; className?: string }) {
  return (
    <div className={`card min-w-0 p-3.5 ${className || ''}`}>
      <div className="mb-2 flex items-start gap-1.5 text-[13px] font-medium leading-tight text-label3"><Icon name={icon} size={15} className={tone(color).text} />{label}</div>
      <p className="text-[28px] font-bold leading-none tabular-nums">{value}</p>
      {sub && <p className="mt-1 text-[12px] text-label3">{sub}</p>}
    </div>
  );
}

export function InsightsPage() {
  const [range, setRange] = useState<Range>('3m');
  const data = useLiveQuery(async () => ({
    activity: await db.activity.toArray(), goals: await db.goals.toArray(), tasks: await db.tasks.toArray(), routines: await db.routines.filter((r) => !r.archived).toArray(),
  }), []);

  const stats = useMemo(() => {
    if (!data) return null;
    const days = range === '4w' ? 28 : range === '3m' ? 91 : 365;
    const from = toISODate(addDays(new Date(), -days + 1));
    const act = data.activity.filter((a) => a.date >= from);
    const tasksDone = act.filter((a) => a.type === 'task_done');
    const goalsDone = act.filter((a) => a.type === 'goal_done');
    const msDone = act.filter((a) => a.type === 'milestone_done');
    const routinesDone = act.filter((a) => a.type === 'routine_done');
    const t = today();
    const closed = data.goals.filter((g) => g.status === 'completed' || g.status === 'abandoned' || (g.dueDate && g.dueDate < t));
    const rate = closed.length ? Math.round((data.goals.filter((g) => g.status === 'completed').length / closed.length) * 100) : null;

    // Pro Woche (12 Wochen bzw. passend zum Zeitraum)
    const nWeeks = range === '4w' ? 4 : range === '3m' ? 13 : 52;
    const ws0 = startOfWeek(new Date());
    const weeks = Array.from({ length: nWeeks }, (_, i) => {
      const s = addDays(ws0, -(nWeeks - 1 - i) * 7);
      const si = toISODate(s), ei = toISODate(addDays(s, 6));
      const inW = (d: string) => d >= si && d <= ei;
      const tasks = data.activity.filter((a) => a.type === 'task_done' && inW(a.date)).length;
      // Routinen-Quote der Woche
      let due = 0, done = 0;
      for (const r of data.routines) {
        if (r.frequency === 'weekly') { if (si >= r.createdAt.slice(0, 10) || ei >= r.createdAt.slice(0, 10)) { due += r.timesPerWeek; done += Math.min(r.timesPerWeek, r.completions.filter(inW).length); } continue; }
        for (let k = 0; k < 7; k++) {
          const d = addDays(s, k); const iso = toISODate(d);
          if (iso > t || iso < r.createdAt.slice(0, 10)) continue;
          if (r.weekdays.includes(d.getDay())) { due++; if (r.completions.includes(iso)) done++; }
        }
      }
      return { label: `KW ${isoWeek(s)}`, tasks, routine: due ? Math.round((done / due) * 100) : null };
    });

    // Produktivität pro Monat (Aufgaben + Meilensteine + Routinen + Ziele)
    const months = Array.from({ length: 12 }, (_, i) => {
      const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 11 + i);
      const key = toISODate(d).slice(0, 7);
      const n = data.activity.filter((a) => a.date.startsWith(key) && a.type !== 'goal_progress').length;
      return { label: `${MONTHS[d.getMonth()].slice(0, 3)}`, key, value: n };
    });

    // Zeitaufwand pro Kategorie (Schätzung erledigter Aufgaben)
    const timeByCat = (Object.keys(TASK_CATEGORY) as TaskCategory[]).map((c) => ({
      c, label: TASK_CATEGORY[c].label, minutes: tasksDone.filter((a) => a.category === c).reduce((s, a) => s + (a.minutes || 0), 0), count: tasksDone.filter((a) => a.category === c).length,
    })).filter((x) => x.count > 0).sort((a, b) => b.minutes - a.minutes || b.count - a.count);

    const goalByCat = (Object.keys(GOAL_CATEGORY) as GoalCategory[]).map((c) => {
      const gs = data.goals.filter((g) => g.category === c && !g.archived && g.status !== 'abandoned');
      return { c, label: GOAL_CATEGORY[c].label, total: gs.length, done: gs.filter((g) => g.status === 'completed').length, avg: gs.length ? Math.round(gs.reduce((s, g) => s + (g.status === 'completed' ? 100 : g.progress), 0) / gs.length) : 0 };
    }).filter((x) => x.total);

    const longGoals = data.goals.filter((g) => g.horizon === 'long' && !g.archived && g.status !== 'abandoned').sort((a, b) => b.progress - a.progress);
    return { tasksDone: tasksDone.length, goalsDone: goalsDone.length, msDone: msDone.length, routinesDone: routinesDone.length, rate, weeks, months, timeByCat, goalByCat, longGoals, routines: data.routines };
  }, [data, range]);

  const empty = data && data.activity.length === 0 && data.goals.length === 0;
  return (
    <Page title="Insights" wide actions={<HeaderButtons />}>
      <Segmented<Range> className="mb-4 md:max-w-xs" value={range} onChange={setRange} options={[{ value: '4w', label: '4 Wochen' }, { value: '3m', label: '3 Monate' }, { value: '12m', label: '12 Monate' }]} />
      {!stats ? <div className="py-20 text-center text-label3">Lade …</div> : empty ? (
        <EmptyState icon="ChartNoAxesColumn" title="Noch keine Daten" text="Sobald du Aufgaben erledigst, Ziele verfolgst und Routinen abhakst, erscheinen hier deine Auswertungen." />
      ) : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
            <Kpi label="Aufgaben" value={stats.tasksDone} icon="CheckCircle2" color="ios-blue" />
            <Kpi label="Ziele erreicht" value={stats.goalsDone} icon="Trophy" color="ios-green" />
            <Kpi label="Zielerreichung" value={stats.rate === null ? '–' : `${stats.rate}%`} sub="der fälligen Ziele" icon="Percent" color="ios-purple" />
            <Kpi label="Meilensteine" value={stats.msDone} icon="Diamond" color="ios-yellow" />
            <Kpi label="Routinen" value={stats.routinesDone} icon="Repeat" color="ios-orange" className="col-span-2 md:col-span-1" />
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Chart title="Erledigte Aufgaben pro Woche" subtitle="Produktivität pro Woche"
              table={{ head: ['Woche', 'Aufgaben'], rows: stats.weeks.map((w) => [w.label, w.tasks]) }}>
              <div className="h-48">
                <ResponsiveContainer>
                  <BarChart data={stats.weeks} margin={{ top: 4, right: 4, left: -28, bottom: 0 }} barCategoryGap={2}>
                    <CartesianGrid vertical={false} stroke="var(--c-sep)" strokeDasharray="0" />
                    <XAxis dataKey="label" {...axis} minTickGap={16} />
                    <YAxis allowDecimals={false} {...axis} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v) => [v, 'Aufgaben']} cursor={{ fill: 'rgb(var(--fill) / .12)' }} />
                    <Bar dataKey="tasks" fill="var(--c-accent)" radius={[4, 4, 0, 0]} maxBarSize={22} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Chart>

            <Chart title="Produktivität über 12 Monate" subtitle="Erledigte Aufgaben, Meilensteine, Ziele & Routinen"
              table={{ head: ['Monat', 'Einträge'], rows: stats.months.map((m) => [m.key, m.value]) }}>
              <div className="h-48">
                <ResponsiveContainer>
                  <LineChart data={stats.months} margin={{ top: 6, right: 8, left: -28, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="var(--c-sep)" />
                    <XAxis dataKey="label" {...axis} />
                    <YAxis allowDecimals={false} {...axis} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v) => [v, 'Erledigt']} />
                    <Line type="monotone" dataKey="value" stroke="var(--c-accent)" strokeWidth={2} dot={{ r: 4, strokeWidth: 2, fill: 'rgb(var(--card))' }} activeDot={{ r: 5 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Chart>

            <Chart title="Entwicklung der Routinen" subtitle="Erfüllungsquote pro Woche in %"
              table={{ head: ['Woche', 'Quote'], rows: stats.weeks.map((w) => [w.label, w.routine === null ? '–' : `${w.routine} %`]) }}>
              {stats.routines.length ? (
                <>
                  <div className="h-40">
                    <ResponsiveContainer>
                      <LineChart data={stats.weeks} margin={{ top: 6, right: 8, left: -28, bottom: 0 }}>
                        <CartesianGrid vertical={false} stroke="var(--c-sep)" />
                        <XAxis dataKey="label" {...axis} minTickGap={16} />
                        <YAxis domain={[0, 100]} {...axis} />
                        <Tooltip contentStyle={tooltipStyle} formatter={(v) => [`${v} %`, 'Quote']} />
                        <Line type="monotone" dataKey="routine" stroke="var(--c-orange)" strokeWidth={2} connectNulls dot={{ r: 4, strokeWidth: 2, fill: 'rgb(var(--card))' }} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                  <ul className="mt-3 divide-y divide-sep/20 text-[14px] dark:divide-sep/40">
                    {stats.routines.slice(0, 5).map((r) => (
                      <li key={r.id} className="flex items-center gap-2 py-1.5">
                        <Icon name={r.icon} size={15} className={tone(r.color).text} /><span className="flex-1 truncate">{r.title}</span>
                        <span className="flex items-center gap-0.5 text-label3"><Icon name="Flame" size={13} />{currentStreak(r)}</span>
                        <span className="w-12 text-right tabular-nums">{completionRate(r, 30)} %</span>
                      </li>
                    ))}
                  </ul>
                </>
              ) : <p className="py-6 text-center text-[14px] text-label3">Noch keine Routinen.</p>}
            </Chart>

            <Chart title="Zeitaufwand pro Kategorie" subtitle="Summe geschätzter Dauer erledigter Aufgaben im Zeitraum">
              {stats.timeByCat.length ? (
                <ul className="space-y-2.5">
                  {stats.timeByCat.map((x) => {
                    const max = Math.max(...stats.timeByCat.map((y) => y.minutes), 1);
                    return (
                      <li key={x.c} title={`${x.count} Aufgaben`}>
                        <div className="mb-1 flex justify-between text-[14px]"><span>{x.label}</span><span className="tabular-nums text-label3">{x.minutes ? `${(x.minutes / 60).toFixed(1).replace('.', ',')} Std.` : '–'} · {x.count}×</span></div>
                        <ProgressBar value={(x.minutes / max) * 100} />
                      </li>
                    );
                  })}
                  {stats.timeByCat.every((x) => !x.minutes) && <p className="text-[13px] text-label3">Tipp: Gib bei Aufgaben einen Zeitaufwand an, um hier Stunden zu sehen.</p>}
                </ul>
              ) : <p className="py-6 text-center text-[14px] text-label3">Keine erledigten Aufgaben im Zeitraum.</p>}
            </Chart>

            <Chart title="Zielerreichung nach Kategorien" subtitle="Ø Fortschritt · erreicht/gesamt">
              {stats.goalByCat.length ? (
                <ul className="space-y-2.5">
                  {stats.goalByCat.map((x) => (
                    <li key={x.c}>
                      <div className="mb-1 flex justify-between text-[14px]"><span>{x.label}</span><span className="tabular-nums text-label3">{x.avg} % · {x.done}/{x.total}</span></div>
                      <ProgressBar value={x.avg} />
                    </li>
                  ))}
                </ul>
              ) : <p className="py-6 text-center text-[14px] text-label3">Noch keine Ziele.</p>}
            </Chart>

            <Chart title="Fortschritt langfristiger Ziele">
              {stats.longGoals.length ? (
                <ul className="space-y-2.5">
                  {stats.longGoals.slice(0, 8).map((g) => (
                    <li key={g.id}>
                      <div className="mb-1 flex justify-between gap-2 text-[14px]"><span className="truncate">{g.title}</span><span className="tabular-nums text-label3">{g.progress} %</span></div>
                      <ProgressBar value={g.progress} color={g.status === 'completed' ? 'ios-green' : 'accent'} />
                    </li>
                  ))}
                </ul>
              ) : <p className="py-6 text-center text-[14px] text-label3">Noch keine langfristigen Ziele.</p>}
            </Chart>
          </div>
        </>
      )}
    </Page>
  );
}
