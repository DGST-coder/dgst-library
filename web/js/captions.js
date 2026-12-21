/*
 * Caption parser: SRT, WebVTT and SBV (the format YouTube returns for
 * auto-generated tracks). Produces searchable segments with exact start times.
 * Shared by the admin page (browser) and the pipeline (Node).
 */
(function (g) {
  'use strict';
  function toSec(ts) {
    // 00:01:02,345 | 00:01:02.345 | 0:01:02.345 | 01:02.345
    const m = String(ts).trim().replace(',', '.').match(/^(?:(\d+):)?(\d{1,2}):(\d{1,2}(?:\.\d+)?)$/);
    if (!m) return NaN;
    return (Number(m[1] || 0) * 3600) + Number(m[2]) * 60 + Number(m[3]);
  }
  function clean(t) {
    return t.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      .replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\[(music|संगीत|applause|तालियां)\]/gi, '').replace(/\s+/g, ' ').trim();
  }
  /** Returns [{start, end, text}] cues. */
  function parse(raw) {
    const text = String(raw || '').replace(/\r/g, '').replace(/^\uFEFF/, '');
    const blocks = text.split(/\n\s*\n/);
    const cues = [];
    let prevLines = [];
    for (const b of blocks) {
      const lines = b.split('\n').filter(l => l.trim() !== '');
      if (!lines.length) continue;
      let i = lines.findIndex(l => /-->|^\d+:\d{2}:\d{2}[.,]\d+,\d+:\d{2}:\d{2}[.,]\d+$/.test(l.trim()));
      if (i < 0) continue;
      const tl = lines[i].trim();
      let s, e;
      if (tl.includes('-->')) { [s, e] = tl.split('-->').map(x => x.trim().split(/\s+/)[0]); }
      else { [s, e] = tl.split(','); }  // SBV: 0:00:01.000,0:00:04.000
      const start = toSec(s), end = toSec(e);
      // YouTube auto-captions roll: each cue repeats the previous cue's line, then adds a new one.
      const own = lines.slice(i + 1).map(clean).filter(Boolean);
      const fresh = own.filter(l => !prevLines.includes(l));
      prevLines = own;
      const body = fresh.join(' ');
      if (!isNaN(start) && body) cues.push({ start, end: isNaN(end) ? start : end, text: body });
    }
    // auto-captions repeat rolling lines - drop exact consecutive duplicates
    return cues.filter((c, k) => k === 0 || c.text !== cues[k - 1].text);
  }
  /** Groups cues into ~windowSec segments for search. Each keeps its exact start time. */
  function segments(cues, windowSec) {
    const w = windowSec || 30, out = [];
    let cur = null;
    for (const c of cues) {
      if (!cur || c.start - cur.t >= w) { cur = { t: Math.floor(c.start), text: c.text }; out.push(cur); }
      else cur.text += ' ' + c.text;
    }
    return out;
  }
  const api = { parse, segments, toSec };
  g.DGST = g.DGST || {};
  g.DGST.captions = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
