import { useNavigate } from 'react-router-dom';
import { IconButton } from '@/components/ui/primitives';
import { useUnread } from '@/components/layout/AppShell';

/** Mitteilungen & Einstellungen – auf dem Smartphone in der Kopfzeile, auf dem Desktop in der Seitenleiste. */
export function HeaderButtons() {
  const nav = useNavigate();
  const unread = useUnread();
  return (
    <span className="flex md:hidden">
      <IconButton icon="Bell" label="Mitteilungen" badge={unread} onClick={() => nav('/benachrichtigungen')} />
      <IconButton icon="Settings" label="Einstellungen" onClick={() => nav('/einstellungen')} />
    </span>
  );
}
