// Builds the files the website reads:
//   web/data/library.json          - every video + classification + status
//   web/data/transcripts/<id>.json - authorised transcript segments (if imported)
//   web/data/enrichment.json       - AI drafts / approved notes, quizzes, references
// Inputs: data/raw/videos.json (from import-youtube.mjs or seed-from-snapshot.mjs),
//         data/transcripts/*.json (from import-captions.mjs),
//         data/enrichment/*.json  (from enrich.mjs + admin review),
//         data/admin/*.json       (approved categories, speaker corrections, legal updates)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { classifyVideo, extractReferences } from './lib/classify.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rd = p => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const exists = p => fs.existsSync(path.join(root, p));
const raw = rd('data/raw/videos.json');
const playlists = exists('data/raw/playlists.json') ? rd('data/raw/playlists.json') : [];
const overrides = exists('data/admin/overrides.json') ? rd('data/admin/overrides.json') : {};
const outDir = path.join(root, 'web', 'data');
fs.mkdirSync(path.join(outDir, 'transcripts'), { recursive: true });

const enrichment = {};
const enrDir = path.join(root, 'data', 'enrichment');
if (fs.existsSync(enrDir)) for (const f of fs.readdirSync(enrDir).filter(f => f.endsWith('.json'))) {
  const e = JSON.parse(fs.readFileSync(path.join(enrDir, f), 'utf8'));
  if (e.status !== 'rejected') enrichment[e.videoId] = e;
}

// Chapters written by DGST in the YouTube description ("CA X – 00:00 to 17:18", "12:30 Topic").
// Taken exactly as written; nothing is guessed. Needs at least two timestamps.
function descChapters(desc) {
  const toSec = t => t.split(':').map(Number).reduce((a, b) => a * 60 + b, 0);
  const lines = String(desc || '').split(/\n/).map(x => x.trim()).filter(Boolean);
  const out = []; let recent = [];
  for (const line of lines) {
    const m = line.match(/(?:^|[^\d:])((?:\d{1,2}:)?\d{1,2}:\d{2})(?![\d:])/);
    if (!m || /^\s*(am|pm)\b/i.test(line.slice(m.index + m[0].length))) { recent.push(line); continue; }
    let title = line.replace(/(?:\d{1,2}:)?\d{1,2}:\d{2}/g, ' ').replace(/\b(to|from|timing|time)\b\s*:?/gi, ' ').replace(/[–—\-|:()]+\s*$/g, '').replace(/^\s*[–—\-|:()]+/, '').replace(/\s{2,}/g, ' ').trim().replace(/[–—\-:]$/, '').trim();
    if (title.length < 3) { const r = recent.slice(-3); title = (r.find(x => /^topic\s*:/i.test(x)) || r[r.length - 1] || '').replace(/^(topic|session)\s*:\s*/i, ''); }
    if (title) out.push({ t: toSec(m[1]), title: title.slice(0, 140) });
    recent = [];
  }
  out.sort((a, b) => a.t - b.t);
  return out.length >= 2 ? out : [];
}

const videos = raw.map(v => {
  const trFile = path.join(root, 'data', 'transcripts', v.id + '.json');
  let tr = null;
  if (fs.existsSync(trFile)) {
    tr = JSON.parse(fs.readFileSync(trFile, 'utf8'));
    fs.writeFileSync(path.join(outDir, 'transcripts', v.id + '.json'), JSON.stringify(tr.segments));
  }
  const transcriptText = tr ? tr.segments.map(s => s.text).join(' ') : '';
  const cls = classifyVideo({ title: v.title, description: v.description, playlists: v.playlists, transcriptText });
  const o = overrides[v.id] || {};
  return {
    id: v.id, type: v.type, title: v.title, description: v.description,
    descriptionTruncated: !!v.descriptionTruncated,
    publishDate: v.publishDate, seconds: v.seconds, views: v.views,
    playlists: v.playlists || [], notesLinks: v.notesLinks || [],
    categories: cls.categories.filter(c => !(o.removeCategories || []).includes(c.id))
      .concat((o.addCategories || []).filter(id => !cls.categories.some(c => c.id === id)).map(id => ({ id, coverage: 'main', rule: 'admin' }))),
    suggested: cls.suggested,
    speakers: o.speakers ? o.speakers.map(id => ({ id, source: 'admin' })) : cls.speakers,
    legalUpdate: o.legalUpdate || null,   // { text, verifiedBy, verifiedOn } written by DGST
    references: extractReferences(v.title + '\n' + v.description).concat(
      tr ? extractReferences(transcriptText).map(r => ({ ...r, from: 'transcript' })) : []),
    status: {
      metadata: v.source || 'YouTube Data API',
      captionsOnYouTube: v.captions || [],
      transcript: tr ? { source: tr.source, lang: tr.lang, importedAt: tr.importedAt } : null,
      enrichment: enrichment[v.id] ? enrichment[v.id].status : 'not generated'
    },
    segmentCount: tr ? tr.segments.length : 0,
    descChapters: descChapters(v.description)
  };
});

const lib = {
  generatedAt: new Date().toISOString(),
  channel: { id: 'UCQRdOyx4msMcj3StJ9KylnQ', handle: '@DelhiGSTProfessionals', name: 'Delhi GST Professionals', url: 'https://www.youtube.com/@DelhiGSTProfessionals' },
  playlists, videos
};
fs.writeFileSync(path.join(outDir, 'library.json'), JSON.stringify(lib));
// Sitemap for search engines: the home page plus one permanent link (?v=) per video.
{
  const site = 'https://dgst-coder.github.io/dgst-library/';
  const urls = [`<url><loc>${site}</loc><changefreq>daily</changefreq><priority>1.0</priority></url>`].concat(
    videos.map(v => `<url><loc>${site}?v=${encodeURIComponent(v.id)}</loc>${v.publishDate ? `<lastmod>${String(v.publishDate).slice(0, 10)}</lastmod>` : ''}</url>`));
  fs.writeFileSync(path.join(root, 'web', 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + urls.join('\n') + '\n</urlset>\n');
}
fs.writeFileSync(path.join(outDir, 'enrichment.json'), JSON.stringify(enrichment));
const withTr = videos.filter(v => v.segmentCount).length;
console.log(`library.json: ${videos.length} videos, ${withTr} with transcripts, ${Object.keys(enrichment).length} enrichment records`);
