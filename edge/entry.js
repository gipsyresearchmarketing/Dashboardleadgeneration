/**
 * Entry Supabase Edge Function "api" — membungkus handler Vercel di folder api/
 * TANPA menulis ulang logikanya. File ini di-bundle (scripts/build-edge.sh) jadi
 * supabase/functions/api/index.js.
 *
 * URL: https://<ref>.supabase.co/functions/v1/api/<nama-endpoint>
 *   send-email, brand-settings, email-track, img, google-oauth, sync-inbox
 */
import { Buffer } from 'node:buffer';
import process from 'node:process';

globalThis.Buffer = globalThis.Buffer || Buffer;
globalThis.process = globalThis.process || process;

// Edge runtime Supabase MELARANG nulis ke process.env (NotSupported). Jadi saat build,
// semua `process.env` di bundle diganti esbuild jadi objek biasa __ENV (--define).
const ENV = globalThis.__ENV = Object.assign({}, Deno.env.toObject());
// Default khusus Supabase (bisa ditimpa lewat Edge Function Secrets).
const SB = (ENV.SUPABASE_URL || '').replace(/\/+$/, '');
if (SB) {
  // Link tracking & logo di email -> https://<ref>.supabase.co/functions/v1/api/...
  if (!ENV.PUBLIC_API_ORIGIN) ENV.PUBLIC_API_ORIGIN = SB + '/functions/v1';
  // Redirect URI Google OAuth -> .../functions/v1/api/google-oauth
  if (!ENV.APP_URL) ENV.APP_URL = SB + '/functions/v1';
}
// Setelah login Google, balik ke dashboard (GitHub Pages).
if (!ENV.DASHBOARD_URL) ENV.DASHBOARD_URL = 'https://gipsyresearchmarketing.github.io/Dashboardleadgeneration';
// Batas waktu kirim email (Edge Function gratis: maks ~150 detik per request).
if (!ENV.SEND_BUDGET_MS) ENV.SEND_BUDGET_MS = '100000';

const ROUTES = {
  'send-email': require('../api/send-email.js'),
  'brand-settings': require('../api/brand-settings.js'),
  'email-track': require('../api/email-track.js'),
  'img': require('../api/img.js'),
  'google-oauth': require('../api/google-oauth.js'),
  'sync-inbox': require('../api/sync-inbox.js'),
};

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  const url = new URL(request.url);
  // pathname: /api/<route> (atau /functions/v1/api/<route>)
  const route = url.pathname.replace(/\/+$/, '').split('/').pop();
  const handler = ROUTES[route];
  if (!handler) {
    return new Response(JSON.stringify({ error: 'Endpoint tidak dikenal: ' + route }), {
      status: 404, headers: { ...CORS, 'Content-Type': 'application/json' },
    });
  }

  // --- req ala Node/Vercel ---
  const headers = {};
  request.headers.forEach((v, k) => { headers[k.toLowerCase()] = v; });
  const query = {};
  url.searchParams.forEach((v, k) => { query[k] = v; });
  let body = undefined;
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    const txt = await request.text();
    if (txt) {
      const ct = headers['content-type'] || '';
      if (ct.includes('application/json')) { try { body = JSON.parse(txt); } catch (e) { body = txt; } }
      else body = txt;
    }
  }
  const req = { method: request.method, headers, query, body, url: url.pathname + url.search };

  // --- res ala Node/Vercel ---
  let status = 200;
  const outHeaders = new Headers(CORS);
  let resolveDone;
  const done = new Promise((r) => { resolveDone = r; });
  let finished = false;
  const finish = (payload) => {
    if (finished) return;
    finished = true;
    resolveDone(new Response(payload === undefined || payload === null ? null : payload, { status, headers: outHeaders }));
  };
  const res = {
    status(c) { status = c; return res; },
    setHeader(k, v) { outHeaders.set(k, Array.isArray(v) ? v.join(', ') : String(v)); return res; },
    getHeader(k) { return outHeaders.get(k); },
    json(o) { if (!outHeaders.has('Content-Type')) outHeaders.set('Content-Type', 'application/json; charset=utf-8'); finish(JSON.stringify(o)); return res; },
    send(b) {
      if (b instanceof Uint8Array) finish(b);
      else if (b && typeof b === 'object') return res.json(b);
      else { if (!outHeaders.has('Content-Type')) outHeaders.set('Content-Type', 'text/plain; charset=utf-8'); finish(b === undefined ? '' : String(b)); }
      return res;
    },
    end(b) { finish(b === undefined ? null : (b instanceof Uint8Array ? b : String(b))); return res; },
  };

  try {
    await handler(req, res);
  } catch (e) {
    console.error('[api/' + route + ']', e);
    if (!finished) { status = 500; res.json({ error: String((e && e.message) || e).slice(0, 300) }); }
  }
  if (!finished) { status = status || 204; finish(null); }
  return done;
});
