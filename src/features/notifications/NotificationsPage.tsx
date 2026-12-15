import { UpdateNotice } from '@/features/shared/AppActions';
import { useAppUpdate } from '@/lib/pwa';
import clsx from 'clsx';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import { db } from '@/db/db';
import { Page } from '@/components/layout/Page';
import { Button, EmptyState } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/Icon';
import { timeAgo } from '@/lib/date';
import type { NotificationKind } from '@/types';

export const KIND_META: Record<NotificationKind, { label: string; icon: string; color: string }> = {
  deadline_soon: { label: 'Deadline nähert sich', icon: 'Flag', color: 'bg-ios-orange' },
  task_overdue: { label: 'Aufgabe überfällig', icon: 'AlertCircle', color: 'bg-ios-red' },
  daily_goal: { label: 'Tagesziel', icon: 'Target', color: 'bg-ios-green' },
  weekly_goal_missed: { label: 'Wochenziel nicht erreicht', icon: 'CalendarX', color: 'bg-ios-gray' },
  news_digest: { label: 'Nachrichtenüberblick', icon: 'Newspaper', color: 'bg-ios-purple' },
  milestone_upcoming: { label: 'Meilenstein', icon: 'Diamond', color: 'bg-ios-yellow' },
  event_upcoming: { label: 'Termin', icon: 'Calendar', color: 'bg-ios-red' },
  reminder: { label: 'Erinnerung', icon: 'BellRing', color: 'bg-ios-blue' },
  goal_overdue: { label: 'Ziel überfällig', icon: 'Hourglass', color: 'bg-ios-red' },
  checklist: { label: 'Checkliste', icon: 'ListChecks', color: 'bg-ios-teal' },
};

export function NotificationsPage() {
  const nav = useNavigate();
  const items = useLiveQuery(() => db.notifications.filter((n) => !n.dismissed).toArray(), [], undefined);
  const list = (items || []).sort((a, b) => Number(a.read) - Number(b.read) || b.at.localeCompare(a.at));
  const unread = list.filter((n) => !n.read);
  const { available } = useAppUpdate();
  return (
    <Page title="Mitteilungen" back={{ label: 'Zurück', mobileOnly: true }}
      actions={<Button size="sm" variant="plain" onClick={() => nav('/einstellungen/mitteilungen')}>Anpassen</Button>}>
      {unread.length > 0 && (
        <div className="mb-3 flex justify-end gap-4 text-[15px]">
          <button className="text-accent" onClick={() => db.notifications.bulkUpdate(unread.map((n) => ({ key: n.id, changes: { read: true } })))}>Alle gelesen</button>
        </div>
      )}
      {available && <div className="mb-2"><UpdateNotice /></div>}
      {!items ? <div className="py-20 text-center text-label3">Lade …</div> : list.length === 0 ? (available ? null :
        <EmptyState icon="BellOff" title="Keine Mitteilungen" text="Hier erscheinen Deadlines, überfällige Aufgaben, Termine, Meilensteine und Erinnerungen." />
      ) : (
        <ul className="space-y-2">
          {list.map((n) => {
            const m = KIND_META[n.kind] ?? KIND_META.reminder;
            return (
              <li key={n.id} className={clsx('card flex items-start gap-3 p-3.5 animate-slide-up', n.read && 'opacity-60')}>
                <span className={clsx('grid h-9 w-9 shrink-0 place-items-center rounded-[10px] text-white', m.color)}><Icon name={m.icon} size={18} /></span>
                <button className="min-w-0 flex-1 text-left" onClick={async () => { await db.notifications.update(n.id, { read: true }); if (n.link) nav(n.link); }}>
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-[15px] font-semibold">{n.title}</span>
                    <span className="shrink-0 text-[12px] text-label3">{timeAgo(n.at)}</span>
                  </span>
                  <span className="block text-[14px] leading-snug text-label2">{n.body}</span>
                </button>
                <button aria-label="Mitteilung entfernen" className="grid h-8 w-8 shrink-0 place-items-center text-label3" onClick={() => db.notifications.update(n.id, { dismissed: true, read: true })}><Icon name="X" size={16} /></button>
                {!n.read && <span className="sr-only">Ungelesen</span>}
              </li>
            );
          })}
        </ul>
      )}
    </Page>
  );
}
