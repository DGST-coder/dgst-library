// Rule-based classification, speaker detection and legal-reference extraction.
// Deterministic: every label points back to the exact rule and the text it matched.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const T = require('../../web/js/taxonomy.js');

/** Extract statutory and case references exactly as written in the text. */
export function extractReferences(text) {
  const src = String(text || '');
  const refs = [];
  const seen = new Set();
  const add = (type, value) => {
    const v = value.replace(/\s+/g, ' ').replace(/[.,;:]+$/, '').trim();
    const k = type + '|' + v.toLowerCase();
    if (v.length < 4 || seen.has(k)) return;
    seen.add(k);
    refs.push({ type, text: v, status: 'unverified' });
  };
  // Sections / Rules, including lists like "Sections 73, 74 & 75" and "Section 16(2)(c)"
  const secRx = /\b(Sections?|Rules?|u\/s)\s*(\d+[A-Z]{0,2}(?:\s?\(\s?\w{1,4}\s?\))*(?:\s*(?:,|and|&|\/|read with)\s*\d+[A-Z]{0,2}(?:\s?\(\s?\w{1,4}\s?\))*)*)(\s+of\s+the\s+[A-Z][A-Za-z\- ]{1,40}?Act(?:,\s*\d{4})?)?/g;
  for (const m of src.matchAll(secRx)) add(/rule/i.test(m[1]) ? 'rule' : 'section', (m[1].replace('u/s', 'Section') + ' ' + m[2] + (m[3] || '')));
  for (const m of src.matchAll(/\bCircular\s+No\.?\s*[\w\/.-]+(?:\s+dated\s+[\w .,]+?\d{4})?/gi)) add('circular', m[0]);
  for (const m of src.matchAll(/\bNotification\s+No\.?\s*[\w\/.()-]+(?:\s+dated\s+[\w .,]+?\d{4})?/gi)) add('notification', m[0]);
  // Case names written as "A v. B" / "A vs B" / "A versus B".
  // Accepted only when one side looks like a party (Union of India, Commissioner, Ltd., Ors. ...)
  // so that comparisons such as "Job Work vs Supply" are not mistaken for cases.
  for (const c of findCases(src)) add('case', c);
  for (const m of src.matchAll(/\[\d{4}:[A-Z]{2,6}:\d+\]|\(\d{4}\)\s*\d+\s*SCC\s*\d+/g)) add('citation', m[0]);
  return refs;
}

const ABBR = /^(Ltd|Pvt|Co|Inc|Ors|Anr|M\/s|Mr|Dr|Adv|Smt|Sh|Shri|No|St)\.$|^([A-Z]\.)+$/;
const CONNECT = new Set(['of', '&', 'and', 'the', 'for']);
const STOPW = new Set(['In', 'Case', 'Case:', 'Jist', 'Explained', 'Judgment', 'Ruling', 'Not', 'Immunity', 'By', 'See', 'Watch']);
const PARTY = /^(Union of India|UOI|State of|The State|Commissioner|Chief Commissioner|Deputy Commissioner|The Deputy|Assistant Commissioner|Principal Commissioner|Joint Commissioner|Additional Commissioner|Central Board|Superintendent|CBIC|M\/s)|\b(Ltd|Pvt|Limited|Ors|LLP)\b/;
function findCases(src) {
  const out = [];
  const rx = /\s(v\.|vs\.?|versus)\s/g;
  let m;
  while ((m = rx.exec(src))) {
    const left = src.slice(Math.max(0, m.index - 160), m.index).split(/\s+/);
    const L = [];
    for (let i = left.length - 1; i >= 0 && L.length < 8; i--) {
      const w = left[i];
      if (!w) continue;
      if (/[,:;|—–]$/.test(w) || STOPW.has(w)) break;
      if (!/^[A-Z(&]/.test(w) && !CONNECT.has(w)) break;
      const prev = left[i - 1] || '';
      L.unshift(w);
      if (/\.$/.test(prev) && !ABBR.test(prev)) break; // previous word ends a sentence
    }
    while (L.length && CONNECT.has(L[0])) L.shift();
    const right = src.slice(m.index + m[0].length, m.index + m[0].length + 160).split(/\s+/);
    const R = [];
    for (const w0 of right) {
      if (R.length >= 9) break;
      const w = w0;
      if (!/^[A-Z(&]/.test(w) && !CONNECT.has(w)) break;
      if (/[,:;|—–]$/.test(w) || (/\.$/.test(w) && !ABBR.test(w))) { R.push(w.replace(/[,:;|—–.]+$/, '')); break; }
      R.push(w);
    }
    while (R.length && (CONNECT.has(R[R.length - 1]) || /^\([^)]*$/.test(R[R.length - 1]))) R.pop();
    while (L.length > 2 && (/^(Interplay|The)$/.test(L[0]) || CONNECT.has(L[0]))) L.shift();
    if (!L.length || !R.length) continue;
    const a = L.join(' '), b = R.join(' ');
    if (PARTY.test(a) || PARTY.test(b)) out.push(a + ' v. ' + b);
  }
  return out;
}

/**
 * Classify one video. `parts` holds the text fields we are allowed to use.
 * Coverage: "main" when the topic is in the title (or dominates the transcript),
 * "reference" when it only appears in the description / a few transcript lines.
 */
export function classifyVideo({ title, description, playlists = [], transcriptText = '' }) {
  // Hashtags (#gstlitigation, #dgst …) are channel boilerplate, not the topic.
  // They are ignored, except in a title made only of hashtags.
  const noTags = x => String(x || '').replace(/#[\p{L}\p{N}_]+/gu, ' ');
  const titleWords = noTags(title).split(/\s+/).filter(w => w.length > 2 && !/^dgst$/i.test(w));
  // A very short description (under 30 words, e.g. "DGST Series … - GST Registration by …")
  // usually just names the topic that a generic title leaves out, so it counts like the title.
  const shortDesc = noTags(description).split(/\s+/).filter(Boolean).length < 30 ? noTags(description) : '';
  const tTitle = T.tag((titleWords.length >= 2 ? noTags(title) : String(title || '').replace(/#/g, ' ')) + ' ' + shortDesc);
  const tDesc = T.tag(noTags(description));
  const tTr = T.tag(transcriptText);
  const tAll = tTitle + ' ' + tDesc + ' ' + T.tag(playlists.join(' ')) + ' ' + tTr;

  // A subject is listed only when the video is really about it:
  //  - "main": the subject is named in the title;
  //  - "reference": not in the title, but the description names it at least twice,
  //    or the transcript at least three times. A single passing mention, or a match only
  //    in a playlist name, is not enough (the video is still found by search).
  const catsTitle = new Map(T.categoriesFor(tTitle).map(h => [h.id, h.rule]));
  const catsAll = T.categoriesFor(tAll).filter(h => catsTitle.has(h.id) ||
    T.categoryCount(h.id, tDesc) >= ((T.categoryById(h.id) || {}).minDesc || 2) || T.categoryCount(h.id, tTr) >= 3);

  // Speakers: names in the title take priority; otherwise names in the description.
  let spk = T.speakersFor(tTitle).map(h => ({ ...h, source: 'title' }));
  if (!spk.length) spk = T.speakersFor(tDesc).map(h => ({ ...h, source: 'description' }));

  const categories = catsAll.map(h => ({
    id: h.id,
    coverage: catsTitle.has(h.id) ? 'main' : 'reference',
    rule: catsTitle.get(h.id) || h.rule
  }));
  if (spk.some(s => s.id === 'sushil-verma')) categories.push({ id: 'svsir', coverage: 'main', rule: 'speaker: Adv. Sushil Verma' });

  return {
    categories,
    suggested: T.suggestedFor(tAll).map(h => h.id),
    speakers: spk.map(s => ({ id: s.id, source: s.source })),
    concepts: T.conceptsIn(T.normalise(title + ' ' + description))
  };
}

export { T as taxonomy };
