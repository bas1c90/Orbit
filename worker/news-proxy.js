/**
 * News-Proxy für Orbit (Cloudflare Worker, kostenloser Tarif reicht).
 *
 * Lädt öffentliche RSS/Atom/JSON-Feeds und gibt sie mit CORS-Header an die App zurück.
 * Sicherheit:
 *  - Antwortet nur der eigenen App (ALLOWED_ORIGIN), andere Websites können den Proxy nicht nutzen.
 *  - Nur GET, nur http/https, keine internen Adressen, maximal 3 MB, 10 Minuten Cache.
 *
 * Einrichtung: siehe DEPLOY.md, Abschnitt „News-Proxy“.
 * In der App eintragen: https://<dein-worker>.workers.dev/?url={url}
 */
const ALLOWED_ORIGIN = 'https://bas1c90.github.io'; // Adresse der App (ohne Pfad, ohne / am Ende)
const MAX_BYTES = 3 * 1024 * 1024;

function cors(origin) {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Vary': 'Origin',
  };
}

function blockedHost(host) {
  return /^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.|\[?::1\]?$|172\.(1[6-9]|2\d|3[01])\.)/i.test(host) || host.endsWith('.local') || host.endsWith('.internal');
}

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get('Origin') || '';
    // Ohne Parameter: kurzer Funktionstest im Browser (gibt nichts weiter preis)
    if (!new URL(request.url).searchParams.has('url')) return new Response('Orbit-Proxy läuft. Erlaubte App: ' + ALLOWED_ORIGIN, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    if (origin !== ALLOWED_ORIGIN) return new Response('Forbidden', { status: 403 });
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors(origin) });
    if (request.method !== 'GET') return new Response('Method not allowed', { status: 405, headers: cors(origin) });

    const target = new URL(request.url).searchParams.get('url');
    let url;
    try { url = new URL(target); } catch { return new Response('Bad url', { status: 400, headers: cors(origin) }); }
    if (!/^https?:$/.test(url.protocol) || blockedHost(url.hostname)) return new Response('Bad url', { status: 400, headers: cors(origin) });

    const cache = caches.default;
    const key = new Request(url.toString());
    let res = await cache.match(key);
    if (!res) {
      let upstream;
      try {
        upstream = await fetch(url.toString(), {
          headers: {
            // Viele Seiten blockieren unbekannte Programme – daher eine übliche Browser-Kennung
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
            'Accept': 'application/rss+xml, application/atom+xml, application/xml, text/xml, text/html;q=0.9, application/json;q=0.9, */*;q=0.5',
            'Accept-Language': 'de-DE,de;q=0.9,en;q=0.8',
          },
          redirect: 'follow',
          cf: { cacheTtl: 600 },
        });
      } catch (e) {
        return new Response('Upstream unreachable', { status: 502, headers: cors(origin) });
      }
      const len = Number(upstream.headers.get('content-length') || 0);
      if (len > MAX_BYTES) return new Response('Too large', { status: 413, headers: cors(origin) });
      const body = await upstream.arrayBuffer();
      if (body.byteLength > MAX_BYTES) return new Response('Too large', { status: 413, headers: cors(origin) });
      res = new Response(body, {
        status: upstream.status,
        headers: { 'Content-Type': upstream.headers.get('content-type') || 'text/xml; charset=utf-8', 'Cache-Control': 'public, max-age=600' },
      });
      if (upstream.ok) ctx.waitUntil(cache.put(key, res.clone()));
    }
    const out = new Response(res.body, res);
    for (const [k, v] of Object.entries(cors(origin))) out.headers.set(k, v);
    return out;
  },
};
