export const NAV = [
  { to: '/', label: 'Home', icon: 'House', end: true },
  { to: '/ziele', label: 'Ziele', icon: 'Target' },
  { to: '/planung', label: 'Planung', icon: 'CalendarCheck' },
  { to: '/news', label: 'News', icon: 'Newspaper' },
  { to: '/insights', label: 'Insights', icon: 'ChartNoAxesColumn' },
] as const;

export const PLANNING_SUB = [
  { to: '/planung/aufgaben', label: 'Aufgaben', icon: 'ListChecks' },
  { to: '/planung/kalender', label: 'Kalender', icon: 'Calendar' },
  { to: '/planung/routinen', label: 'Routinen', icon: 'Repeat' },
  { to: '/planung/notizen', label: 'Notizen', icon: 'StickyNote' },
] as const;
