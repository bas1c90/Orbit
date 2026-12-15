import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Kleiner Abruf-Cache für öffentliche Daten (Sport, Anime, Gratis-Spiele).
 * Ergebnisse liegen im LocalStorage, damit die App sofort etwas zeigt und Server/Proxy geschont werden.
 * Es wird nichts erfunden: Ohne erfolgreichen Abruf bleibt die Anzeige leer bzw. zeigt den Fehler.
 */
const PREFIX = 'pcc.remote.';
type Entry<T> = { at: number; data: T };

export function readCache<T>(key: string): Entry<T> | null {
  try { return JSON.parse(localStorage.getItem(PREFIX + key) || 'null'); } catch { return null; }
}
function writeCache<T>(key: string, data: T) {
  try { localStorage.setItem(PREFIX + key, JSON.stringify({ at: Date.now(), data })); } catch { /* Speicher voll – egal */ }
}

/** Gemeinsames Signal „News aktualisieren“ → alle Bereiche laden neu. */
const listeners = new Set<() => void>();
export function refreshRemote() { listeners.forEach((l) => l()); }

export function useRemote<T>(key: string, fetcher: () => Promise<T>, ttlMin = 15, enabled = true) {
  const cached = readCache<T>(key);
  const [data, setData] = useState<T | undefined>(cached?.data);
  const [at, setAt] = useState<number | undefined>(cached?.at);
  const [error, setError] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const fRef = useRef(fetcher); fRef.current = fetcher;
  const load = useCallback(async (force = false) => {
    const c = readCache<T>(key);
    if (!force && c && Date.now() - c.at < ttlMin * 60000) { setData(c.data); setAt(c.at); return; }
    setLoading(true);
    try {
      const d = await fRef.current();
      writeCache(key, d); setData(d); setAt(Date.now()); setError('');
    } catch (e) {
      setError((e as Error).message || 'Abruf fehlgeschlagen');
      if (c) { setData(c.data); setAt(c.at); }
    } finally { setLoading(false); }
  }, [key, ttlMin]);
  useEffect(() => { if (enabled) void load(); }, [load, enabled]);
  useEffect(() => { if (!enabled) return; const l = () => void load(true); listeners.add(l); return () => { listeners.delete(l); }; }, [load, enabled]);
  return { data, at, error, loading, reload: () => load(true) };
}
