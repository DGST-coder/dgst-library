// Adds the DGST Library block to YouTube video descriptions - ONLY with explicit approval.
//   node update-descriptions.mjs --list approved.json            dry run: shows every change
//   node update-descriptions.mjs --list approved.json --apply    makes the changes
// approved.json = [{ "videoId": "...", "append": "text" }]  (copy it from Admin → "Copy description blocks")
// Safety: the original description is never removed. A full backup of title, description,
// tags and category of every video is written to data/backups/ BEFORE any change.
// A video that already contains the marker line is skipped. Quota: 1 + 50 units per video.
import { ytAuthed } from './lib/google.mjs';
import { readJSON, writeJSON, flag, opt } from './lib/env.mjs';
import fs from 'node:fs';
const MARK = 'DGST Smart Library';
const listFile = opt('list');
if (!listFile) { console.error('Give --list approved.json'); process.exit(1); }
const list = JSON.parse(fs.readFileSync(listFile, 'utf8'));
const apply = flag('apply');
const backup = [];
let changed = 0;
for (let i = 0; i < list.length; i += 50) {
  const chunk = list.slice(i, i + 50);
  const j = await ytAuthed('GET', 'videos', { part: 'snippet', id: chunk.map(x => x.videoId).join(',') });
  for (const item of j.items) {
    const want = chunk.find(x => x.videoId === item.id);
    const sn = item.snippet;
    backup.push({ id: item.id, title: sn.title, description: sn.description, tags: sn.tags || [], categoryId: sn.categoryId, defaultLanguage: sn.defaultLanguage });
    if ((sn.description || '').includes(MARK)) { console.log('Skip (already has block):', item.id); continue; }
    const description = (sn.description ? sn.description.replace(/\s+$/, '') + '\n\n' : '') + want.append;
    if (description.length > 5000) { console.log('Skip (would exceed 5000 characters):', item.id); continue; }
    console.log((apply ? 'Updating ' : 'Would update ') + item.id + ' — ' + sn.title);
    if (apply) {
      if (!changed) writeJSON('data/backups/descriptions-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json', backup);
      await ytAuthed('PUT', 'videos', { part: 'snippet' }, { id: item.id, snippet: { title: sn.title, description, tags: sn.tags, categoryId: sn.categoryId, defaultLanguage: sn.defaultLanguage } });
      changed++;
    }
  }
}
writeJSON('data/backups/descriptions-latest-read.json', backup);
console.log(apply ? `Updated ${changed} videos. Backup saved in data/backups/.` : 'Dry run only. Add --apply to make these changes.');
