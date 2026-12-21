// Imports AUTHORISED transcripts and turns them into searchable, time-stamped segments.
//
// Two ways, both authorised:
//  A) YouTube API with the channel owner's login (OAuth):  node import-captions.mjs --limit 30
//     captions.list = 50 units, captions.download = 200 units per video
//     -> about 35-40 videos per day on the default 10,000-unit quota.
//  B) Caption files downloaded by DGST from YouTube Studio, named <videoId>.srt / .vtt / .sbv:
//     node import-captions.mjs --from-folder ./captions-download
//
// A video is never processed twice unless --force is given.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { ytAuthed } from './lib/google.mjs';
import { root, readJSON, writeJSON, flag, opt } from './lib/env.mjs';
const require = createRequire(import.meta.url);
const CAP = require('../web/js/captions.js');

const videos = readJSON('data/raw/videos.json', []);
const trDir = path.join(root, 'data', 'transcripts');
fs.mkdirSync(trDir, { recursive: true });
const has = id => fs.existsSync(path.join(trDir, id + '.json'));
const statusFile = 'data/reports/caption-status.json';
const status = readJSON(statusFile, {});

function save(v, raw, meta) {
  const cues = CAP.parse(raw);
  if (!cues.length) return false;
  const segments = CAP.segments(cues, 30);
  writeJSON('data/transcripts/' + v.id + '.json', { videoId: v.id, ...meta, importedAt: new Date().toISOString(), cueCount: cues.length, segments });
  status[v.id] = { state: 'imported', ...meta, segments: segments.length };
  return true;
}

if (opt('from-folder')) {
  const dir = path.resolve(opt('from-folder'));
  let n = 0;
  for (const f of fs.readdirSync(dir)) {
    const m = f.match(/^([\w-]{11})\.(srt|vtt|sbv)$/i);
    if (!m) continue;
    const v = videos.find(x => x.id === m[1]);
    if (!v) { console.warn('Skipping', f, '- not a known video id'); continue; }
    if (has(v.id) && !flag('force')) continue;
    if (save(v, fs.readFileSync(path.join(dir, f), 'utf8'), { source: 'Caption file downloaded from YouTube Studio by DGST', file: f })) n++;
  }
  writeJSON(statusFile, status);
  console.log(`Imported ${n} caption files from ${dir}`);
  process.exit(0);
}

// Preference: DGST's own uploaded captions first, then YouTube auto-captions.
const rank = t => (t.snippet.trackKind === 'standard' ? 0 : 10) + (/^en/.test(t.snippet.language) ? 0 : 1);
const limit = Number(opt('limit', 30));
let done = 0, tried = 0, failsInRow = 0;
// Some tracks refuse a converted format ("Unsupported Output Format"): try vtt, srt, then the track's own format.
async function download(id) {
  let last;
  for (const tfmt of ['vtt', 'srt', null]) {
    try { return await ytAuthed('GET', 'captions/' + id, tfmt ? { tfmt } : {}); }
    catch (e) { last = e; if (!/Unsupported Output Format/i.test(e.message)) throw e; }
  }
  throw last;
}
// Longest videos first (seminars, moot days, live sessions), Shorts last: they gain most from timestamps.
const queue = [...videos].sort((a, b) => (b.seconds || 0) - (a.seconds || 0));
for (const v of queue) {
  if (done >= limit || tried >= limit * 2) break; // failures count too, so a bad run can't spend the day's quota
  if (has(v.id) && !flag('force')) continue;
  if (status[v.id] && status[v.id].state === 'no-captions' && !flag('force')) continue;
  tried++;
  try {
    const list = await ytAuthed('GET', 'captions', { part: 'snippet', videoId: v.id });
    const tracks = (list.items || []).filter(t => t.snippet.status !== 'failed').sort((a, b) => rank(a) - rank(b));
    if (!tracks.length) { status[v.id] = { state: 'no-captions', checkedAt: new Date().toISOString() }; continue; }
    const t = tracks[0];
    const raw = await download(t.id);
    const ok = save(v, raw, { source: 'YouTube Data API captions.download (channel owner)', lang: t.snippet.language, trackKind: t.snippet.trackKind === 'asr' ? 'auto' : 'manual' });
    if (!ok) status[v.id] = { state: 'empty-track', checkedAt: new Date().toISOString() };
    done++; failsInRow = 0;
    console.log('Transcript:', v.id, t.snippet.language, t.snippet.trackKind);
  } catch (e) {
    status[v.id] = { state: 'error', error: String(e.message).slice(0, 300), checkedAt: new Date().toISOString() };
    console.error('Failed', v.id, e.message);
    if (/quotaExceeded/.test(e.message) || ++failsInRow >= 3) break;
  }
}
writeJSON(statusFile, status);
console.log(`Done: ${done} transcripts this run.`);
