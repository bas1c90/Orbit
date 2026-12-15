// Zentrale Domänen-Typen. Alle Entitäten besitzen eine stabile ID und Zeitstempel,
// damit eine spätere Cloud-Synchronisierung (z. B. per updatedAt/Last-Write-Wins) möglich ist.

export type ID = string;
export type ISODate = string; // YYYY-MM-DD
export type ISODateTime = string; // ISO 8601

export interface BaseEntity {
  id: ID;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export type Priority = 'low' | 'medium' | 'high' | 'critical';

export type GoalHorizon = 'short' | 'long';
export type GoalTimeframe = 'day' | 'week' | 'month' | 'weeks' | 'year' | 'multiyear';
export type GoalStatus = 'not_started' | 'active' | 'paused' | 'completed' | 'abandoned';
export type GoalCategory =
  | 'career' | 'personal' | 'finance' | 'health' | 'education' | 'relationships' | 'hobby' | 'other';

export interface Milestone {
  id: ID;
  title: string;
  dueDate?: ISODate;
  done: boolean;
  doneAt?: ISODateTime;
}

export interface ProgressEntry {
  at: ISODateTime;
  progress: number;
  note?: string;
}

export interface Goal extends BaseEntity {
  title: string;
  description: string;
  category: GoalCategory;
  horizon: GoalHorizon;
  timeframe: GoalTimeframe;
  priority: Priority;
  status: GoalStatus;
  startDate?: ISODate;
  dueDate?: ISODate;
  progress: number; // 0-100 (manuell oder automatisch)
  autoProgress: boolean; // aus Meilensteinen/Unterzielen/Aufgaben berechnen
  parentId?: ID; // Unterziel von
  linkedGoalIds: ID[];
  milestones: Milestone[];
  notes: string;
  history: ProgressEntry[];
  archived: boolean;
  completedAt?: ISODateTime;
  achievementNote?: string;
}

export type TaskStatus = 'todo' | 'in_progress' | 'waiting' | 'done';
export type TaskCategory = 'work' | 'personal' | 'health' | 'learning' | 'finance' | 'household' | 'other';

export type RecurrenceFreq = 'daily' | 'weekly' | 'monthly' | 'yearly';
export interface Recurrence {
  freq: RecurrenceFreq;
  interval: number; // alle n Einheiten
  byWeekday?: number[]; // 0=So … 6=Sa (für weekly)
  /** Wechselnde Wochen: Woche 1 → weekPattern[0], Woche 2 → weekPattern[1] … (zählt ab der Woche des Startdatums) */
  weekPattern?: number[][];
  /** Monatlich: am selben Tag (15.), am n-ten Wochentag (2. Dienstag) oder am letzten Wochentag */
  monthlyBy?: 'day' | 'nth' | 'last';
  /** Endet nach n Terminen */
  count?: number;
  until?: ISODate;
}

export interface Note {
  id: ID;
  createdAt: string;
  updatedAt: string;
  text: string;
  pinned: boolean;
}

/** Pack-/Mitnehm-Checkliste (z. B. Gym, Schule). Häkchen gelten nur für den Tag `checkedOn`. */
export interface Checklist {
  id: ID;
  createdAt: string;
  updatedAt: string;
  title: string;
  icon: string;
  color: string;
  items: { id: ID; text: string }[];
  checked: ID[];
  checkedOn?: ISODate;
  days: number[]; // feste Wochentage (0 = So) …
  time?: string; // … ab Uhrzeit HH:mm
  keywords: string[]; // Termine, deren Titel eines dieser Wörter enthält
  order: number;
}

export interface ChecklistItem {
  id: ID;
  title: string;
  done: boolean;
}

export interface Task extends BaseEntity {
  title: string;
  description: string;
  status: TaskStatus;
  priority: Priority;
  category: TaskCategory;
  dueDate?: ISODate;
  dueTime?: string; // HH:mm
  scheduledDate?: ISODate; // geplant für (Tagesansicht)
  goalId?: ID;
  milestoneId?: ID;
  checklist: ChecklistItem[];
  recurrence?: Recurrence;
  reminder?: { minutesBefore: number };
  completedAt?: ISODateTime;
  estimateMinutes?: number;
  order: number;
}

export type EventCategory = 'work' | 'personal' | 'health' | 'social' | 'learning' | 'travel' | 'other';

export interface CalendarEvent extends BaseEntity {
  title: string;
  notes: string;
  location: string;
  category: EventCategory;
  allDay: boolean;
  start: ISODateTime; // lokale Zeit als ISO (ohne TZ-Verschiebung gespeichert: YYYY-MM-DDTHH:mm)
  end: ISODateTime;
  recurrence?: Recurrence;
  reminder?: { minutesBefore: number };
  // Vorbereitung externer Kalender (Google/Apple via CalDAV/ICS)
  source: 'local' | 'google' | 'apple' | 'ics';
  externalId?: string;
  exceptions?: ISODate[]; // ausgelassene Vorkommen wiederkehrender Termine
}

export type RoutineFrequency = 'daily' | 'weekly';
export type RoutineCategory = 'sport' | 'learning' | 'health' | 'mindfulness' | 'productivity' | 'habit' | 'other';

export interface Routine extends BaseEntity {
  title: string;
  description: string;
  category: RoutineCategory;
  frequency: RoutineFrequency;
  weekdays: number[]; // für daily: an welchen Tagen (0-6); weekly: leer
  timesPerWeek: number; // für weekly
  reminderTime?: string; // HH:mm
  color: string;
  icon: string;
  paused: boolean;
  archived: boolean;
  completions: ISODate[]; // Tage, an denen erledigt
  goalId?: ID;
}

export interface NewsArticle {
  id: ID; // Hash aus URL
  url: string;
  title: string;
  summary: string;
  sourceName: string;
  sourceId: ID;
  publishedAt?: ISODateTime; // Veröffentlichungsdatum laut Quelle
  eventDate?: ISODate; // Ereignisdatum (falls von Quelle angegeben)
  fetchedAt: ISODateTime;
  topics: string[]; // zugeordnete Interessen-IDs
  relevance: number; // 0-100
  read: boolean;
  saved: boolean;
  favorite: boolean;
  clusterId?: string; // gleiches Ereignis / Duplikate
  imageUrl?: string;
  origin: 'feed' | 'api' | 'manual';
  /** Im Lesemodus geladener Fließtext (lokal zwischengespeichert) */
  content?: { type: 'p' | 'h' | 'li' | 'quote'; text: string }[];
}

export interface NewsSource extends BaseEntity {
  name: string;
  url: string; // RSS/Atom-Feed oder JSON-API
  type: 'rss' | 'json';
  topicIds: string[]; // Zuordnung zu Interessen
  enabled: boolean;
  lastFetchedAt?: ISODateTime;
  lastError?: string;
  lastErrorKind?: FeedErrorKind;
  lastCount?: number;
}

export interface NotificationItem {
  id: ID; // deterministisch (z. B. "task-due:<id>:<date>")
  kind: NotificationKind;
  title: string;
  body: string;
  at: ISODateTime;
  link?: string;
  read: boolean;
  dismissed: boolean;
}

export type NotificationKind =
  | 'deadline_soon' | 'task_overdue' | 'daily_goal' | 'weekly_goal_missed' | 'news_digest'
  | 'milestone_upcoming' | 'event_upcoming' | 'reminder' | 'goal_overdue' | 'checklist';

export interface ActivityLog {
  id?: number;
  at: ISODateTime;
  date: ISODate;
  type: 'task_done' | 'goal_done' | 'milestone_done' | 'routine_done' | 'goal_progress';
  refId: ID;
  category?: string;
  minutes?: number;
}

export type FeedErrorKind = 'sandbox' | 'cors' | 'proxy' | 'http' | 'parse' | 'timeout';
