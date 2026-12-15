import { useSyncExternalStore } from 'react';
import type { Transaction } from 'dexie';
import { db, type SyncMeta } from '@/db/db';
import { applyRemoteSettings, getSettings, onSettingsChange, SYNCED_SETTINGS, type Settings } from '@/lib/settings';
import { decryptJSON, deriveKeys, encryptJSON, sha256Hex, type SyncKeys } from './crypto';

/**
 * Geräte-Sync (Handy ↔ Laptop) über den eigenen Cloudflare-Worker.
 * - Jede lokale Änderung wird per Dexie-Hook als „dirty“ markiert und verschlüsselt hochgeladen.
 * - Beim Abholen gewinnt jeweils die neuere Änderung (m = Zeitpunkt der Änderung).
 * - Funktioniert offline weiter; der Abgleich holt alles nach, sobald wieder Netz da ist.
 */
export const DEFAULT_SYNC_URL = 'https://orbit-sync.5pstbk5h2y.workers.dev';
const SYNCED_TABLES = ['goals', 'tasks', 'events', 'routines', 'notes', 'sources', 'checklists'] as const;
type SyncedTable = (typeof SYNCED_TABLES)[number];
// Nur auf diesem Gerät relevante Felder der Nachrichtenquellen (Abrufstatus) – werden nicht abgeglichen
const LOCAL_SOURCE_FIELDS = ['lastFetchedAt', 'lastError', 'lastErrorKind', 'lastCount'];
const SETTINGS_KEY = 'settings:main';
/**
 * Version der abgeglichenen Datenarten. Erhöhen, sobald etwas Neues synchronisiert wird: Geräte holen dann einmal
 * alles neu vom Server (ältere App-Versionen haben unbekannte Einträge übersprungen) und laden Fehlendes hoch.
 */
const SYNC_SCHEMA = 2;
const CONFIG = '#config';

interface Config { key: string; m: number; dirty: 0; space: string; token: string; idSalt: string; aesKey: CryptoKey; rev: number; connectedAt: number; schema?: number }
export interface SyncStatus { enabled: boolean; state: 'off' | 'idle' | 'syncing' | 'error'; lastSync?: number; error?: string; pending: number }

let cfg: Config | null = null;
let status: SyncStatus = { enabled: false, state: 'off', pending: 0 };
const listeners = new Set<() => void>();
function setStatus(p: Partial<SyncStatus>) { status = { ...status, ...p }; listeners.forEach((l) => l()); }
export function useSyncStatus() { return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => status); }
/** Aktueller Stand ohne React (z. B. direkt nach einem Abgleich). */
useSyncStatus.peek = () => status;

export function syncUrl(): string {
  const s = getSettings();
  return (s.syncUrlMode === 'custom' && s.syncUrl.trim() ? s.syncUrl.trim() : DEFAULT_SYNC_URL).replace(/\/+$/, '');
}

// ---------- Änderungen erfassen ----------
type Tx = Transaction & { __orbitSync?: boolean; __orbitKeys?: Map<string, boolean> };
function track(tx: Tx, key: string, deleted: boolean) {
  if (!cfg || tx.__orbitSync) return;
  if (!tx.__orbitKeys) {
    tx.__orbitKeys = new Map();
    const keys = tx.__orbitKeys;
    tx.on('complete', () => { void markDirty([...keys].map(([k, d]) => ({ k, d }))); });
  }
  tx.__orbitKeys.set(key, deleted);
}
async function markDirty(list: { k: string; d: boolean }[]) {
  const m = Date.now();
  await db.syncmeta.bulkPut(list.map(({ k, d }) => ({ key: k, m, dirty: 1 as const, deleted: d })));
  schedule(2500);
}
let hooked = false;
function installHooks() {
  if (hooked) return;
  hooked = true;
  for (const t of SYNCED_TABLES) {
    const table = db.table(t);
    table.hook('creating', function (pk, _obj, tx) { track(tx as Tx, `${t}:${pk}`, false); });
    table.hook('updating', function (mods, pk, _obj, tx) {
      if (t === 'sources' && Object.keys(mods).every((k) => LOCAL_SOURCE_FIELDS.includes(k))) return;
      track(tx as Tx, `${t}:${pk}`, false);
    });
    table.hook('deleting', function (pk, _obj, tx) { track(tx as Tx, `${t}:${pk}`, true); });
  }
  // Gespeicherte/favorisierte News-Artikel: nur das Merken wird abgeglichen (keine Abrufe, kein Aufräumen)
  db.articles.hook('updating', function (mods, pk, _obj, tx) {
    if ('saved' in (mods as object) || 'favorite' in (mods as object)) track(tx as Tx, `articles:${pk}`, false);
  });
  onSettingsChange((keys) => {
    if (!cfg || !keys.some((k) => SYNCED_SETTINGS.includes(k))) return;
    void markDirty([{ k: SETTINGS_KEY, d: false }]);
  });
}

// ---------- Server ----------
async function call<T>(path: string, body: unknown): Promise<T> {
  if (!cfg) throw new Error('Sync nicht eingerichtet');
  let res: Response;
  try {
    res = await fetch(`${syncUrl()}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.token}`, 'X-Orbit-Space': cfg.space },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error(navigator.onLine ? 'Sync-Server nicht erreichbar' : 'Offline – wird nachgeholt');
  }
  if (res.status === 401) throw new Error('Anmeldung abgelehnt – stimmt das Sync-Passwort?');
  if (res.status === 500) {
    const j = await res.json().catch(() => ({}));
    throw new Error(j.error === 'no-db' ? 'Sync-Server hat keine Datenbank verbunden' : 'Fehler auf dem Sync-Server');
  }
  if (!res.ok) throw new Error(`Sync-Server antwortet mit Fehler (HTTP ${res.status})`);
  return res.json() as Promise<T>;
}

const remoteId = (key: string) => sha256Hex(`${cfg!.idSalt}:${key}`).then((h) => h.slice(0, 40));
const pickSettings = (s: Settings) => Object.fromEntries(SYNCED_SETTINGS.map((k) => [k, s[k]])) as Partial<Settings>;
function stripLocal(t: string, v: Record<string, unknown>) {
  if (t === 'articles') { const c = { ...v }; delete c.read; return c; }
  if (t !== 'sources') return v;
  const c = { ...v }; LOCAL_SOURCE_FIELDS.forEach((f) => delete c[f]); return c;
}

// ---------- Abgleich ----------
let running: Promise<number> | null = null;
let again = false;
/** Gleicht ab; liefert die Zahl der vom anderen Gerät übernommenen Einträge. */
export function syncNow(): Promise<number> {
  if (!cfg) return Promise.resolve(0);
  if (running) { again = true; return running; }
  running = (async () => {
    setStatus({ state: 'syncing', error: undefined });
    let received = 0;
    try {
      do { again = false; await push(); received += await pull(); } while (again);
      setStatus({ state: 'idle', lastSync: Date.now(), pending: await db.syncmeta.where('dirty').equals(1).count() });
      localStorage.setItem('pcc.sync.last', String(Date.now()));
    } catch (e) {
      setStatus({ state: 'error', error: (e as Error).message, pending: await db.syncmeta.where('dirty').equals(1).count().catch(() => 0) });
    } finally { running = null; }
    return received;
  })();
  return running;
}

async function push() {
  const dirty = await db.syncmeta.where('dirty').equals(1).toArray();
  for (let i = 0; i < dirty.length; i += 40) {
    const chunk = dirty.slice(i, i + 40);
    const items = await Promise.all(chunk.map(async (meta) => {
      const [t, ...rest] = meta.key.split(':');
      const id = rest.join(':');
      let value: unknown = null;
      if (meta.key === SETTINGS_KEY) value = pickSettings(getSettings());
      else if (!meta.deleted) value = await db.table(t).get(id);
      const deleted = meta.key !== SETTINGS_KEY && (meta.deleted || value == null);
      return { meta, item: { id: await remoteId(meta.key), m: meta.m, deleted, data: await encryptJSON(cfg!.aesKey, { k: meta.key, v: deleted ? null : stripLocal(t, value as Record<string, unknown>) }) } };
    }));
    await call('/push', { items: items.map((x) => x.item) });
    // Nur als erledigt markieren, wenn sich der Eintrag inzwischen nicht erneut geändert hat
    await db.transaction('rw', db.syncmeta, async () => {
      for (const { meta } of items) {
        const cur = await db.syncmeta.get(meta.key);
        if (cur && cur.m === meta.m) await db.syncmeta.put({ ...cur, dirty: 0 });
      }
    });
  }
}

interface Remote { id: string; m: number; deleted: number; data: string; rev: number }
async function pull(): Promise<number> {
  let more = true;
  let count = 0;
  while (more) {
    const res = await call<{ rev: number; items: Remote[]; more: boolean }>('/pull', { since: cfg!.rev });
    more = res.more;
    const decoded: { k: string; v: Record<string, unknown> | null; m: number; deleted: boolean }[] = [];
    for (const r of res.items) {
      try {
        const p = await decryptJSON<{ k: string; v: Record<string, unknown> | null }>(cfg!.aesKey, r.data);
        decoded.push({ k: p.k, v: p.v, m: r.m, deleted: !!r.deleted });
      } catch { throw new Error('Daten konnten nicht entschlüsselt werden – anderes Sync-Passwort?'); }
    }
    await apply(decoded);
    count += decoded.length;
    cfg!.rev = res.rev;
    await db.syncmeta.update(CONFIG, { rev: res.rev });
  }
  return count;
}

async function apply(list: { k: string; v: Record<string, unknown> | null; m: number; deleted: boolean }[]) {
  if (!list.length) return;
  const tables = [...SYNCED_TABLES.map((t) => db.table(t)), db.articles, db.syncmeta];
  let settingsPatch: Partial<Settings> | null = null;
  await db.transaction('rw', tables, async (tx) => {
    (tx as Tx).__orbitSync = true;
    for (const r of list) {
      const local = await db.syncmeta.get(r.k);
      if (local && local.m >= r.m) continue; // lokal neuer (oder gleich) – behalten
      if (!local && r.k !== SETTINGS_KEY) {
        // Noch nie abgeglichen (z. B. erstes Verbinden): mit der Änderungszeit des lokalen Eintrags vergleichen
        const [t0, ...rest0] = r.k.split(':');
        const cur = (SYNCED_TABLES as readonly string[]).includes(t0) ? await db.table(t0).get(rest0.join(':')) : undefined;
        const localM = cur ? Date.parse((cur as { updatedAt?: string }).updatedAt || '') || 0 : -1;
        if (localM >= r.m) continue; // wird anschließend als lokal neuer hochgeladen
      }
      if (r.k === SETTINGS_KEY) { if (r.v) settingsPatch = r.v as Partial<Settings>; }
      else {
        const [t, ...rest] = r.k.split(':');
        const id = rest.join(':');
        if (t === 'articles') {
          if (r.v) {
            const cur = await db.articles.get(id);
            if (cur) await db.articles.update(id, { saved: !!r.v.saved, favorite: !!r.v.favorite });
            else if (r.v.saved || r.v.favorite) await db.articles.put({ ...r.v, read: false } as never);
          }
          await db.syncmeta.put({ key: r.k, m: r.m, dirty: 0, deleted: r.deleted });
          continue;
        }
        if (!(SYNCED_TABLES as readonly string[]).includes(t)) continue; // unbekannt: Rev bleibt – nach einem Update holt SYNC_SCHEMA es nach
        if (r.deleted || !r.v) await db.table(t as SyncedTable).delete(id);
        else if (t === 'sources') {
          const cur = await db.sources.get(id);
          await db.sources.put({ ...(cur || {}), ...r.v } as never);
        } else await db.table(t as SyncedTable).put(r.v);
      }
      await db.syncmeta.put({ key: r.k, m: r.m, dirty: 0, deleted: r.deleted });
    }
  });
  if (settingsPatch) applyRemoteSettings(settingsPatch);
}

// ---------- Planung ----------
let timer: ReturnType<typeof setTimeout> | undefined;
function schedule(ms: number) {
  if (!cfg) return;
  clearTimeout(timer);
  timer = setTimeout(() => void syncNow(), ms);
  void db.syncmeta.where('dirty').equals(1).count().then((pending) => setStatus({ pending }));
}

let started = false;
/** Beim App-Start: Konfiguration laden, Änderungen beobachten, regelmäßig abgleichen. */
export async function initSync() {
  if (started) return;
  started = true;
  installHooks();
  setInterval(() => { if (cfg && document.visibilityState === 'visible') void syncNow(); }, 2 * 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') schedule(300); });
  window.addEventListener('online', () => schedule(500));
  try { cfg = ((await db.syncmeta.get(CONFIG)) as Config | undefined) || null; } catch { cfg = null; }
  const last = Number(localStorage.getItem('pcc.sync.last')) || undefined;
  if (!cfg) { setStatus({ enabled: false, state: 'off', lastSync: last }); return; }
  setStatus({ enabled: true, state: 'idle', lastSync: last });
  if ((cfg.schema ?? 1) < SYNC_SCHEMA) {
    // Neue Datenarten: einmal alles vom Server neu holen und lokal noch nicht Abgeglichenes hochladen
    await markUntracked();
    cfg.rev = 0; cfg.schema = SYNC_SCHEMA;
    await db.syncmeta.update(CONFIG, { rev: 0, schema: SYNC_SCHEMA });
  }
  void syncNow();
}

/** Alles, was noch keinen Abgleich-Eintrag hat, zum Hochladen vormerken (m = letzte Änderung). */
async function markUntracked() {
  const rows: SyncMeta[] = [];
  const known = new Set((await db.syncmeta.toCollection().primaryKeys()) as string[]);
  for (const t of SYNCED_TABLES) {
    for (const r of await db.table(t).toArray()) {
      const key = `${t}:${r.id}`;
      if (!known.has(key)) rows.push({ key, m: Date.parse((r as { updatedAt?: string }).updatedAt || '') || Date.now(), dirty: 1 });
    }
  }
  for (const a of await db.articles.filter((a) => a.saved || a.favorite).toArray()) {
    const key = `articles:${a.id}`;
    if (!known.has(key)) rows.push({ key, m: Date.parse(a.fetchedAt) || Date.now(), dirty: 1 });
  }
  if (!known.has(SETTINGS_KEY)) rows.push({ key: SETTINGS_KEY, m: Date.now(), dirty: 1 });
  if (rows.length) await db.syncmeta.bulkPut(rows);
}

/**
 * Gerät verbinden: Schlüssel aus dem Passwort ableiten, Verbindung prüfen, zuerst vorhandene Daten vom Server holen
 * (ein neues Gerät übernimmt so die Einstellungen des ersten), dann eigene, neuere Einträge hochladen.
 */
export async function connectSync(passphrase: string): Promise<{ ok: boolean; error?: string; found?: number }> {
  await initSync();
  const keys: SyncKeys = await deriveKeys(passphrase);
  const prev = cfg;
  cfg = { key: CONFIG, m: 0, dirty: 0, space: keys.space, token: keys.token, idSalt: keys.idSalt, aesKey: keys.key, rev: 0, connectedAt: Date.now(), schema: SYNC_SCHEMA };
  try {
    await call('/pull', { since: 0 }); // Verbindung & Passwort prüfen
  } catch (e) { cfg = prev; return { ok: false, error: (e as Error).message }; }
  await db.syncmeta.clear();
  await db.syncmeta.put(cfg as unknown as SyncMeta);
  setStatus({ enabled: true, state: 'syncing', error: undefined });
  let found = 0;
  try { found = await pull(); } catch (e) { setStatus({ state: 'error', error: (e as Error).message }); return { ok: false, error: (e as Error).message }; }
  // Was jetzt noch keinen Abgleich-Eintrag hat, ist lokal neuer oder nur hier vorhanden → hochladen
  await markUntracked();
  await syncNow();
  return status.state === 'error' ? { ok: false, error: status.error } : { ok: true, found };
}

/** Gerät trennen: lokale Daten bleiben erhalten, es wird nur nicht mehr abgeglichen. */
export async function disconnectSync() {
  cfg = null;
  await db.syncmeta.clear();
  localStorage.removeItem('pcc.sync.last');
  setStatus({ enabled: false, state: 'off', lastSync: undefined, error: undefined, pending: 0 });
}
