/**
 * Sync-Server für Orbit (Cloudflare Worker + D1-Datenbank, kostenloser Tarif reicht).
 *
 * Gleicht Aufgaben, Termine, Ziele, Notizen … zwischen deinen Geräten ab.
 * Datenschutz: Die App verschlüsselt jeden Eintrag mit deinem Sync-Passwort, BEVOR er hierher geschickt wird.
 * Dieser Server speichert nur unlesbare Datenblöcke und kennt das Passwort nicht.
 *
 * Einrichtung (siehe DEPLOY.md, Abschnitt „Sync“):
 *  - D1-Datenbank „orbit-sync“ an den Worker binden, Variablenname: DB
 *  - Tabellen werden beim ersten Aufruf automatisch angelegt
 *
 * Schnittstelle (nur POST, JSON, Header „Authorization: Bearer <token>“ und „X-Orbit-Space: <space>“):
 *  /pull  { since }      → { rev, items: [{ id, m, deleted, data, rev }], more }
 *  /push  { items: [{ id, m, deleted, data }] } → { rev, accepted }
 */
const ALLOWED_ORIGINS = ['https://bas1c90.github.io']; // Adresse der App (ohne Pfad)
const MAX_PUSH = 40; // D1 erlaubt im kostenlosen Tarif 50 Abfragen pro Aufruf
const MAX_PULL = 500;
const MAX_DATA = 512 * 1024; // pro Eintrag

const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS spaces (space TEXT PRIMARY KEY, token_hash TEXT NOT NULL, rev INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS records (space TEXT NOT NULL, id TEXT NOT NULL, m INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0, data TEXT, rev INTEGER NOT NULL, PRIMARY KEY (space, id))',
  'CREATE INDEX IF NOT EXISTS records_rev ON records (space, rev)',
];
let schemaReady = false;

function cors(origin) {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Orbit-Space',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
}
const json = (body, status, origin) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...cors(origin) } });

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const url = new URL(request.url);
    const allowed = [...ALLOWED_ORIGINS, ...(env.EXTRA_ORIGINS ? String(env.EXTRA_ORIGINS).split(',') : [])];

    if (request.method === 'GET' && url.pathname === '/') {
      return new Response(`Orbit-Sync läuft${env.DB ? '' : ' – ACHTUNG: keine Datenbank verbunden (Binding „DB“ fehlt)'}. Erlaubte App: ${ALLOWED_ORIGINS.join(', ')}`, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }
    if (!allowed.includes(origin)) return new Response('Forbidden', { status: 403 });
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors(origin) });
    if (request.method !== 'POST') return json({ error: 'method' }, 405, origin);
    if (!env.DB) return json({ error: 'no-db' }, 500, origin);

    if (!schemaReady) { await env.DB.batch(SCHEMA.map((s) => env.DB.prepare(s))); schemaReady = true; }

    // --- Anmeldung: Space + Token werden in der App aus dem Sync-Passwort abgeleitet ---
    const space = request.headers.get('X-Orbit-Space') || '';
    const token = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    if (!/^[a-f0-9]{32,64}$/.test(space) || token.length < 32) return json({ error: 'auth' }, 401, origin);
    const tokenHash = await sha256(token);
    const row = await env.DB.prepare('SELECT token_hash, rev FROM spaces WHERE space = ?').bind(space).first();
    if (!row) {
      await env.DB.prepare('INSERT OR IGNORE INTO spaces (space, token_hash, rev, created_at) VALUES (?, ?, 0, ?)').bind(space, tokenHash, Date.now()).run();
    } else if (row.token_hash !== tokenHash) {
      return json({ error: 'auth' }, 401, origin);
    }

    let body;
    try { body = await request.json(); } catch { return json({ error: 'json' }, 400, origin); }

    if (url.pathname === '/pull') {
      const since = Math.max(0, Number(body.since) || 0);
      const { results } = await env.DB.prepare('SELECT id, m, deleted, data, rev FROM records WHERE space = ? AND rev > ? ORDER BY rev LIMIT ?')
        .bind(space, since, MAX_PULL + 1).all();
      const more = results.length > MAX_PULL;
      const items = results.slice(0, MAX_PULL);
      const rev = items.length ? items[items.length - 1].rev : since;
      return json({ rev, items, more }, 200, origin);
    }

    if (url.pathname === '/push') {
      const items = Array.isArray(body.items) ? body.items.slice(0, MAX_PUSH) : [];
      const valid = items.filter((i) => typeof i.id === 'string' && i.id.length <= 200 && Number.isFinite(i.m) && typeof i.data === 'string' && i.data.length <= MAX_DATA);
      if (!valid.length) return json({ rev: row?.rev || 0, accepted: 0 }, 200, origin);
      // Revisionsnummern blockweise reservieren
      const res = await env.DB.prepare('UPDATE spaces SET rev = rev + ? WHERE space = ? RETURNING rev').bind(valid.length, space).first();
      const top = res.rev;
      const base = top - valid.length;
      // Neuere Änderung gewinnt (m = Änderungszeit auf dem Gerät)
      const stmt = env.DB.prepare(`INSERT INTO records (space, id, m, deleted, data, rev) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT (space, id) DO UPDATE SET m = excluded.m, deleted = excluded.deleted, data = excluded.data, rev = excluded.rev
        WHERE excluded.m >= records.m`);
      await env.DB.batch(valid.map((i, n) => stmt.bind(space, i.id, Math.round(i.m), i.deleted ? 1 : 0, i.data, base + n + 1)));
      return json({ rev: top, accepted: valid.length }, 200, origin);
    }

    return json({ error: 'not-found' }, 404, origin);
  },
};
