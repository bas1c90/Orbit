import { useSyncExternalStore } from 'react';
import { DEFAULT_APP_NAME, DEFAULT_ICON, type AppIconConfig } from './brand';

// Kleine Einstellungen liegen in LocalStorage (synchron beim Start verfügbar, z. B. für das Theme).
export type ThemeMode = 'dark' | 'light' | 'auto';
export type AccentColor = 'blue' | 'indigo' | 'purple' | 'pink' | 'red' | 'orange' | 'green' | 'teal';

export type WidgetId =
  | 'overview' | 'tasks' | 'deadlines' | 'events' | 'goals' | 'milestones' | 'checklists' | 'news' | 'notifications' | 'quick' | 'capture' | 'notes' | 'agenda';

export interface WidgetConfig { id: WidgetId; visible: boolean; size: 'full' | 'half' }

export interface Interest { id: string; label: string; keywords: string[]; enabled: boolean; weight: number }

export interface NotificationPrefs {
  deadline_soon: boolean;
  task_overdue: boolean;
  daily_goal: boolean;
  weekly_goal_missed: boolean;
  news_digest: boolean;
  milestone_upcoming: boolean;
  event_upcoming: boolean;
  reminder: boolean;
  goal_overdue: boolean;
  checklist: boolean;
  deadlineDays: number; // Vorlauf für "Deadline nähert sich"
  browserPush: boolean;
}

export type QuickAction = 'task' | 'goal' | 'event' | 'news' | 'calendar';

export interface Settings {
  name: string;
  theme: ThemeMode;
  accent: AccentColor;
  reduceMotion: boolean;
  reduceTransparency: boolean;
  textSize: 'small' | 'default' | 'large';
  appName: string;
  appIcon: AppIconConfig;
  surface: 'black' | 'graphite' | 'midnight';
  radius: 'sharp' | 'default' | 'round';
  font: 'system' | 'rounded' | 'serif';
  widgets: WidgetConfig[];
  homeLayout: number; // Version der Standard-Startseite (bei neuer Anordnung einmalig übernehmen)
  quickActions: QuickAction[];
  interests: Interest[];
  notifications: NotificationPrefs;
  defaultPlanningView: 'tasks' | 'calendar' | 'checklists' | 'notes';
  defaultTaskView: 'today' | 'week' | 'all' | 'kanban' | 'calendar' | 'done' | 'overdue';
  defaultCalendarView: 'day' | 'week' | 'month';
  newsProxy: string; // eigener CORS-Proxy / Server-Endpunkt (nur bei newsProxyMode 'custom')
  newsProxyMode: 'default' | 'custom' | 'off';
  syncUrlMode: 'default' | 'custom';
  syncUrl: string; // eigener Sync-Server (nur bei syncUrlMode 'custom')
  newsAutoRefreshMinutes: number; // 0 = aus; nur während die App geöffnet ist
  onboarded: boolean;
  /** Lieblingsteams (Spielplan in News › Sport). id wird beim ersten Abruf ermittelt. */
  favoriteTeams: FavoriteTeam[];
  /** Ligen, deren Ergebnisse angezeigt werden */
  sportsLeagues: string[];
  /** Anime, deren neue Folgen angezeigt werden (AniList-IDs) */
  animeFollow: { id: number; title: string }[];
}

export interface FavoriteTeam { league: string; name: string; id?: string }

const I = (id: string, label: string, keywords: string[]): Interest => ({ id, label, keywords, enabled: true, weight: 1 });

export const DEFAULT_INTERESTS: Interest[] = [
  I('tech', 'IT & Technologie', ['technologie', 'technology', 'tech', 'chip', 'halbleiter', 'semiconductor', 'smartphone', 'internet', 'software', 'hardware', 'it-']),
  I('ai', 'Künstliche Intelligenz', ['ki ', 'künstliche intelligenz', 'ai ', 'artificial intelligence', 'openai', 'anthropic', 'claude', 'chatgpt', 'gemini', 'llm', 'machine learning', 'neural', 'gpt']),
  I('apple', 'Apple & Gadgets', ['apple', 'iphone', 'ipad', 'mac', 'macos', 'ios', 'watchos', 'airpods', 'vision pro', 'gadget', 'wearable', 'samsung', 'pixel']),
  I('science', 'Wissenschaft & Forschung', ['wissenschaft', 'forschung', 'science', 'research', 'studie', 'study', 'physik', 'nasa', 'esa', 'raumfahrt', 'space', 'klima', 'biologie']),
  I('health', 'Gesundheit & Fitness', ['gesundheit', 'health', 'fitness', 'ernährung', 'nutrition', 'training', 'medizin', 'medical', 'schlaf', 'sleep', 'workout']),
  I('sports', 'Sport & American Football', ['nfl', 'american football', 'super bowl', 'quarterback', 'touchdown', 'sport', 'bundesliga', 'playoffs']),
  I('gaming', 'Gaming', ['gaming', 'game', 'spiel', 'playstation', 'xbox', 'nintendo', 'switch', 'steam', 'esport']),
  I('anime', 'Anime & Streaming', ['anime', 'manga', 'crunchyroll', 'netflix', 'streaming', 'disney+', 'prime video', 'serie', 'staffel', 'season']),
  I('politics', 'Deutschland- & Weltpolitik', ['politik', 'politics', 'bundestag', 'bundesregierung', 'kanzler', 'wahl', 'election', 'eu ', 'nato', 'un ', 'regierung', 'government', 'minister']),
  I('economy', 'Wirtschaft & Finanzen', ['wirtschaft', 'economy', 'finanzen', 'finance', 'börse', 'stock', 'dax', 'inflation', 'zins', 'ezb', 'fed', 'markt', 'market', 'aktie']),
  I('energy', 'Energie & Industrie', ['energie', 'energy', 'industrie', 'industry', 'strom', 'solar', 'wind', 'wasserstoff', 'hydrogen', 'öl', 'gas', 'batterie', 'battery', 'automobil']),
  I('dev', 'Softwareentwicklung', ['entwickler', 'developer', 'programming', 'programmierung', 'javascript', 'typescript', 'python', 'rust', 'github', 'open source', 'framework', 'api']),
  I('cloud', 'Cloud & DevOps', ['cloud', 'aws', 'azure', 'google cloud', 'kubernetes', 'docker', 'devops', 'ci/cd', 'terraform', 'serverless']),
  I('security', 'Cybersecurity', ['security', 'sicherheit', 'cyber', 'hacker', 'malware', 'ransomware', 'sicherheitslücke', 'vulnerability', 'cve', 'phishing', 'datenleck', 'breach']),
  I('automation', 'Automatisierung', ['automatisierung', 'automation', 'robot', 'roboter', 'workflow', 'agent', 'rpa', 'no-code']),
];

/** Erhöhen, wenn die Standard-Startseite neu geordnet wird – bestehende Nutzer bekommen sie dann einmalig. */
const HOME_LAYOUT = 2;

export const ALL_WIDGETS: { id: WidgetId; label: string; description: string }[] = [
  { id: 'capture', label: 'Eingabe', description: 'Schreiben oder sprechen – wird automatisch einsortiert' },
  { id: 'agenda', label: 'Heute', description: 'Termine und Aufgaben von heute auf einen Blick' },
  { id: 'checklists', label: 'Checklisten', description: 'Deine Listen zum schnellen Abhaken' },
  { id: 'notes', label: 'Notizen', description: 'Schnelle Notizen und die neuesten Einträge' },
  { id: 'overview', label: 'Tagesübersicht', description: 'Aufgaben, Termine und Deadlines heute' },
  { id: 'tasks', label: 'Wichtigste Aufgaben', description: 'Top-Aufgaben für heute' },
  { id: 'deadlines', label: 'Deadlines', description: 'Anstehende und überfällige Fristen' },
  { id: 'events', label: 'Nächste Termine', description: 'Kommende Kalendereinträge' },
  { id: 'goals', label: 'Aktive Ziele', description: 'Fortschritt deiner Ziele' },
  { id: 'milestones', label: 'Meilensteine', description: 'Bevorstehende Meilensteine' },
  { id: 'news', label: 'Nachrichten', description: 'Top-Meldungen des Tages' },
  { id: 'notifications', label: 'Benachrichtigungen', description: 'Wichtige Hinweise' },
  { id: 'quick', label: 'Schnellzugriffe', description: 'Eigene Shortcuts' },
];

export const DEFAULT_SETTINGS: Settings = {
  name: '',
  theme: 'dark',
  accent: 'blue',
  reduceMotion: false,
  reduceTransparency: false,
  textSize: 'default',
  appName: DEFAULT_APP_NAME,
  appIcon: DEFAULT_ICON,
  surface: 'black',
  radius: 'default',
  font: 'system',
  widgets: [
    { id: 'capture', visible: true, size: 'full' },
    { id: 'agenda', visible: true, size: 'half' },
    { id: 'news', visible: true, size: 'half' },
    { id: 'checklists', visible: true, size: 'half' },
    { id: 'events', visible: true, size: 'half' },
    { id: 'deadlines', visible: true, size: 'half' },
    { id: 'goals', visible: true, size: 'half' },
    { id: 'notes', visible: true, size: 'half' },
    { id: 'milestones', visible: false, size: 'half' },
    { id: 'tasks', visible: false, size: 'half' },
    { id: 'overview', visible: false, size: 'half' },
    { id: 'notifications', visible: false, size: 'half' },
    { id: 'quick', visible: false, size: 'full' },
  ],
  homeLayout: HOME_LAYOUT,
  quickActions: ['task', 'event', 'goal', 'calendar'],
  interests: DEFAULT_INTERESTS,
  notifications: {
    deadline_soon: true, task_overdue: true, daily_goal: true, weekly_goal_missed: true, news_digest: true,
    milestone_upcoming: true, event_upcoming: true, reminder: true, goal_overdue: true, checklist: true,
    deadlineDays: 2, browserPush: false,
  },
  defaultPlanningView: 'tasks',
  defaultTaskView: 'today',
  defaultCalendarView: 'month',
  newsProxy: '',
  newsProxyMode: 'default',
  favoriteTeams: [
    { league: 'nfl', name: 'Pittsburgh Steelers' }, { league: 'ncaaf', name: 'Oregon Ducks' },
    { league: 'bl1', name: 'VfB Stuttgart' }, { league: 'bl1', name: 'Bayern Munich' },
    { league: 'nba', name: 'Philadelphia 76ers' }, { league: 'nhl', name: 'Pittsburgh Penguins' }, { league: 'mlb', name: 'Pittsburgh Pirates' },
  ],
  sportsLeagues: ['nfl', 'ncaaf', 'bl1', 'cl', 'pl', 'laliga', 'seriea', 'nba', 'nhl', 'mlb'],
  animeFollow: [],
  syncUrlMode: 'default',
  syncUrl: '',
  newsAutoRefreshMinutes: 0,
  onboarded: false,
};

const KEY = 'pcc.settings';
let state: Settings = load();
const listeners = new Set<() => void>();

function load(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
    const merged: Settings = { ...DEFAULT_SETTINGS, ...raw, notifications: { ...DEFAULT_SETTINGS.notifications, ...(raw.notifications || {}) } };
    if ((raw.homeLayout ?? 1) < HOME_LAYOUT) { merged.widgets = DEFAULT_SETTINGS.widgets; merged.homeLayout = HOME_LAYOUT; }
    // Neue Widgets ergänzen, falls nach einem Update hinzugekommen
    const known = new Set(merged.widgets.map((w) => w.id));
    // Neue Widgets nach einem Update: wie in der Standardanordnung (z. B. „Schnell eintragen“ oben) einfügen
    merged.widgets = [...merged.widgets];
    DEFAULT_SETTINGS.widgets.forEach((w, i) => { if (!known.has(w.id)) { merged.widgets.splice(Math.min(i, merged.widgets.length), 0, { ...w }); known.add(w.id); } });
    for (const w of ALL_WIDGETS) if (!known.has(w.id)) merged.widgets.push({ id: w.id, visible: false, size: 'half' });
    return normalize(merged);
  } catch {
    return DEFAULT_SETTINGS;
  }
}

/** Entfernte Funktionen (Routinen, Tagesfortschritt) aus alten oder synchronisierten Einstellungen herausfiltern. */
function normalize<T extends Partial<Settings>>(s: T): T {
  const out = { ...s };
  if (out.widgets) out.widgets = out.widgets.filter((w) => ALL_WIDGETS.some((a) => a.id === w.id));
  const quick: QuickAction[] = ['task', 'goal', 'event', 'news', 'calendar'];
  if (out.quickActions) out.quickActions = out.quickActions.filter((q) => quick.includes(q));
  if (out.defaultPlanningView && !['tasks', 'calendar', 'checklists', 'notes'].includes(out.defaultPlanningView)) out.defaultPlanningView = 'tasks';
  return out;
}

export function getSettings(): Settings {
  return state;
}
export function setSettings(patch: Partial<Settings> | ((s: Settings) => Partial<Settings>)) {
  const p = typeof patch === 'function' ? patch(state) : patch;
  state = { ...state, ...p };
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* quota */ }
  listeners.forEach((l) => l());
  changeHooks.forEach((h) => h(Object.keys(p) as (keyof Settings)[]));
}

/** Änderungen durch den Nutzer beobachten (z. B. für den Sync). */
const changeHooks = new Set<(keys: (keyof Settings)[]) => void>();
export function onSettingsChange(fn: (keys: (keyof Settings)[]) => void) { changeHooks.add(fn); return () => changeHooks.delete(fn); }

/** Vom anderen Gerät übernommene Einstellungen anwenden – ohne erneut einen Sync auszulösen. */
export function applyRemoteSettings(p: Partial<Settings>) {
  state = { ...state, ...normalize(p) };
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* quota */ }
  listeners.forEach((l) => l());
}

/** Einstellungen, die zwischen Geräten abgeglichen werden (Sync-Adresse & gerätespezifisches bleiben lokal). */
export const SYNCED_SETTINGS: (keyof Settings)[] = [
  'name', 'theme', 'accent', 'reduceMotion', 'reduceTransparency', 'textSize', 'appName', 'appIcon', 'surface', 'radius', 'font',
  'widgets', 'homeLayout', 'quickActions', 'interests', 'newsProxyMode', 'newsProxy', 'newsAutoRefreshMinutes', 'favoriteTeams', 'sportsLeagues', 'animeFollow', 'notifications', 'defaultPlanningView', 'defaultTaskView', 'defaultCalendarView',
];
export function replaceSettings(s: Partial<Settings>) {
  state = { ...DEFAULT_SETTINGS, ...s };
  localStorage.setItem(KEY, JSON.stringify(state));
  listeners.forEach((l) => l());
}
export function resetSettings() {
  localStorage.removeItem(KEY);
  state = load();
  listeners.forEach((l) => l());
}
function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) { state = load(); l(); } };
  window.addEventListener('storage', onStorage);
  return () => { listeners.delete(l); window.removeEventListener('storage', onStorage); };
}
export function useSettings(): Settings {
  return useSyncExternalStore(subscribe, getSettings);
}

/** Voreingestellter Proxy (Cloudflare Worker), antwortet nur der Orbit-App auf GitHub Pages. */
export const DEFAULT_NEWS_PROXY = 'https://orbit-news.5pstbk5h2y.workers.dev/?url={url}';

/** Der tatsächlich verwendete Proxy – leer, wenn keiner genutzt wird. */
export function activeProxy(s: Pick<Settings, 'newsProxy' | 'newsProxyMode'>): string {
  if (s.newsProxyMode === 'off') return '';
  if (s.newsProxyMode === 'custom') return s.newsProxy.trim();
  return DEFAULT_NEWS_PROXY;
}
