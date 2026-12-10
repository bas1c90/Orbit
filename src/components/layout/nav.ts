/** Hauptbereiche (Seitenleiste, Tastenkürzel 1–5) */
export const NAV = [
  { to: '/', label: 'Home', icon: 'House', end: true },
  { to: '/planung', label: 'Planung', icon: 'CalendarCheck' },
  { to: '/news', label: 'News', icon: 'Newspaper' },
  { to: '/ziele', label: 'Ziele', icon: 'Target' },
  { to: '/insights', label: 'Insights', icon: 'ChartNoAxesColumn' },
] as const;

/** Tab-Leiste auf dem Handy: vier Bereiche, in der Mitte der Eingabe-Knopf. Insights liegt unter Ziele. */
export const TABS = [NAV[0], NAV[1], NAV[2], { to: '/ziele', label: 'Ziele', icon: 'Target', also: ['/insights'] }] as const;
export const CAPTURE_PATH = '/eingabe';

export const PLANNING_SUB = [
  { to: '/planung/aufgaben', label: 'Aufgaben', icon: 'ListChecks' },
  { to: '/planung/kalender', label: 'Kalender', icon: 'Calendar' },
  { to: '/planung/routinen', label: 'Routinen', icon: 'Repeat' },
  { to: '/planung/notizen', label: 'Notizen', icon: 'StickyNote' },
] as const;
