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
const CUE_BEFORE = /(\bby|presented by|argued by|speakers?|counsel( for [a-z ]+)?|faculty|presenter|session of|address(ed)? by|insights? (of|from))\s*[:\-–]?\s*((adv|advocate|ca|dr|shri|mr|ms|mrs|cma|cs)\.?\s*)*$/i;
const CUE_AFTER = /^[^.\n]{0,40}?\s[–-]\s*\d{1,2}:\d{2}|^\W*(sir\W+|ji\W+)?(presents|presented|explains|explained|delivers|discusses|discussed|shares|shared|analy[sz]es|focuses|takes|walks|beautifully|argued|speaks|addresses)/i;
function speaksIn(id, description) {
  const sp = T.speakerById(id); if (!sp || id === 'sushil-verma') return true;
  const text = String(description || '');
  for (const r of sp.rx) {
    const re = new RegExp(r.replace(/^§\w+$/, '(?!)'), 'gi'); let m;
    while ((m = re.exec(text))) {
      if (CUE_BEFORE.test(text.slice(Math.max(0, m.index - 60), m.index))) return true;
      if (CUE_AFTER.test(text.slice(m.index + m[0].length, m.index + m[0].length + 80))) return true;
    }
  }
  return false;
}

export function classifyVideo({ title, description, playlists = [], transcriptText = '' }) {
  // Hashtags (#gstlitigation, #dgst …) in descriptions are channel boilerplate, not the topic,
  // so they are ignored there. In a title the words are kept ("GST#Place of Supply").
  const noTags = x => String(x || '').replace(/#[\p{L}\p{N}_]+/gu, ' ');
  // A very short description (under 30 words, e.g. "DGST Series … - GST Registration by …")
  // usually just names the topic that a generic title leaves out, so it counts like the title.
  const shortDesc = noTags(description).split(/\s+/).filter(Boolean).length < 30 ? noTags(description) : '';
  const tTitle = T.tag(String(title || '').replace(/#/g, ' ') + ' ' + shortDesc);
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
  // From the description, a person counts as a speaker only when the text says they speak:
  // "by Adv. X", "Speaker: X", "X explains …", "argued by X", or a timestamp next to the name.
  // A name in a list of guests, judges, organisers or thanks is not enough.
  if (!spk.length) spk = T.speakersFor(tDesc).filter(h => speaksIn(h.id, description)).map(h => ({ ...h, source: 'description' }));

  const categories = catsAll.map(h => ({
    id: h.id,
    coverage: catsTitle.has(h.id) ? 'main' : 'reference',
    rule: catsTitle.get(h.id) || h.rule
  }));
  // Standing rule (DGST, 21 Dec 2026): counsel, judges and other participants in a Moot Tribunal
  // are not "speakers". A Moot Tribunal video is listed only under the Moot Tribunal subject, with no
  // speaker. Mixed live sessions (a moot plus lectures) keep their lecture speakers.
  // Invitations and event promos are kept apart from event recordings and lectures.
  if (categories.some(c => c.id === 'invitations')) for (let i = categories.length - 1; i >= 0; i--)
    if (categories[i].id !== 'invitations') categories.splice(i, 1);
  // Appeal hearings from the "GST Moot Tribunal" playlist, or titled "GST Appeal: …", are moot hearings.
  if ((playlists.some(p => /moot/i.test(p)) || /^\s*gst appeal\s*:/i.test(title)) && !categories.some(c => c.id === 'moot'))
    categories.push({ id: 'moot', coverage: 'main', rule: 'moot playlist / appeal hearing' });
  categories.forEach(c => { if (c.id === 'moot' && /^\s*gst appeal\s*:/i.test(title)) c.coverage = 'main'; });
  const mootOnly = categories.some(c => c.id === 'moot' && c.coverage === 'main') && !/\blive\b|\bsession\b/i.test(title);
  if (mootOnly) spk = [];
  // Chief guests, messages of appreciation and recognitions are not lectures: no speaker credit.
  if (/chief guest|appreciation by|message by|recogni[sz]ed by|felicitat/i.test(title + ' ' + description))
    spk = spk.filter(s => s.id === 'sushil-verma' && !/appreciation by|message by|recogni[sz]ed by/i.test(title));
  if (spk.some(s => s.id === 'sushil-verma')) categories.push({ id: 'svsir', coverage: 'main', rule: 'speaker: Adv. Sushil Verma' });

  return {
    categories,
    suggested: T.suggestedFor(tAll).map(h => h.id),
    speakers: spk.map(s => ({ id: s.id, source: s.source })),
    concepts: T.conceptsIn(T.normalise(title + ' ' + description))
  };
}

export { T as taxonomy };
