// Converts the verified channel snapshot (captured 20 Dec 2026 from the public
// channel pages) into data/raw/videos.json - the same shape that
// import-youtube.mjs produces from the official YouTube Data API.
// Use this only until the API import is set up.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = process.argv[2] || path.join(root, 'snapshot', 'channel-snapshot-2026-12-20.psv');
const playlists = JSON.parse(fs.readFileSync(path.join(root, 'snapshot', 'playlists.json'), 'utf8'));
const TYPES = { v: 'video', l: 'live', s: 'short' };
const LANG = { e: 'en', h: 'hi' };

const videos = fs.readFileSync(file, 'utf8').trim().split('\n').map(line => {
  const [id, t, date, secs, views, caps, title, desc, links] = line.split('|');
  const fix = s => s.replace(/¦/g, '|');
  return {
    id,
    type: TYPES[t],
    title: fix(title),
    description: fix(desc),
    descriptionTruncated: /…$/.test(desc),   // snapshot keeps the first ~420 characters
    publishDate: date,
    seconds: Number(secs),
    views: Number(views),
    captions: caps ? caps.split(',').map(c => ({ lang: LANG[c[0]] || c.slice(0, 2), kind: c.endsWith('a') ? 'auto' : 'manual' })) : [],
    notesLinks: links ? links.split(' ') : [],
    playlists: playlists.filter(p => p.videoIds.includes(id)).map(p => p.title),
    source: 'public channel page snapshot 2026-12-20'
  };
});
fs.writeFileSync(path.join(root, 'data', 'raw', 'videos.json'), JSON.stringify(videos, null, 1));
fs.writeFileSync(path.join(root, 'data', 'raw', 'playlists.json'), JSON.stringify(playlists, null, 1));
console.log('Wrote', videos.length, 'videos');
