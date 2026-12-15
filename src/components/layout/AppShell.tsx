import { AppIcon } from '@/components/ui/AppIcon';
import clsx from 'clsx';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Icon } from '@/components/ui/Icon';
import { CAPTURE_PATH, NAV, PLANNING_SUB, TABS } from './nav';
import { useOpenCapture } from '@/features/capture/useOpenCapture';
import { db } from '@/db/db';
import { useSettings } from '@/lib/settings';
import { useAppNav } from '@/lib/history';
import type { MouseEvent } from 'react';
import { useManualSync } from '@/features/shared/AppActions';
import { useAppUpdate } from '@/lib/pwa';

/** Tab-Links: kein Stapeln im Verlauf, Home springt an den Anfang zurück. */
function useTabClick() {
  const { goTab } = useAppNav();
  return (to: string) => (e: MouseEvent) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; e.preventDefault(); goTab(to); };
}

/** Ungelesene Mitteilungen – eine bereitstehende neue App-Version zählt mit. */
function useUnread() {
  const { available } = useAppUpdate();
  return useLiveQuery(() => db.notifications.filter((n) => !n.read && !n.dismissed).count(), [], 0) + (available ? 1 : 0);
}

function Sidebar() {
  const unread = useUnread();
  const sync = useManualSync();
  const { name, appName } = useSettings();
  const loc = useLocation();
  const tab = useTabClick();
  const link = (active: boolean) => clsx('flex h-9 items-center gap-3 rounded-lg px-2.5 text-[15px] font-medium transition-colors',
    active ? 'bg-accent text-white' : 'text-label hover:bg-fill/15');
  return (
    <aside className="glass fixed inset-y-0 left-0 z-30 hidden w-[244px] flex-col pl-safe md:flex" style={{ boxShadow: 'inset -0.5px 0 0 var(--c-sep)' }} aria-label="Hauptnavigation">
      <div className="flex h-16 items-center gap-2.5 px-5 pt-safe">
        <AppIcon className="h-8 w-8" />
        <div className="min-w-0">
          <p className="text-[15px] font-semibold leading-tight">{appName || 'Orbit'}</p>
          {name && <p className="truncate text-[12px] text-label3">{name}</p>}
        </div>
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-2">
        <NavLink to={CAPTURE_PATH} onClick={tab(CAPTURE_PATH)} className={({ isActive }) => clsx(link(isActive), 'mb-2', !isActive && 'bg-accent/10 text-accent hover:bg-accent/20')}>
          <Icon name="Sparkles" size={19} /><span className="flex-1">Eingabe</span><kbd className="text-[11px] font-normal opacity-70">{/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Strg K'}</kbd>
        </NavLink>
        {NAV.map((n) => (
          <div key={n.to}>
            <NavLink to={n.to} end={'end' in n} onClick={tab(n.to)} className={({ isActive }) => link(isActive && !(n.to === '/planung' && loc.pathname !== '/planung'))}>
              <Icon name={n.icon} size={19} />{n.label}
            </NavLink>
            {n.to === '/planung' && (
              <div className="ml-4 mt-0.5 space-y-0.5 border-l border-sep/30 pl-2">
                {PLANNING_SUB.map((s) => (
                  <NavLink key={s.to} to={s.to} onClick={tab(s.to)} className={({ isActive }) => clsx('flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-[14px] transition-colors', isActive ? 'bg-accent/15 font-semibold text-accent' : 'text-label2 hover:bg-fill/15')}>
                    <Icon name={s.icon} size={16} />{s.label}
                  </NavLink>
                ))}
              </div>
            )}
          </div>
        ))}
      </nav>
      <div className="space-y-0.5 px-3 pb-4">
        {sync.enabled && (
          <button type="button" onClick={() => void sync.run()} disabled={sync.syncing} className={clsx(link(false), 'w-full', sync.error && 'text-ios-red')}>
            <Icon name={sync.error ? 'CloudOff' : 'RefreshCw'} size={19} className={sync.syncing ? 'animate-spin' : undefined} /><span className="flex-1 text-left">{sync.syncing ? 'Gleicht ab …' : 'Jetzt abgleichen'}</span>
          </button>
        )}
        <NavLink to="/benachrichtigungen" onClick={tab('/benachrichtigungen')} className={({ isActive }) => link(isActive)}>
          <Icon name="Bell" size={19} /><span className="flex-1">Mitteilungen</span>
          {unread > 0 && <span className="rounded-full bg-ios-red px-1.5 text-[12px] font-semibold text-white">{unread}</span>}
        </NavLink>
        <NavLink to="/einstellungen" onClick={tab('/einstellungen')} className={({ isActive }) => link(isActive)}><Icon name="Settings" size={19} />Einstellungen</NavLink>
      </div>
    </aside>
  );
}

function TabBar() {
  const tab = useTabClick();
  const loc = useLocation();
  const openCapture = useOpenCapture();
  const onCapture = loc.pathname === CAPTURE_PATH;
  const item = (n: (typeof TABS)[number]) => {
    const extra = false;
    return (
      <NavLink key={n.to} to={n.to} end={'end' in n} onClick={tab(n.to)}
        className={({ isActive }) => clsx('flex flex-1 flex-col items-center justify-center gap-0.5 pt-1 text-[10px] font-medium transition-colors', isActive || extra ? 'text-accent' : 'text-label3')}>
        {({ isActive }) => (<><Icon name={n.icon} size={24} strokeWidth={isActive || extra ? 2.2 : 1.8} /><span>{n.label}</span></>)}
      </NavLink>
    );
  };
  return (
    <nav className="glass hairline-t fixed inset-x-0 bottom-0 z-30 pb-safe md:hidden" aria-label="Hauptnavigation">
      <div className="mx-auto flex h-[50px] max-w-lg items-stretch pl-safe pr-safe">
        {TABS.slice(0, 2).map(item)}
        <div className="flex flex-1 items-center justify-center">
          <button type="button" aria-label="Eingabe – schreiben oder sprechen" aria-current={onCapture ? 'page' : undefined}
            onClick={() => openCapture('type')}
            className={clsx('tap grid h-11 w-11 place-items-center rounded-full text-white shadow-md transition-colors', onCapture ? 'bg-accent ring-4 ring-accent/25' : 'bg-accent')}>
            <Icon name="Plus" size={26} strokeWidth={2.4} />
          </button>
        </div>
        {TABS.slice(2).map(item)}
      </div>
    </nav>
  );
}

export function AppShell() {
  return (
    <div className="min-h-screen supports-[min-height:100lvh]:min-h-[100lvh]">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-[90] focus:rounded-lg focus:bg-accent focus:px-3 focus:py-2 focus:text-white">Zum Inhalt springen</a>
      <Sidebar />
      <main id="main" className="min-h-screen supports-[min-height:100lvh]:min-h-[100lvh] pb-[calc(50px+env(safe-area-inset-bottom)+16px)] md:pb-10 md:pl-[244px]">
        <Outlet />
      </main>
      <TabBar />
    </div>
  );
}

export { useUnread };
