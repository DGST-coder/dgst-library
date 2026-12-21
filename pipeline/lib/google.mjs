// Minimal YouTube Data API v3 client (official REST endpoints, no extra packages).
import { env, need } from './env.mjs';
const API = 'https://www.googleapis.com/youtube/v3/';

export async function ytGet(resource, params, { oauth = false } = {}) {
  const url = new URL(API + resource);
  for (const [k, v] of Object.entries(params)) if (v != null) url.searchParams.set(k, v);
  const headers = {};
  if (oauth) headers.Authorization = 'Bearer ' + await accessToken();
  else url.searchParams.set('key', need('YT_API_KEY'));
  const r = await fetch(url, { headers });
  if (!r.ok) throw new Error(`YouTube API ${resource} ${r.status}: ${await r.text()}`);
  return r.json();
}

// OAuth for the channel owner (needed only for captions.download and description updates).
let cached = null;
// Secrets pasted from OAuth Playground may be URL-encoded (1%2F%2F...) or carry quotes/spaces.
const clean = v => { let s = String(v).trim().replace(/^["']|["']$/g, '').trim(); if (/%[0-9A-Fa-f]{2}/.test(s)) { try { s = decodeURIComponent(s); } catch {} } return s; };
export async function accessToken() {
  if (cached && cached.exp > Date.now() + 60000) return cached.token;
  const body = new URLSearchParams({
    client_id: clean(need('YT_CLIENT_ID')), client_secret: clean(need('YT_CLIENT_SECRET')),
    refresh_token: clean(need('YT_REFRESH_TOKEN')), grant_type: 'refresh_token'
  });
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body });
  if (!r.ok) throw new Error('OAuth token refresh failed: ' + await r.text());
  const j = await r.json();
  cached = { token: j.access_token, exp: Date.now() + j.expires_in * 1000 };
  return cached.token;
}

export async function ytAuthed(method, resource, params, body) {
  const url = new URL(API + resource);
  for (const [k, v] of Object.entries(params || {})) url.searchParams.set(k, v);
  const r = await fetch(url, { method, headers: { Authorization: 'Bearer ' + await accessToken(), 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  if (!r.ok) throw new Error(`YouTube API ${method} ${resource} ${r.status}: ${await r.text()}`);
  const ct = r.headers.get('content-type') || '';
  return ct.includes('json') ? r.json() : r.text();
}

/** ISO 8601 duration (PT1H2M3S) -> seconds */
export function isoSeconds(d) {
  const m = String(d || '').match(/P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return 0;
  return (+(m[1] || 0)) * 86400 + (+(m[2] || 0)) * 3600 + (+(m[3] || 0)) * 60 + (+(m[4] || 0));
}
export const channelId = () => env('CHANNEL_ID', 'UCQRdOyx4msMcj3StJ9KylnQ');

// captions.download returns the file itself. Send no JSON content-type: the API reads it as a
// request for JSON output and answers "Unsupported Output Format".
export async function ytDownloadCaption(id, tfmt) {
  const url = new URL(API + 'captions/' + id);
  if (tfmt) url.searchParams.set('tfmt', tfmt);
  const r = await fetch(url, { headers: { Authorization: 'Bearer ' + await accessToken(), Accept: '*/*' } });
  if (!r.ok) throw new Error(`YouTube API GET captions/${id} ${r.status}: ${await r.text()}`);
  return r.text();
}
