import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Sheet } from '@/components/ui/Sheet';
import { useEditors } from '@/features/editors/EditorContext';
import { useAppNav, useTrackHistory } from '@/lib/history';
import { NAV } from '@/components/layout/nav';

const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
export const MOD = isMac ? '⌘' : 'Strg';

export const SHORTCUTS: [string, string][] = [
  [`${MOD} + K`, 'Schnell eintragen (z. B. „Mo 13:00 Meeting“)'],
  ['N', 'Neu: Aufgabe, Termin, Notiz … je nach Bereich'],
  ['1 – 5', 'Home, Ziele, Planung, News, Insights'],
  ['A / K / R / O', 'Aufgaben, Kalender, Routinen, Notizen'],
  ['E', 'Einstellungen'],
  ['Esc', 'Fenster schließen'],
  ['?', 'Diese Übersicht'],
];

function typing(t: EventTarget | null) {
  const el = t as HTMLElement | null;
  return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
}

function focusQuickAdd(): boolean {
  const el = document.querySelector<HTMLInputElement>('input[aria-label="Schnell eintragen"]');
  if (el) { el.focus(); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); return true; }
  return false;
}

/**
 * Tastaturkürzel für Windows/Mac und Einstiegspunkte aus App-Verknüpfungen
 * (Android: Symbol lange drücken, Windows: Rechtsklick in der Taskleiste) über ?neu=…
 */
export function Shortcuts() {
  const [help, setHelp] = useState(false);
  useTrackHistory();
  const loc = useLocation();
  const navigate = useNavigate();
  const { goTab } = useAppNav();
  const { openTask, openEvent, openNote, openRoutine, openGoal } = useEditors();

  // ?neu=aufgabe|termin|notiz|schnell
  useEffect(() => {
    const q = new URLSearchParams(loc.search).get('neu');
    if (!q) return;
    navigate(loc.pathname, { replace: true });
    if (q === 'aufgabe') openTask();
    else if (q === 'termin') openEvent();
    else if (q === 'notiz') openNote();
    else if (q === 'schnell') setTimeout(focusQuickAdd, 300);
  }, [loc.search]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.documentElement.classList.contains('sheet-open')) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (!focusQuickAdd()) { goTab('/'); setTimeout(focusQuickAdd, 250); }
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || typing(e.target)) return;
      const k = e.key.toLowerCase();
      const n = Number(e.key);
      if (n >= 1 && n <= NAV.length) { goTab(NAV[n - 1].to); return; }
      const sub: Record<string, string> = { a: '/planung/aufgaben', k: '/planung/kalender', r: '/planung/routinen', o: '/planung/notizen', e: '/einstellungen' };
      if (sub[k]) { goTab(sub[k]); return; }
      if (k === 'n') {
        e.preventDefault();
        const p = loc.pathname;
        if (p.startsWith('/planung/kalender')) openEvent();
        else if (p.startsWith('/planung/notizen')) openNote();
        else if (p.startsWith('/planung/routinen')) openRoutine();
        else if (p.startsWith('/ziele')) openGoal();
        else openTask();
        return;
      }
      if (e.key === '?') setHelp(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [loc.pathname, goTab, openTask, openEvent, openNote, openRoutine, openGoal]);

  return <ShortcutHelp open={help} onClose={() => setHelp(false)} />;
}

export function ShortcutHelp({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Tastaturkürzel">
      <ul className="card divide-y divide-sep/20 dark:divide-sep/40">
        {SHORTCUTS.map(([k, d]) => (
          <li key={k} className="flex items-center gap-3 px-4 py-2.5">
            <kbd className="min-w-[4.5rem] shrink-0 rounded-md bg-fill/15 px-2 py-1 text-center font-mono text-[13px]">{k}</kbd>
            <span className="text-[15px]">{d}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 px-1 text-[13px] text-label3">Kürzel wirken, solange kein Eingabefeld aktiv ist.</p>
    </Sheet>
  );
}
