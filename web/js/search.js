/*
 * DGST search engine (runs in the browser - no server, no cost).
 * - Indexes title, description, categories, speakers, playlists and every
 *   authorised transcript segment (with its exact start time).
 * - Understands abbreviations, Hindi / Hinglish synonyms (taxonomy concepts),
 *   section numbers like 16(2)(c), spelling mistakes (edit distance) and
 *   natural-language questions.
 * It only ever returns text that exists in the library. It never writes answers.
 */
(function (g) {
  'use strict';
  const T = g.DGST.taxonomy;
  const FIELD_W = { title: 4, cats: 2.5, spk: 2.5, pl: 0.3, desc: 1, seg: 1 };
  const K1 = 1.2, Bv = 0.6;

  function lev(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i]; let best = i;
      for (let j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (cur[j] < best) best = cur[j];
      }
      if (best > max) return max + 1;
      prev = cur;
    }
    return prev[b.length];
  }

  const conceptWords = {};
  for (const c of T.CONCEPTS) conceptWords[c.id] = new Set(c.forms.join(' ').split(/\s+/).map(w => T.normalise(w)));

  function terms(text) { return T.tokenize(T.tag(text)); }

  class Engine {
    constructor(lib) {
      this.lib = lib;
      this.byId = new Map(lib.videos.map(v => [v.id, v]));
      this.docs = [];        // {vid, field, t?, text, len}
      this.inv = new Map();  // token -> [[docIdx, tf]]
      this.vocab = new Map();
      for (const v of lib.videos) this.addVideo(v);
      this.finish();
    }
    addDoc(vid, field, text, t) {
      const toks = terms(text);
      if (!toks.length) return;
      const idx = this.docs.length;
      this.docs.push({ vid, field, t, text, len: toks.length });
      const tf = new Map();
      for (const k of toks) tf.set(k, (tf.get(k) || 0) + 1);
      for (const [k, n] of tf) {
        if (!this.inv.has(k)) this.inv.set(k, []);
        this.inv.get(k).push([idx, n]);
        if (!k.startsWith('§')) this.vocab.set(k, (this.vocab.get(k) || 0) + n);
      }
    }
    addVideo(v) {
      this.addDoc(v.id, 'title', v.title);
      this.addDoc(v.id, 'desc', v.description);
      this.addDoc(v.id, 'cats', v.categories.map(c => (T.categoryById(c.id) || {}).label || '').join('. '));
      this.addDoc(v.id, 'spk', v.speakers.map(s => (T.speakerById(s.id) || {}).name || '').join('. '));
      this.addDoc(v.id, 'pl', (v.playlists || []).join('. '));
    }
    addSegments(vid, segs) { for (const s of segs) this.addDoc(vid, 'seg', s.text, s.t); }
    finish() {
      const lens = {}, cnt = {};
      for (const d of this.docs) { lens[d.field] = (lens[d.field] || 0) + d.len; cnt[d.field] = (cnt[d.field] || 0) + 1; }
      this.avg = {}; for (const f in lens) this.avg[f] = lens[f] / cnt[f];
      this.N = this.docs.length;
    }
    /** Turns a query into search terms; returns {terms, concepts, fixes, intent} */
    parse(q) {
      const norm = T.normalise(q);
      const concepts = T.conceptsIn(norm);
      const drop = new Set();
      for (const c of concepts) for (const w of conceptWords[c]) drop.add(w);
      let toks = T.tokenize(norm).filter(t => !T.STOPWORDS.has(t) && !drop.has(t));
      const intent = {
        latest: /\b(recent|latest|new|newest|नवीनतम|naya|nayi)\b/.test(norm),
        oldest: /\b(oldest|earliest|purane)\b/.test(norm)
      };
      toks = toks.filter(t => !/^(recent|latest|new|newest|oldest|earliest|naya|nayi|purane)$/.test(t));
      // "Section 74" -> the number carries the meaning; the word "section" is in half the library
      if (toks.some(t => /^\d/.test(t))) toks = toks.filter(t => !/^(section|sections|rule|rules)$/.test(t));
      const fixes = [];
      const out = [];
      for (const t of toks) {
        if (this.inv.has(t) || /^\d/.test(t)) { out.push(t); continue; }
        // spelling: closest vocabulary word
        let best = null, bestD = 9, bestF = 0;
        const max = t.length >= 7 ? 2 : t.length >= 4 ? 1 : 0;
        if (max) for (const [w, f] of this.vocab) {
          const d = lev(t, w, max);
          if (d <= max && (d < bestD || (d === bestD && f > bestF))) { best = w; bestD = d; bestF = f; }
        }
        if (!best && t.length >= 4) { // prefix: "reconcil" -> "reconciliation"
          for (const [w, f] of this.vocab) if (w.startsWith(t) && f > bestF) { best = w; bestF = f; }
        }
        if (best) { out.push(best); fixes.push([t, best]); } else out.push(t);
      }
      return { terms: [...new Set(out)], concepts, fixes, intent };
    }
    search(q, opts) {
      opts = opts || {};
      const p = this.parse(q);
      const qterms = [...p.concepts.map(c => '§' + c), ...p.terms];
      if (!qterms.length) return { results: [], parsed: p };
      const perVideo = new Map();
      for (const term of qterms) {
        const post = this.inv.get(term);
        if (!post) continue;
        const df = new Set(post.map(([i]) => this.docs[i].vid)).size;
        const idf = Math.log(1 + (this.lib.videos.length - df + 0.5) / (df + 0.5));
        for (const [i, tf] of post) {
          const d = this.docs[i];
          const s = idf * (tf * (K1 + 1)) / (tf + K1 * (1 - Bv + Bv * d.len / (this.avg[d.field] || 1))) * FIELD_W[d.field];
          let r = perVideo.get(d.vid);
          if (!r) { r = { vid: d.vid, meta: 0, segs: new Map(), matched: new Set(), fields: new Set() }; perVideo.set(d.vid, r); }
          if (d.field !== 'pl') r.matched.add(term); // a playlist name alone does not prove the topic
          r.fields.add(d.field);
          if (d.field === 'seg') {
            const cur = r.segs.get(i) || { t: d.t, text: d.text, score: 0, terms: new Set() };
            cur.score += s; cur.terms.add(term); r.segs.set(i, cur);
          } else r.meta += s;
        }
      }
      const svOnly = p.concepts.includes('sv');
      const results = [];
      for (const r of perVideo.values()) {
        const v = this.byId.get(r.vid);
        const segs = [...r.segs.values()].sort((a, b) => b.score - a.score);
        const segScore = segs.length ? segs[0].score + 0.15 * segs.slice(1, 6).reduce((a, s) => a + s.score, 0) : 0;
        const cover = r.matched.size / qterms.length;
        let score = (r.meta + segScore) * cover * cover;
        if (svOnly && !v.speakers.some(s => s.id === 'sushil-verma')) score *= 0.35;
        if (score <= 0) continue;
        results.push({ v, score, segs: segs.slice(0, 4).sort((a, b) => a.t - b.t), allSegHits: segs.length, matched: r.matched, fields: r.fields });
      }
      results.sort((a, b) => b.score - a.score);
      // drop weak partial matches so a long question does not list half the channel
      const top = results.length ? results[0].score : 0;
      for (let i = results.length - 1; i >= 0; i--) {
        const r = results[i];
        if (r.score < top * 0.12 || (qterms.length > 1 && r.matched.size / qterms.length < 0.5)) results.splice(i, 1);
      }
      if (p.intent.latest) results.sort((a, b) => b.v.publishDate.localeCompare(a.v.publishDate));
      if (p.intent.oldest) results.sort((a, b) => a.v.publishDate.localeCompare(b.v.publishDate));
      for (const r of results) r.coverage = this.coverage(r, p);
      return { results, parsed: p, qterms };
    }
    /** "Full lecture on the topic" vs "brief reference" - from where the match was found. */
    coverage(r, p) {
      const v = r.v;
      const inTitle = r.fields.has('title') || r.fields.has('cats') && v.categories.some(c => c.coverage === 'main' && p.concepts.some(k => c.rule.includes('§' + k)));
      if (r.allSegHits) {
        const share = v.segmentCount ? r.allSegHits / v.segmentCount : 0;
        const n = r.allSegHits + (r.allSegHits === 1 ? ' matching part' : ' matching parts');
        if (r.allSegHits >= 8 || share >= 0.25) return { kind: 'main', label: 'Discussed at length (' + n + ')' };
        if (inTitle) return { kind: 'main', label: 'Main topic of the lecture (' + n + ')' };
        return { kind: 'ref', label: 'Brief reference in the lecture' };
      }
      if (r.fields.has('title')) return { kind: 'main', label: v.seconds >= 1200 ? 'Full lecture on this topic' : v.type === 'short' ? 'Short clip on this topic' : 'Short explainer on this topic' };
      if (r.fields.has('desc')) return { kind: 'ref', label: 'Mentioned in the video description' };
      return { kind: 'ref', label: 'Matched by topic or speaker' };
    }
    /** Search inside one lecture's transcript (and description when no transcript). */
    within(vid, q) {
      const p = this.parse(q);
      const want = new Set([...p.concepts.map(c => '§' + c), ...p.terms]);
      const hits = [];
      this.docs.forEach((d, i) => {
        if (d.vid !== vid || d.field !== 'seg') return;
        const toks = new Set(terms(d.text));
        let n = 0; for (const w of want) if (toks.has(w)) n++;
        if (n) hits.push({ t: d.t, text: d.text, n });
      });
      return hits.sort((a, b) => b.n - a.n || a.t - b.t);
    }
    related(v, n) {
      const mine = new Set(v.categories.filter(c => c.id !== 'svsir' && c.id !== 'judgments').map(c => c.id));
      const out = [];
      for (const o of this.lib.videos) {
        if (o.id === v.id) continue;
        let s = 0;
        for (const c of o.categories) if (mine.has(c.id)) s += c.coverage === 'main' ? 2 : 0.5;
        for (const sp of o.speakers) if (v.speakers.some(x => x.id === sp.id)) s += 0.3;
        if (s > 0) out.push([s, o]);
      }
      return out.sort((a, b) => b[0] - a[0] || b[1].publishDate.localeCompare(a[1].publishDate)).slice(0, n || 6).map(x => x[1]);
    }
    /** words to highlight in snippets */
    highlightWords(parsed) {
      const w = new Set(parsed.terms.filter(t => t.length > 1));
      for (const c of parsed.concepts) for (const f of T.CONCEPTS.find(x => x.id === c).forms) w.add(f);
      return [...w].sort((a, b) => b.length - a.length);
    }
  }
  g.DGST.Engine = Engine;
})(typeof window !== 'undefined' ? window : globalThis);
