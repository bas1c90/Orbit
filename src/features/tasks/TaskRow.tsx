import clsx from 'clsx';
import { Checkbox } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/Icon';
import { useEditors } from '@/features/editors/EditorContext';
import { useFeedback } from '@/components/ui/feedback';
import { saveTask, toggleTask } from '@/db/repo';
import { PRIORITY, TASK_CATEGORY, tone } from '@/lib/meta';
import { relativeDue } from '@/lib/date';
import type { Goal, Task } from '@/types';

export function TaskRow({ task, goal, compact, showCategory = true }: { task: Task; goal?: Goal; compact?: boolean; showCategory?: boolean }) {
  const { openTask } = useEditors();
  const { toast } = useFeedback();
  const done = task.status === 'done';
  const due = task.dueDate ? relativeDue(task.dueDate) : null;
  const checklistDone = task.checklist.filter((c) => c.done).length;

  const onToggle = async () => {
    const prev = task;
    await toggleTask(task);
    if (!done) toast(task.recurrence ? 'Erledigt – nächste Wiederholung geplant' : 'Erledigt', {
      icon: 'CheckCircle2',
      action: task.recurrence ? undefined : { label: 'Rückgängig', onClick: () => saveTask({ ...prev, status: prev.status }) },
    });
  };

  return (
    <div className={clsx('group flex w-full items-start gap-3 px-4 transition-opacity', compact ? 'py-2' : 'py-2.5', done && 'opacity-55')}>
      <div className="pt-0.5">
        <Checkbox checked={done} onChange={onToggle} label={`${task.title} ${done ? 'als offen markieren' : 'erledigen'}`}
          color={task.priority === 'critical' || task.priority === 'high' ? PRIORITY[task.priority].color : 'accent'} />
      </div>
      <button type="button" onClick={() => openTask({ id: task.id })} className="min-w-0 flex-1 text-left">
        <span className={clsx('block text-[17px] leading-snug', done && 'line-through text-label3')}>
          {(task.priority === 'high' || task.priority === 'critical') && !done && (
            <span className={clsx('mr-1 font-bold', tone(PRIORITY[task.priority].color).text)}>{task.priority === 'critical' ? '!!!' : '!!'}</span>
          )}
          {task.title}
        </span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-label3">
          {due && !done && (
            <span className={clsx('inline-flex items-center gap-1', due.tone === 'overdue' && 'text-ios-red font-medium', due.tone === 'soon' && 'text-ios-orange')}>
              <Icon name="Flag" size={12} />{due.label}{task.dueTime ? `, ${task.dueTime}` : ''}
            </span>
          )}
          {task.recurrence && <Icon name="Repeat" size={12} aria-label="Wiederkehrend" />}
          {task.reminder && <Icon name="BellRing" size={12} aria-label="Erinnerung" />}
          {task.checklist.length > 0 && <span className="inline-flex items-center gap-1"><Icon name="ListChecks" size={12} />{checklistDone}/{task.checklist.length}</span>}
          {goal && <span className="inline-flex max-w-[160px] items-center gap-1 truncate"><Icon name="Target" size={12} />{goal.title}</span>}
          {showCategory && !compact && <span className={tone(TASK_CATEGORY[task.category].color).text}>{TASK_CATEGORY[task.category].label}</span>}
          {task.status === 'in_progress' && <span className="text-ios-blue">In Arbeit</span>}
          {task.status === 'waiting' && <span className="text-ios-yellow">Wartet</span>}
        </span>
      </button>
    </div>
  );
}
