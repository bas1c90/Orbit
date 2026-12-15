import Dexie, { type Table } from 'dexie';
import type { ActivityLog, CalendarEvent, Goal, NewsArticle, NewsSource, Note, NotificationItem, Routine, Task, Checklist } from '@/types';

/**
 * Lokale IndexedDB-Datenbank. Alle persönlichen Daten bleiben auf dem Gerät.
 * Versionierte Schemata erlauben spätere Migrationen (z. B. für Sync-Metadaten).
 */
export class CommandCenterDB extends Dexie {
  goals!: Table<Goal, string>;
  tasks!: Table<Task, string>;
  events!: Table<CalendarEvent, string>;
  routines!: Table<Routine, string>;
  articles!: Table<NewsArticle, string>;
  sources!: Table<NewsSource, string>;
  notifications!: Table<NotificationItem, string>;
  activity!: Table<ActivityLog, number>;
  notes!: Table<Note, string>;
  checklists!: Table<Checklist, string>;
  syncmeta!: Table<SyncMeta, string>;

  constructor() {
    super('personal-command-center');
    this.version(1).stores({
      goals: 'id, status, horizon, category, dueDate, parentId, archived, updatedAt',
      tasks: 'id, status, dueDate, scheduledDate, goalId, category, completedAt, updatedAt',
      events: 'id, start, category, source, updatedAt',
      routines: 'id, archived, paused, updatedAt',
      articles: 'id, sourceId, publishedAt, fetchedAt, clusterId, read, saved, favorite',
      sources: 'id, enabled',
      notifications: 'id, kind, at, read, dismissed',
      activity: '++id, date, type, refId',
    });
    this.version(2).stores({ notes: 'id, updatedAt' });
    // Sync: Änderungszeit & „noch hochzuladen“ je Eintrag (Schlüssel „tabelle:id“), plus Konfiguration unter „#config“
    this.version(3).stores({ syncmeta: 'key, dirty' });
    this.version(4).stores({ checklists: 'id, updatedAt' });
  }
}

export interface SyncMeta { key: string; m: number; dirty: 0 | 1; deleted?: boolean; [k: string]: unknown }

export const db = new CommandCenterDB();

export const TABLES = ['goals', 'tasks', 'events', 'routines', 'articles', 'sources', 'notifications', 'activity', 'notes', 'checklists'] as const;
export type TableName = (typeof TABLES)[number];

/** Bittet den Browser, den Speicher dauerhaft zu halten (verhindert automatisches Löschen). */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage?.persist) {
      if (await navigator.storage.persisted()) return true;
      return await navigator.storage.persist();
    }
  } catch { /* ignore */ }
  return false;
}
