import { proxied } from '@/lib/news/service';

/** JSON-Schnittstelle abrufen: direkt (mit „Accept: application/json“), bei CORS-Sperre über den eigenen Proxy. */
export class HttpError extends Error { constructor(msg: string, public status: number) { super(msg); } }

async function once(url: string, timeoutMs: number) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { Accept: 'application/json' } });
    const text = await r.text();
    if (!r.ok) {
      let detail = '';
      try { const j = JSON.parse(text); detail = j?.error?.message || j?.message || j?.code || ''; } catch { /* kein JSON */ }
      throw new HttpError(`HTTP ${r.status}${detail ? `: ${String(detail).slice(0, 80)}` : ''}`, r.status);
    }
    try { return JSON.parse(text); } catch { throw new HttpError('Antwort ist kein JSON', 0); }
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw new Error('Zeitüberschreitung');
    throw e;
  } finally { clearTimeout(t); }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function fetchJson(url: string, timeoutMs = 20000): Promise<any> {
  try { return await once(url, timeoutMs); } catch (e) {
    if (e instanceof HttpError) throw e;
    const p = proxied(url);
    if (!p) throw new Error('Nicht erreichbar (vom Browser blockiert, kein Proxy eingestellt)');
    return once(p, timeoutMs);
  }
}

/** Mehrere Varianten nacheinander versuchen (z. B. wenn ein Parameter abgelehnt wird). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function fetchJsonFirst(urls: string[], ok: (j: any) => boolean = () => true): Promise<any> {
  let last: unknown;
  for (const u of urls) {
    try { const j = await fetchJson(u); if (ok(j)) return j; last = new Error('Leere Antwort'); } catch (e) { last = e; if (!(e instanceof HttpError)) break; }
  }
  throw last;
}
