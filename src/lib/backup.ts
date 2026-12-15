import { db, TABLES } from '@/db/db';
import { disconnectSync } from '@/lib/sync/engine';
import { getSettings, replaceSettings, resetSettings } from './settings';

export const BACKUP_FORMAT = 'personal-command-center-backup';
export const BACKUP_VERSION = 1;

export async function exportData(): Promise<Blob> {
  const data: Record<string, unknown[]> = {};
  for (const t of TABLES) data[t] = await db.table(t).toArray();
  const payload = { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: new Date().toISOString(), settings: getSettings(), data };
  return new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function importData(file: File, mode: 'replace' | 'merge'): Promise<{ counts: Record<string, number> }> {
  const text = await file.text();
  let payload: any;
  try { payload = JSON.parse(text); } catch { throw new Error('Die Datei ist kein gültiges JSON.'); }
  if (payload?.format !== BACKUP_FORMAT || typeof payload.data !== 'object') throw new Error('Unbekanntes Format. Bitte eine Sicherung dieser App verwenden.');
  if (payload.version > BACKUP_VERSION) throw new Error('Die Sicherung stammt aus einer neueren App-Version.');
  const counts: Record<string, number> = {};
  await db.transaction('rw', TABLES.map((t) => db.table(t)), async () => {
    for (const t of TABLES) {
      const rows = Array.isArray(payload.data[t]) ? payload.data[t] : [];
      if (mode === 'replace') await db.table(t).clear();
      await db.table(t).bulkPut(rows);
      counts[t] = rows.length;
    }
  });
  if (payload.settings && mode === 'replace') replaceSettings(payload.settings);
  return { counts };
}

export async function resetAll() {
  // Zuerst Sync trennen – sonst würde das Löschen auf alle Geräte übertragen. Die Daten in der Cloud bleiben erhalten.
  await disconnectSync();
  await db.transaction('rw', TABLES.map((t) => db.table(t)), async () => {
    for (const t of TABLES) await db.table(t).clear();
  });
  resetSettings();
}

export async function storageEstimate(): Promise<{ usage?: number; quota?: number; persisted?: boolean }> {
  try {
    const est = await navigator.storage?.estimate?.();
    const persisted = await navigator.storage?.persisted?.();
    return { usage: est?.usage, quota: est?.quota, persisted };
  } catch { return {}; }
}

/** Automatische lokale Sicherung (Snapshot in IndexedDB-freiem Speicher: Cache Storage). */
export async function localSnapshot(): Promise<string | null> {
  if (!('caches' in window)) return null;
  const blob = await exportData();
  const cache = await caches.open('pcc-backups');
  const key = `./__backup/${new Date().toISOString().slice(0, 10)}.json`;
  await cache.put(key, new Response(blob));
  const keys = await cache.keys();
  const sorted = keys.map((k) => k.url).sort();
  for (const u of sorted.slice(0, Math.max(0, sorted.length - 7))) await cache.delete(u);
  localStorage.setItem('pcc.lastSnapshot', new Date().toISOString());
  return key;
}
export async function listSnapshots(): Promise<string[]> {
  if (!('caches' in window)) return [];
  const cache = await caches.open('pcc-backups');
  return (await cache.keys()).map((k) => k.url).sort().reverse();
}
export async function getSnapshot(url: string): Promise<Blob | null> {
  const cache = await caches.open('pcc-backups');
  const r = await cache.match(url);
  return r ? r.blob() : null;
}
