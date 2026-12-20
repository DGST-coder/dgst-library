// Imports every video, live stream, Short and playlist of the DGST channel through the
// official YouTube Data API v3 (API key only - no login needed for public data).
// Detects new uploads by comparing with the previous import. Quota used: ~10-20 units per run
// (default daily quota is 10,000 units).
import { ytGet, isoSeconds, channelId } from './lib/google.mjs';
import { readJSON, writeJSON, flag } from './lib/env.mjs';

const prev = readJSON('data/raw/videos.json', []);
const prevById = new Map(prev.map(v => [v.id, v]));

async function all(resource, params) {
  const items = [];
  let pageToken;
  do {
    const j = await ytGet(resource, { ...params, maxResults: 50, pageToken });
    items.push(...j.items);
    pageToken = j.nextPageToken;
  } while (pageToken);
  return items;
}

// Shorts are not flagged by the API. youtube.com/shorts/<id> answers 200 for a Short and
// redirects for a normal video; if that check fails we fall back to "3 minutes or less".
async function isShort(id, seconds) {
  if (seconds > 180) return false;
  try {
    const r = await fetch('https://www.youtube.com/shorts/' + id, { method: 'HEAD', redirect: 'manual' });
    if (r.status === 200) return true;
    if (r.status >= 300 && r.status < 400) return false;
  } catch (e) { /* network blocked */ }
  return seconds <= 180;
}

const ch = (await ytGet('channels', { part: 'snippet,contentDetails,statistics', id: channelId() })).items[0];
if (!ch) throw new Error('Channel not found: ' + channelId());
const uploads = ch.contentDetails.relatedPlaylists.uploads;
const ids = (await all('playlistItems', { part: 'contentDetails', playlistId: uploads })).map(i => i.contentDetails.videoId);

const details = [];
for (let i = 0; i < ids.length; i += 50) {
  const j = await ytGet('videos', { part: 'snippet,contentDetails,statistics,liveStreamingDetails,status', id: ids.slice(i, i + 50).join(',') });
  details.push(...j.items);
}

const playlists = [];
for (const p of await all('playlists', { part: 'snippet,contentDetails', channelId: channelId() })) {
  const vids = (await all('playlistItems', { part: 'contentDetails', playlistId: p.id })).map(i => i.contentDetails.videoId);
  playlists.push({ id: p.id, title: p.snippet.title, videoIds: vids });
}

const now = new Date().toISOString();
const videos = [];
for (const d of details) {
  if (d.status && d.status.privacyStatus !== 'public') continue; // only public videos
  const seconds = isoSeconds(d.contentDetails.duration);
  const old = prevById.get(d.id);
  const live = !!d.liveStreamingDetails && d.snippet.liveBroadcastContent === 'none';
  if (d.snippet.liveBroadcastContent === 'upcoming' || d.snippet.liveBroadcastContent === 'live') continue; // not yet recorded
  const type = live ? 'live' : (old && old.type === 'short') || await isShort(d.id, seconds) ? 'short' : 'video';
  const desc = d.snippet.description || '';
  videos.push({
    id: d.id, type,
    title: d.snippet.title,
    description: desc,
    descriptionTruncated: false,
    publishDate: (d.snippet.publishedAt || '').slice(0, 10),
    seconds,
    views: Number(d.statistics.viewCount || 0),
    captions: old && old.captions && old.captions.length ? old.captions : (d.contentDetails.caption === 'true' ? [{ lang: d.snippet.defaultAudioLanguage || '', kind: 'manual' }] : []),
    notesLinks: [...desc.matchAll(/https:\/\/(?:docs|drive)\.google\.com\/[^\s]+/g)].map(m => m[0]),
    playlists: playlists.filter(p => p.videoIds.includes(d.id)).map(p => p.title),
    firstSeen: old && old.firstSeen ? old.firstSeen : now,
    source: 'YouTube Data API v3'
  });
}
videos.sort((a, b) => b.publishDate.localeCompare(a.publishDate));
const brandNew = videos.filter(v => !prevById.has(v.id));
writeJSON('data/raw/videos.json', videos);
writeJSON('data/raw/playlists.json', playlists);
writeJSON('data/raw/channel.json', { id: ch.id, title: ch.snippet.title, handle: ch.snippet.customUrl, subscribers: ch.statistics.subscriberCount, videoCount: ch.statistics.videoCount, importedAt: now });
const report = readJSON('data/reports/import-log.json', []);
report.push({ at: now, total: videos.length, new: brandNew.map(v => v.id) });
writeJSON('data/reports/import-log.json', report.slice(-200));
console.log(`Imported ${videos.length} public videos (${brandNew.length} new), ${playlists.length} playlists.`);
if (brandNew.length) console.log('New:', brandNew.map(v => v.id + ' ' + v.title).join('\n     '));
