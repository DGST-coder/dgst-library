// One-time helper: run on your own computer while signed in as the DGST channel owner.
// It prints a refresh token to store as the YT_REFRESH_TOKEN secret.
// Needs YT_CLIENT_ID and YT_CLIENT_SECRET of a Google Cloud "Desktop app" OAuth client.
import http from 'node:http';
import { need } from './lib/env.mjs';
const id = need('YT_CLIENT_ID'), secret = need('YT_CLIENT_SECRET');
const port = 53682, redirect = `http://127.0.0.1:${port}/`;
const scope = 'https://www.googleapis.com/auth/youtube.force-ssl';
const url = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${encodeURIComponent(id)}&redirect_uri=${encodeURIComponent(redirect)}&response_type=code&scope=${encodeURIComponent(scope)}&access_type=offline&prompt=consent`;
console.log('\nOpen this address in your browser and sign in with the DGST YouTube account:\n\n' + url + '\n');
http.createServer(async (req, res) => {
  const code = new URL(req.url, redirect).searchParams.get('code');
  if (!code) { res.end('No code'); return; }
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ code, client_id: id, client_secret: secret, redirect_uri: redirect, grant_type: 'authorization_code' }) });
  const j = await r.json();
  res.end('Done. You can close this tab and return to the terminal.');
  console.log(j.refresh_token ? '\nYT_REFRESH_TOKEN=' + j.refresh_token + '\n\nKeep this secret. Add it to .env and to the GitHub repository secrets.' : JSON.stringify(j));
  process.exit(0);
}).listen(port);
