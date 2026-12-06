import clsx from 'clsx';
import { Link } from 'react-router-dom';
import { ProgressRing } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/Icon';
import { GOAL_CATEGORY, GOAL_STATUS, GOAL_TIMEFRAME, tone } from '@/lib/meta';
import { relativeDue, today } from '@/lib/date';
import type { Goal } from '@/types';

export function isGoalOverdue(g: Goal) {
  return !!g.dueDate && g.dueDate < today() && g.status !== 'completed' && g.status !== 'abandoned';
}

export function GoalCard({ goal, subCount = 0 }: { goal: Goal; subCount?: number }) {
  const cat = GOAL_CATEGORY[goal.category];
  const overdue = isGoalOverdue(goal);
  const due = goal.dueDate ? relativeDue(goal.dueDate) : null;
  const nextMs = goal.milestones.filter((m) => !m.done).sort((a, b) => (a.dueDate || '9').localeCompare(b.dueDate || '9'))[0];
  return (
    <Link to={`/ziele/${goal.id}`} className="card tap flex items-center gap-4 p-4">
      <ProgressRing value={goal.progress} size={54} stroke={5} color={goal.status === 'completed' ? 'var(--c-green)' : tone(cat.color).hex}>
        <span className="text-[13px] font-semibold tabular-nums">{goal.progress}%</span>
      </ProgressRing>
      <div className="min-w-0 flex-1">
        <div className="mb-0.5 flex items-center gap-1.5 text-[12px] font-medium">
          <span className={tone(cat.color).text}>{cat.label}</span>
          <span className="text-label3">· {GOAL_TIMEFRAME[goal.timeframe].label}</span>
        </div>
        <p className="truncate text-[17px] font-semibold leading-snug">{goal.title}</p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[13px] text-label3">
          {goal.status !== 'active' && <span className={tone(GOAL_STATUS[goal.status].color).text}>{GOAL_STATUS[goal.status].label}</span>}
          {due && goal.status !== 'completed' && <span className={clsx(overdue && 'font-medium text-ios-red', due.tone === 'soon' && 'text-ios-orange')}>{overdue ? 'Überfällig' : due.label}</span>}
          {goal.milestones.length > 0 && <span className="inline-flex items-center gap-1"><Icon name="Diamond" size={11} />{goal.milestones.filter((m) => m.done).length}/{goal.milestones.length}</span>}
          {subCount > 0 && <span className="inline-flex items-center gap-1"><Icon name="GitBranch" size={11} />{subCount}</span>}
        </p>
        {nextMs && goal.status !== 'completed' && <p className="mt-1 truncate text-[13px] text-label2"><Icon name="ArrowRight" size={11} className="mr-1 inline" />{nextMs.title}</p>}
      </div>
      <Icon name="ChevronRight" size={18} className="text-label3/60" />
    </Link>
  );
}
