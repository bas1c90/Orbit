import { useNavigate } from 'react-router-dom';
import { IconButton } from '@/components/ui/primitives';
import { useUnread } from '@/components/layout/AppShell';
import { useManualSync } from './AppActions';

/** Mitteilungen & Einstellungen – auf dem Smartphone in der Kopfzeile, auf dem Desktop in der Seitenleiste. */
export function HeaderButtons() {
  const nav = useNavigate();
  const unread = useUnread();
  const sync = useManualSync();
  return (
    <span className="flex md:hidden">
      {sync.enabled && <IconButton icon={sync.error ? 'CloudOff' : 'RefreshCw'} label="Jetzt abgleichen" spin={sync.syncing} onClick={() => void sync.run()} className={sync.error ? '!text-ios-red' : undefined} />}
      <IconButton icon="Bell" label="Mitteilungen" badge={unread} onClick={() => nav('/benachrichtigungen')} />
      <IconButton icon="Settings" label="Einstellungen" onClick={() => nav('/einstellungen')} />
    </span>
  );
}
