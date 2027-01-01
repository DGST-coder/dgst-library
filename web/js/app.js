/*
 * DGST Smart Video & Knowledge Library - web app.
 * Plain JavaScript, no build step. Reads data/library.json (built by the pipeline).
 * Every title, date, speaker, timestamp and extract shown comes from that data.
 */
{
  const C = window.DGST_CONFIG;
  const T = DGST.taxonomy;
  const CAP = DGST.captions;
  const $ = s => document.querySelector(s);
  const main = $('#main');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const fmtDate = d => { if (!d) return ''; const [y, m, dd] = d.slice(0, 10).split('-'); return Number(dd) + ' ' + MONTHS[Number(m) - 1] + ' ' + y; };
  const fmtT = s => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
  const hex = id => [...id].map(c => c.charCodeAt(0).toString(16).padStart(2, '0')).join('');
  const unhex = h => (h.match(/../g) || []).map(x => String.fromCharCode(parseInt(x, 16))).join('');
  const ytUrl = (id, t) => 'https://www.youtube.com/watch?v=' + encodeURIComponent(id) + (t ? '&t=' + Math.floor(t) + 's' : '');
  const pageHash = (id, t) => '#watch-' + hex(id) + (t ? '-t' + Math.floor(t) : '');
  const siteBase = () => (C.siteUrl || (location.protocol.startsWith('http') && !/claude|usercontent/.test(location.hostname) ? location.origin + location.pathname : '')).replace(/index\.html$/, '');
  const learnLink = id => siteBase() ? siteBase() + '?v=' + encodeURIComponent(id) : '(your-site-address)/?v=' + id;
  const TYPE_LABEL = { video: 'Lecture', live: 'Live stream', short: 'Short' };
  const catLabel = id => (T.categoryById(id) || { label: id }).label;
  const spkName = id => (T.speakerById(id) || { name: id }).name;

  // ---------- small persistent store (this device only; optional Supabase sync is in docs) ----------
  const store = {
    get(k, d) { try { const v = localStorage.getItem('dgst.v1.' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('dgst.v1.' + k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  };
  const user = () => store.get('user', { bookmarks: {}, notes: {}, quiz: {}, progress: {} });
  const saveUser = u => store.set('user', u);
  function logEvent(kind, payload) {
    const log = store.get('log', { searches: [], asks: [], quizzes: {} });
    if (kind === 'search') { log.searches.push(payload); log.searches = log.searches.slice(-500); }
    if (kind === 'ask') { log.asks.push(payload); log.asks = log.asks.slice(-300); }
    if (kind === 'quiz') log.quizzes[payload.id] = (log.quizzes[payload.id] || 0) + 1;
    store.set('log', log);
    if (C.logEndpoint) fetch(C.logEndpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind, ...payload }) }).catch(() => {});
  }
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 2200); }
  async function copy(text) { try { await navigator.clipboard.writeText(text); toast('Copied'); } catch (e) { toast('Copy was blocked - select the text and copy it manually'); } }
  function download(name, text) {
    try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
    catch (e) { copy(text); }
  }

  // ---------- data ----------
  let LIB, ENR, ENG, byId;
  const S = { q: '', sort: 'relevance', type: 'all', cat: '', last: null };

  async function load() {
    if (window.DGST_DATA) { LIB = DGST_DATA.library; ENR = DGST_DATA.enrichment || {}; }
    else {
      const [l, e] = await Promise.all([fetch('data/library.json?t=' + Date.now(), { cache: 'no-store' }).then(r => r.json()), fetch('data/enrichment.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : {}).catch(() => ({}))]);
      LIB = l; ENR = e;
    }
    byId = new Map(LIB.videos.map(v => [v.id, v]));
    ENG = new DGST.Engine(LIB);
    // transcripts published with the site
    const withTr = LIB.videos.filter(v => v.segmentCount);
    if (window.DGST_DATA && DGST_DATA.transcripts) for (const v of withTr) ENG.addSegments(v.id, DGST_DATA.transcripts[v.id] || []);
    else await Promise.all(withTr.map(v => fetch('data/transcripts/' + encodeURIComponent(v.id) + '.json').then(r => r.json()).then(s => { v.segs = s; ENG.addSegments(v.id, s); }).catch(() => {})));
    // transcripts imported by the admin on this device (preview before publishing)
    for (const id of store.get('localTr', [])) {
      const segs = store.get('tr.' + id, null), v = byId.get(id);
      if (segs && v && !v.segmentCount) { v.segs = segs; v.segmentCount = segs.length; v.localTranscript = true; ENG.addSegments(id, segs); }
    }
    ENG.finish();
    if (C.logo) { const lg = document.querySelector('.brand .logo'); if (lg) lg.src = C.logo; }
  }
  const visibleEnr = id => { const e = ENR[id]; if (!e) return null; if (e.status === 'approved' || (C.showDrafts && e.status === 'draft')) return e; return null; };

  // ---------- sharing (WhatsApp / native share) and subscribe ----------
  const CHANNEL = 'https://www.youtube.com/@DelhiGSTProfessionals';
  const SUB_URL = 'https://www.youtube.com/channel/UCQRdOyx4msMcj3StJ9KylnQ?sub_confirmation=1';
  const pageLink = hash => (siteBase() || (location.origin + location.pathname)) + (hash || '');
  function waShare(text, url) { window.open('https://wa.me/?text=' + encodeURIComponent(text + '\n' + url), '_blank', 'noopener'); }
  async function shareAny(title, url) {
    if (navigator.share) { try { await navigator.share({ title, text: title, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    waShare(title, url);
  }
  function shareBar(title, hash) {
    return '<div class="sharebar"><button class="wabtn" data-wa="' + esc(hash) + '" data-title="' + esc(title) + '">Share on WhatsApp</button>' +
      '<button class="btn alt sm" data-copylink="' + esc(hash) + '">Copy link</button>' +
      '<a class="subbtn sm" href="' + SUB_URL + '" target="_blank" rel="noopener">Subscribe on YouTube</a></div>';
  }
  function bindShare(root) {
    root.querySelectorAll('[data-wa]').forEach(b => b.addEventListener('click', () => waShare('DGST Knowledge Library – ' + b.dataset.title, pageLink(b.dataset.wa))));
    root.querySelectorAll('[data-copylink]').forEach(b => b.addEventListener('click', () => copy(pageLink(b.dataset.copylink))));
  }

  // ---------- shared pieces ----------
  function thumb(v, t) {
    const dur = v.seconds ? '<span class="dur">' + fmtT(v.seconds) + '</span>' : '';
    const isNew = v.publishDate && (Date.now() - new Date(v.publishDate).getTime()) < 14 * 864e5;
    const badge = (isNew ? '<span class="badge new">NEW</span>' : '') + (v.type !== 'video' ? '<span class="badge' + (isNew ? ' second' : '') + '">' + esc(TYPE_LABEL[v.type]) + '</span>' : '');
    if (C.thumbnails) return '<div class="thumb"><img loading="lazy" alt="" src="https://i.ytimg.com/vi/' + esc(v.id) + '/hqdefault.jpg">' + badge + dur + '</div>';
    return '<div class="thumb"><div class="noimg">' + esc(TYPE_LABEL[v.type]) + (t != null ? ' · from ' + fmtT(t) : '') + '</div>' + dur + '</div>';
  }
  function speakersLine(v) {
    if (!v.speakers.length) return 'Speaker not named in title or description';
    return v.speakers.map(s => esc(spkName(s.id))).join(', ');
  }
  function catTags(v, max) {
    const cs = v.categories.filter(c => c.id !== 'svsir').sort((a, b) => (a.coverage === 'main' ? -1 : 1) - (b.coverage === 'main' ? -1 : 1)).slice(0, max || 4);
    return cs.map(c => '<a class="tag ' + (c.coverage === 'main' ? 'main' : '') + '" href="#topic-' + c.id + '">' + esc(catLabel(c.id)) + '</a>').join('');
  }
  function vcard(v) {
    const top = (S.ctxCat && v.categories.find(c => c.id === S.ctxCat)) || v.categories.find(c => c.coverage === 'main') || v.categories[0];
    const sp = v.speakers.length ? ' · ' + v.speakers.map(x => esc(spkName(x.id))).join(', ') : '';
    return '<a class="vcard" href="' + pageHash(v.id) + '">' + thumb(v) + (top ? '<span class="kicker">' + esc((T.categoryById(top.id) || {}).label || '') + '</span>' : '') + '<h3>' + esc(v.title) + '</h3><div class="meta">' + fmtDate(v.publishDate) + sp + '</div></a>';
  }
  function highlight(text, words) {
    let h = esc(text);
    for (const w of words) {
      if (!w || w.length < 2) continue;
      const rx = new RegExp('(^|[^a-z0-9\\u0900-\\u097f])(' + esc(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')(?=$|[^a-z0-9\\u0900-\\u097f])', 'gi');
      h = h.replace(rx, '$1<mark>$2</mark>');
    }
    return h;
  }
  function bestSentence(text, words) {
    const parts = String(text || '').split(/(?<=[.?!])\s+|\s•\s|\n/).filter(Boolean);
    let best = parts[0] || '', bs = -1;
    for (const p of parts) { const lp = p.toLowerCase(); const s = words.reduce((a, w) => a + (lp.includes(w.toLowerCase()) ? 1 : 0), 0); if (s > bs) { bs = s; best = p; } }
    return best.length > 260 ? best.slice(0, 257) + '…' : best;
  }
  // Moot hearings, Live Sessions and Others are listed only under their own tab.
  function inSubject(v, id) {
    const has = k => v.categories.some(c => c.id === k);
    if (!has(id)) return false;
    return ['moot', 'live', 'others'].includes(id) || !(has('moot') || has('live') || has('others'));
  }
  // DGST Series tab in the top menu
  const mootTab = document.querySelector('header .nav a[href="#topic-moot"]');
  if (mootTab) mootTab.insertAdjacentHTML('afterend', '<a href="#topic-live">Live Sessions</a><a href="#topic-series">DGST Series</a>');
  const spkTab = document.querySelector('header .nav a[href="#speakers"]');
  if (spkTab) spkTab.insertAdjacentHTML('beforebegin', '<a href="#topic-others">Others</a>');
  function setNav(h) { document.querySelectorAll('.nav a').forEach(a => a.toggleAttribute('aria-current', a.getAttribute('href') === h)); if (h) document.querySelectorAll('.nav a[aria-current]').forEach(a => a.setAttribute('aria-current', 'page')); }

  // ---------- HOME ----------
  const TRIES = ['Show all videos on ITC', 'Where did SV Sir explain Section 16(2)(c)?', 'RCM self-invoicing', 'ISD distribution', 'Judgments on blocked credit', 'Section 74 limitation', 'GST implications under IBC', 'Recent lectures on GSTR-9 and 9C', 'अपील', 'pre deposit', 'GSTAT'];
  function catCounts() {
    const m = {};
    for (const v of LIB.videos) for (const c of v.categories) if (inSubject(v, c.id)) m[c.id] = (m[c.id] || 0) + 1;
    return m;
  }
  const FEAT = [['', 'All'], ['itc', 'ITC'], ['judgments', 'Judgments'], ['notices', 'Notices'], ['ibc', 'IBC'], ['rcm', 'RCM'], ['moot', 'MOOT'], ['labour', 'Labour Codes'], ['workscontract', 'Works Contract'], ['events', 'DGST Events'], ['invitations', 'Invitations'], ['appreciation', 'Voices of Appreciation'], ['limitation', 'Condonation & Limitation']];
  function fcard(v) {
    const top = (S.ctxCat && v.categories.find(c => c.id === S.ctxCat)) || v.categories.find(c => c.coverage === 'main') || v.categories[0];
    const sp = v.speakers.length ? ' · ' + v.speakers.map(x => esc(spkName(x.id))).join(', ') : '';
    const saved = !!user().bookmarks[v.id];
    return '<article class="fcard"><a class="fthumb" href="' + pageHash(v.id) + '" tabindex="-1" aria-hidden="true">' + thumb(v) + '</a><div class="fbody">' +
      '<span class="kicker">' + esc(top ? catLabel(top.id) : TYPE_LABEL[v.type]) + '</span>' +
      '<h3><a href="' + pageHash(v.id) + '">' + esc(v.title) + '</a></h3><div class="meta">' + fmtDate(v.publishDate) + sp + '</div></div>' +
      '<div class="ffoot"><a class="fwatch" href="' + pageHash(v.id) + '">▶ Watch &amp; notes</a><button class="fsave' + (saved ? ' on' : '') + '" data-save="' + esc(v.id) + '">' + (saved ? '✓ Saved' : '+ Save') + '</button></div></article>';
  }
  function bindSave(root) {
    root.querySelectorAll('[data-save]').forEach(b => b.addEventListener('click', () => {
      const u = user(), id = b.dataset.save;
      if (u.bookmarks[id]) delete u.bookmarks[id]; else u.bookmarks[id] = new Date().toISOString();
      saveUser(u); b.classList.toggle('on', !!u.bookmarks[id]); b.textContent = u.bookmarks[id] ? '✓ Saved' : '+ Save';
      toast(u.bookmarks[id] ? 'Saved to My library' : 'Removed from My library');
    }));
  }
  function byLatest(list) { return [...list].sort((a, b) => b.publishDate.localeCompare(a.publishDate)); }
  // A "lecture" is a teaching session. Moot hearings, invitations, appreciation messages and pure
  // event clips (tributes, opening remarks, visits) have their own tabs and are not mixed in here.
  const NOT_LECTURE = ['moot', 'invitations', 'appreciation', 'others'];
  function isLecture(v) {
    // Full-day LIVE study sessions that include a moot alongside talks stay in Lectures.
    if (v.categories.some(c => NOT_LECTURE.includes(c.id) || c.id === 'live')) return false;
    const subj = v.categories.filter(c => c.id !== 'svsir');
    return !(subj.length && subj.every(c => c.id === 'events'));
  }
  function featList(cat) { return byLatest(LIB.videos.filter(v => v.type !== 'short' && (NOT_LECTURE.includes(cat) || cat === 'events' ? true : isLecture(v)) && (!cat || inSubject(v, cat)))); }
  function viewHome() {
    setNav('');
    const vids = LIB.videos;
    const counts = catCounts();
    const spk = {}; for (const v of vids) for (const s of v.speakers) spk[s.id] = (spk[s.id] || 0) + 1;
    const topSpk = Object.entries(spk).sort((a, b) => b[1] - a[1]).slice(0, 8);
    const ranked = T.CATEGORIES.filter(c => counts[c.id]).sort((x, y) => counts[y.id] - counts[x.id]);
    const hours = Math.round(vids.reduce((a, v) => a + v.seconds, 0) / 3600);
    const initials = n => esc(n.replace(/\(.*?\)|Adv\.|CA|CS|Dr\.|Sh\.|Shri/g, '').trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase());
    const art = C.heroImage
      ? '<div class="hart photo"><img alt="" src="' + esc(C.heroImage) + '"></div>'
      : '<div class="hart"><div class="arches" aria-hidden="true"><i></i><i></i><i></i></div><img class="seal" alt="DGST Professionals Group" src="' + esc(C.logo || 'assets/dgst-mark.svg') + '"><p>' + vids.length + ' lectures · ' + hours + ' hours · ' + ranked.length + ' subjects</p></div>';
    main.innerHTML = `
      <section class="hbox">
        <div class="hgrid">
          <div class="htext">
            <h1><span>DGST</span><span class="gold">Knowledge Library</span></h1>
            <p class="tagline">Empowering professionals. Enriching knowledge. Inspiring dreams.</p>
            <hr>
            <p class="mission">A dream to empower young professionals to master the law, excel in litigation and live life on their own terms.</p>
            <p class="mission">At DGST, we believe in dreaming big and turning those dreams into reality through knowledge, mentorship and collective growth.</p>
            <p class="mission">Come, be a part of the DGST family. Discover your potential, pursue your passion for learning and create your own space in the professional world.</p>
            <p class="tagline">Learn. Evolve. Excel. Together with DGST.</p>
            <form class="hsearch" id="heroSearch" role="search"><label class="sr" for="hq">Search lectures</label><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M16.5 16.5 21 21" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg><input id="hq" type="search" placeholder="Search lectures: Section 74, RCM, अपील, SV Sir ITC" enterkeyhint="search"><button>Search</button></form>
            <div class="explore"><span>Explore:</span><button data-q="ITC">ITC</button><button data-q="Section 16">Section 16</button><button data-q="IBC GST">IBC &amp; GST</button><button data-q="RCM">RCM</button><a href="#topic-moot">MOOT</a><a href="#lectures">Full library</a></div><div class="hsub"><a class="subbtn" href="${SUB_URL}" target="_blank" rel="noopener">▶ Subscribe to DGST on YouTube</a><button class="wabtn" id="heroShare">Share on WhatsApp</button></div>
          </div>
          ${art}
        </div>
        <nav class="hnav" aria-label="Library sections"><a href="#topics">Subjects</a><a href="#lectures">Lectures</a><a href="#topic-moot">Moot Tribunal</a><a href="#topic-live">Live Sessions</a><a href="#topic-series">DGST Series</a><a href="#topic-labour">Labour Codes</a><a href="#topic-workscontract">Works Contract</a><a href="#topic-events">Events</a><a href="#topic-invitations">Invitations</a><a href="#topic-appreciation">Appreciation</a><a href="#topic-others">Others</a><a href="#speakers">Speakers</a><a href="#mine">My library</a><a href="#help">How to use</a></nav>
      </section>
      <section class="featured cta-top">
        <div class="ctaband"><div><p class="eyebrow">🔔 Never miss a session</p><h2>Join the DGST community on YouTube</h2><p>New lectures, judgment discussions and Moot Tribunal hearings every week. Subscribe and turn on the bell 🔔 to be notified.</p></div>
          <div class="ctabtns"><a class="subbtn big" href="${SUB_URL}" target="_blank" rel="noopener">Subscribe &amp; press the 🔔 bell</a><button class="wabtn big" id="homeShare">Share the library on WhatsApp</button></div></div>
      </section>
      <section class="featured">
        <div class="fhead"><div><p class="eyebrow">Keep learning</p><h2>Featured lectures</h2><p class="note">The latest sessions from the DGST archive.</p></div><a class="fopen" href="#lectures">Open full library</a></div>
        <div class="fchips" id="fchips">${FEAT.map(([id, l]) => '<button data-f="' + id + '"' + (id === '' ? ' class="on"' : '') + '>' + l + '</button>').join('')}</div>
        <div class="fgrid" id="fgrid"></div>
        <div class="fmore"><a class="fall" id="fall" href="#lectures"></a></div>
      </section>

      <section class="featured">
        <div class="fhead"><div><p class="eyebrow">Browse</p><h2>Subjects</h2></div><a class="fopen" href="#topics">All ${T.CATEGORIES.length} subjects</a></div>
        <div class="subjects">${ranked.slice(0, 12).map(c => '<a href="#topic-' + c.id + '"><b>' + esc(c.label) + '</b><span>' + counts[c.id] + ' lectures</span></a>').join('')}</div>
      </section>
      <section class="featured">
        <div class="fhead"><div><p class="eyebrow">Faculty</p><h2>Speakers</h2></div><a class="fopen" href="#speakers">All speakers</a></div>
        <div class="speakers">${topSpk.map(([id, n]) => '<a class="spk" href="#speaker-' + id + '"><span class="av">' + initials(spkName(id)) + '</span><span><b>' + esc(spkName(id)) + '</b><small>' + n + ' lectures</small></span></a>').join('')}</div>
      </section>
    `;
    const showF = cat => {
      const list = featList(cat); S.ctxCat = cat;
      $('#fgrid').innerHTML = list.slice(0, 8).map(fcard).join('') || '<p class="note">No lectures in this subject yet.</p>';
      bindSave($('#fgrid'));
      $('#fall').textContent = 'Show all ' + list.length + ' lectures';
      $('#fall').href = cat ? '#topic-' + cat : '#lectures';
      document.querySelectorAll('#fchips button').forEach(b => b.classList.toggle('on', b.dataset.f === cat));
    };
    document.querySelectorAll('#fchips button').forEach(b => b.addEventListener('click', () => showF(b.dataset.f)));
    $('#heroShare').addEventListener('click', () => shareAny('DGST Knowledge Library – every DGST lecture, judgment and Moot Tribunal, searchable and free', pageLink('')));
    $('#homeShare').addEventListener('click', () => shareAny('DGST Knowledge Library – every DGST lecture, judgment and Moot Tribunal, searchable and free', pageLink('')));
    showF('');
    $('#heroSearch').addEventListener('submit', e => { e.preventDefault(); go($('#hq').value); });
  }
  function viewLectures() {
    setNav('#lectures');
    let cat = '', type = 'all';
    main.innerHTML = '<section class="featured"><div class="fhead"><div><p class="eyebrow">Library</p><h2>All lectures</h2><p class="note">DGST teaching lectures, live study sessions and lecture Shorts, newest first. Moot Tribunal hearings, invitations, events and appreciation messages have their own tabs.</p></div></div>' +
      '<div class="fchips" id="lchips">' + FEAT.filter(([id]) => !NOT_LECTURE.includes(id) && id !== 'events').map(([id, l]) => '<button data-f="' + id + '"' + (id === '' ? ' class="on"' : '') + '>' + l + '</button>').join('') + '</div>' +
      '<div class="fchips" id="ltype">' + [['all', 'All types'], ['video', 'Lectures'], ['live', 'Live sessions'], ['short', 'Shorts']].map(([k, l]) => '<button data-t="' + k + '"' + (k === 'all' ? ' class="on"' : '') + '>' + l + '</button>').join('') + '</div>' +
      '<p class="note" id="lcount"></p><div class="fgrid" id="lgrid"></div></section>';
    const draw = () => {
      const list = byLatest(LIB.videos.filter(v => isLecture(v) && (type === 'all' || v.type === type) && (!cat || inSubject(v, cat))));
      S.ctxCat = cat; $('#lcount').textContent = list.length + ' videos';
      $('#lgrid').innerHTML = list.map(fcard).join('');
      bindSave($('#lgrid'));
    };
    document.querySelectorAll('#lchips button').forEach(b => b.addEventListener('click', () => { cat = b.dataset.f; document.querySelectorAll('#lchips button').forEach(x => x.classList.toggle('on', x === b)); draw(); }));
    document.querySelectorAll('#ltype button').forEach(b => b.addEventListener('click', () => { type = b.dataset.t; document.querySelectorAll('#ltype button').forEach(x => x.classList.toggle('on', x === b)); draw(); }));
    draw();
  }

  // ---------- SEARCH ----------
  function go(q) { q = (q || '').trim(); if (!q) return; S.q = q; S.cat = ''; S.type = 'all'; $('#q').value = q; if (location.hash === '#search') viewSearch(); else location.hash = '#search'; }
  function viewSearch() {
    setNav('');
    if (!S.q) { location.hash = '#home'; return; }
    const res = ENG.search(S.q);
    if (S.last !== S.q) { logEvent('search', { q: S.q, n: res.results.length, at: new Date().toISOString() }); S.last = S.q; }
    let rows = res.results;
    if (S.type !== 'all') rows = rows.filter(r => r.v.type === S.type);
    if (S.cat) rows = rows.filter(r => r.v.categories.some(c => c.id === S.cat));
    const sorters = {
      relevance: null,
      latest: (a, b) => b.v.publishDate.localeCompare(a.v.publishDate),
      oldest: (a, b) => a.v.publishDate.localeCompare(b.v.publishDate),
      longest: (a, b) => b.v.seconds - a.v.seconds,
      shortest: (a, b) => a.v.seconds - b.v.seconds,
      speaker: (a, b) => (a.v.speakers[0] ? spkName(a.v.speakers[0].id) : '~').localeCompare(b.v.speakers[0] ? spkName(b.v.speakers[0].id) : '~')
    };
    if (sorters[S.sort]) rows = [...rows].sort(sorters[S.sort]);
    const words = ENG.highlightWords(res.parsed);
    const facet = {}; for (const r of res.results) for (const c of r.v.categories) facet[c.id] = (facet[c.id] || 0) + 1;
    const facets = Object.entries(facet).sort((a, b) => b[1] - a[1]).slice(0, 10);
    const understood = [...res.parsed.concepts.map(c => T.CONCEPTS.find(x => x.id === c).label), ...res.parsed.terms.filter(t => !res.parsed.terms.some(o => o !== t && o.includes('(') && o.startsWith(t)))];
    main.innerHTML = `
      <div class="rhead">
        <h1>${rows.length} result${rows.length === 1 ? '' : 's'} for “${esc(S.q)}”</h1>
        <div class="ctrl">
          <label class="sr" for="sort">Sort</label>
          <select id="sort">${[['relevance', 'Most relevant'], ['latest', 'Latest first'], ['oldest', 'Oldest first'], ['longest', 'Longest first'], ['shortest', 'Shortest first'], ['speaker', 'Speaker A–Z']].map(([k, l]) => '<option value="' + k + '"' + (S.sort === k ? ' selected' : '') + '>' + l + '</option>').join('')}</select>
          <label class="sr" for="ftype">Type</label>
          <select id="ftype">${[['all', 'All types'], ['video', 'Lectures'], ['live', 'Live streams'], ['short', 'Shorts']].map(([k, l]) => '<option value="' + k + '"' + (S.type === k ? ' selected' : '') + '>' + l + '</option>').join('')}</select>
        </div>
      </div>
      <p class="note">Searched for: ${understood.map(u => '<span class="tag">' + esc(u) + '</span>').join('') || '—'}
      ${res.parsed.fixes.length ? '<br><span class="fix">Spelling corrected: ' + res.parsed.fixes.map(([a, b]) => esc(a) + ' → <b>' + esc(b) + '</b>').join(', ') + '</span>' : ''}</p>
      ${facets.length ? '<div class="tries facets">' + '<button class="chip ' + (S.cat ? '' : 'on') + '" data-cat="">All subjects</button>' + facets.map(([id, n]) => '<button class="chip ' + (S.cat === id ? 'on' : '') + '" data-cat="' + id + '">' + esc(catLabel(id)) + ' <small>' + n + '</small></button>').join('') + '</div>' : ''}
      ${rows.length ? rows.slice(0, 60).map(r => resultRow(r, words)).join('') : noResults()}
      ${rows.length > 60 ? '<p class="note">Showing the first 60. Narrow the search or pick a subject above.</p>' : ''}
      ${LIB.videos.some(v => v.segmentCount) ? '' : '<p class="note" style="margin-top:20px">Exact timestamps appear for lectures whose authorised transcript has been imported. Until then, results come from the title, description, playlist, subject and speaker. See <a href="#status">import status</a>.</p>'}
    `;
    $('#sort').addEventListener('change', e => { S.sort = e.target.value; viewSearch(); });
    $('#ftype').addEventListener('change', e => { S.type = e.target.value; viewSearch(); });
    main.querySelectorAll('[data-cat]').forEach(b => b.addEventListener('click', () => { S.cat = b.dataset.cat; viewSearch(); }));
  }
  function noResults() {
    return '<div class="empty"><h3>No lecture matched.</h3><p>Try a shorter search, an abbreviation (ITC, RCM, SCN) or a section number. Searches with no result are recorded so DGST can plan sessions on them.</p><div class="tries">' + TRIES.slice(0, 6).map(t => '<button class="chip" data-q="' + esc(t) + '">' + esc(t) + '</button>').join('') + '</div></div>';
  }
  function resultRow(r, words) {
    const v = r.v, e = visibleEnr(v.id);
    const seg = r.segs[0];
    const extract = seg
      ? r.segs.slice(0, 2).map(s => '<div class="extract"><span class="ts">' + fmtT(s.t) + '</span>' + highlight(s.text.length > 280 ? s.text.slice(0, 277) + '…' : s.text, words) + '</div>').join('')
      : (v.description ? '<div class="extract">' + highlight(bestSentence(v.description, words), words) + '</div>' : '');
    const rel = ENG.related(v, 3);
    const mainTopics = v.categories.filter(c => r.v && c.coverage === 'main' && c.id !== 'svsir').slice(0, 3);
    return `<article class="result">
      <a href="${pageHash(v.id, seg ? seg.t : 0)}" tabindex="-1" aria-hidden="true">${thumb(v, seg ? seg.t : null)}</a>
      <div>
        <h3><a href="${pageHash(v.id, seg ? seg.t : 0)}">${esc(v.title)}</a></h3>
        <div class="meta">${esc(TYPE_LABEL[v.type])} · ${fmtDate(v.publishDate)}${v.speakers.length ? ' · ' + speakersLine(v) : ''}</div>
        <div><span class="tag ${r.coverage.kind === 'main' ? 'main' : ''}">${esc(r.coverage.label)}</span>${mainTopics.map(c => '<a class="tag" href="#topic-' + c.id + '">' + esc(catLabel(c.id)) + '</a>').join('')}</div>
        ${extract}
        <div class="actions">
          ${seg ? '<a class="btn y" href="' + pageHash(v.id, seg.t) + '">▶ Watch from ' + fmtT(seg.t) + '</a>' : ''}
          <a class="btn ${seg ? 'alt' : ''}" href="${pageHash(v.id)}">Watch complete lecture</a>
          <a class="btn alt sm" href="${pageHash(v.id)}" data-tab="notes">Notes${v.notesLinks.length ? ' & slides' : ''}</a>
          ${e && e.quiz && e.quiz.length ? '<a class="btn alt sm" href="' + pageHash(v.id) + '" data-tab="quiz">Quiz (' + e.quiz.length + ')</a>' : ''}
        </div>
        ${rel.length ? '<div class="related">Related: ' + rel.map(o => '<a href="' + pageHash(o.id) + '">' + esc(o.title.length > 70 ? o.title.slice(0, 67) + '…' : o.title) + '</a>').join(' · ') + '</div>' : ''}
      </div>
    </article>`;
  }

  // ---------- TOPICS / SPEAKERS / LISTS ----------
  function viewTopics() {
    setNav('#topics');
    const counts = catCounts();
    main.innerHTML = '<h1 style="margin-top:24px">Subjects</h1><p class="note">A lecture can sit in several subjects. Subjects are assigned by rules that look for the topic in the video\'s own title, description, playlist and transcript. DGST reviews them in the admin dashboard.</p><div class="cats">' +
      T.CATEGORIES.map(c => '<a class="cat ' + (counts[c.id] ? '' : 'zero') + '" href="#topic-' + c.id + '">' + esc(c.label) + '<em>' + (counts[c.id] || 0) + '</em></a>').join('') + '</div>';
  }
  function listView(title, intro, vids, mainFn) {
    const mainV = vids.filter(mainFn), refV = vids.filter(v => !mainFn(v));
    const byDate = (a, b) => b.publishDate.localeCompare(a.publishDate);
    main.innerHTML = '<h1 style="margin-top:24px">' + esc(title) + '</h1><p class="note">' + intro + '</p>' + shareBar(title, location.hash) +
      (mainV.length ? '<h2>Main topic of the video (' + mainV.length + ')</h2><div class="vgrid">' + mainV.sort(byDate).map(vcard).join('') + '</div>' : '') +
      (refV.length ? '<h2>Also discussed in (' + refV.length + ')</h2><div class="vgrid">' + refV.sort(byDate).map(vcard).join('') + '</div>' : '') +
      (!vids.length ? '<div class="empty"><h3>No video in this subject yet.</h3><p>This subject has no matching lecture in the current data. It is listed so DGST can see the gap.</p></div>' : '');
    bindShare(main);
  }
  // Moot Tribunal tab: hearings grouped by the type of appeal, so a member can go straight to an issue.
  const MOOT_GROUPS = [
    ['Export, import and place of supply', ['exim', 'pos', 'customs']],
    ['Input Tax Credit appeals', ['itc', 'isd']],
    ['Refund appeals', ['refunds']],
    ['Registration and RC cancellation', ['registration']],
    ['Valuation, supply, job work and works contract', ['valuation', 'supply', 'workscontract', 'tos']],
    ['Pre-deposit, limitation and appeal procedure', ['appeals', 'limitation', 'gstat']]
  ];
  function viewMoot(c, vids) {
    setNav('#topic-moot');
    const byDate = (a, b) => b.publishDate.localeCompare(a.publishDate);
    // Full-day sessions, multi-case days and highlight clips go to their own group, not under one issue.
    const isSession = v => v.type === 'short' || /\blive\b|session|highlight|seminar|panel|continues|dated/i.test(v.title);
    const left = new Set(vids.filter(v => !isSession(v)).map(v => v.id)), parts = [];
    const nav = [];
    MOOT_GROUPS.forEach(([label, ids], i) => {
      const g = vids.filter(v => left.has(v.id) && v.categories.some(k => ids.includes(k.id)));
      g.forEach(v => left.delete(v.id));
      if (g.length) { nav.push('<a class="cat" href="#mg' + i + '" data-jump="mg' + i + '">' + esc(label) + '<em>' + g.length + '</em></a>');
        parts.push('<h2 id="mg' + i + '">' + esc(label) + ' (' + g.length + ')</h2><div class="vgrid">' + g.sort(byDate).map(vcard).join('') + '</div>'); }
    });
    const other = vids.filter(v => left.has(v.id));
    if (other.length) { nav.push('<a class="cat" href="#mg8" data-jump="mg8">Other issues<em>' + other.length + '</em></a>');
      parts.push('<h2 id="mg8">Other issues (' + other.length + ')</h2><div class="vgrid">' + other.sort(byDate).map(vcard).join('') + '</div>'); }
    const rest = vids.filter(isSession);
    if (rest.length) { nav.push('<a class="cat" href="#mg9" data-jump="mg9">Full Moot Tribunal sessions and highlights<em>' + rest.length + '</em></a>');
      parts.push('<h2 id="mg9">Full Moot Tribunal sessions and highlights (' + rest.length + ')</h2><div class="vgrid">' + rest.sort(byDate).map(vcard).join('') + '</div>'); }
    main.innerHTML = '<h1 style="margin-top:24px">' + esc(c.label) + '</h1><p class="note">' + vids.length +
      ' DGST Moot Tribunal hearings and sessions, grouped by the type of appeal. Each hearing is listed once, under its main issue.</p>' + shareBar('Moot Tribunal hearings', '#topic-moot') + '<div class="cats">' + nav.join('') + '</div>' + parts.join('');
    bindShare(main);
    main.querySelectorAll('[data-jump]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); const t = document.getElementById(a.dataset.jump); if (t) t.scrollIntoView({ behavior: 'smooth' }); }));
  }
  function viewTopic(id) {
    setNav('#topics');
    const c = T.categoryById(id); if (!c) return viewTopics();
    S.ctxCat = id;
    const vids = LIB.videos.filter(v => inSubject(v, id));
    if (id === 'moot') return viewMoot(c, vids);
    if (['series', 'live', 'others'].includes(id)) setNav('#topic-' + id);
    if (id === 'appreciation') { setNav('#topic-appreciation');
      main.innerHTML = '<h1 style="margin-top:24px">Voices of Appreciation</h1><p class="note">Words of appreciation and recognition for DGST from distinguished guests, public figures and senior members of the profession (' + vids.length + ' videos).</p><div class="vgrid">' +
        vids.sort((a, b) => b.publishDate.localeCompare(a.publishDate)).map(vcard).join('') + '</div>';
      main.querySelector('.note').insertAdjacentHTML('afterend', shareBar('Voices of Appreciation', '#topic-appreciation')); bindShare(main); return; }
    listView(c.label, vids.length + ' video' + (vids.length === 1 ? '' : 's') + '. “Main topic” means the subject is named in the video’s title; “also discussed” means it is not in the title but the description discusses it more than once. A single passing mention is not enough to list a video here, but search still finds it.', vids, v => v.categories.some(k => k.id === id && k.coverage === 'main'));
  }
  function viewSpeakers() {
    setNav('#speakers');
    const spk = {}; for (const v of LIB.videos) for (const s of v.speakers) spk[s.id] = (spk[s.id] || 0) + 1;
    const none = LIB.videos.filter(v => !v.speakers.length).length;
    main.innerHTML = '<h1 style="margin-top:24px">Speakers</h1><p class="note">Names are taken only from what is written in each video\'s title or description. ' + none + ' videos do not name a speaker; DGST can add them in the admin dashboard.</p><div class="speakers">' +
      Object.entries(spk).sort((a, b) => b[1] - a[1]).map(([id, n]) => '<a class="cat" href="#speaker-' + id + '">' + esc(spkName(id)) + '<em>' + n + '</em></a>').join('') + '</div>';
  }
  function viewSpeaker(id) {
    setNav('#speakers');
    const vids = LIB.videos.filter(v => v.speakers.some(s => s.id === id));
    listView(spkName(id), vids.length + ' videos name this speaker. “Main topic” here means the name is in the title; otherwise it appears in the description.', vids, v => v.speakers.some(s => s.id === id && s.source === 'title'));
  }

  // ---------- LEARNING PAGE ----------
  let player = null, playerReady = false, pendingSeek = null, progTimer = null, ytLoading = false;
  function loadYT(cb) {
    if (window.YT && YT.Player) return cb();
    window.onYouTubeIframeAPIReady = cb;
    if (!ytLoading) { ytLoading = true; const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; document.head.appendChild(s); }
  }
  function seek(v, t) {
    if (C.embed && player && playerReady) { player.seekTo(t, true); player.playVideo(); $('.player').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
    else if (C.embed) pendingSeek = t;
    else window.open(ytUrl(v.id, t), '_blank', 'noopener');
  }
  function viewWatch(id, t, tab) {
    setNav('');
    const v = byId.get(id);
    if (!v) { main.innerHTML = '<div class="empty"><h3>This video is not in the library.</h3><p><a href="#home">Back to search</a></p></div>'; return; }
    const e = visibleEnr(v.id);
    const u = user();
    main.innerHTML = `
      <div class="learn">
        <div class="lmain">
          <div class="player" id="playerBox">${C.embed ? '<div id="ytp"></div>' : '<div class="out"><p>Plays on YouTube' + (t ? ' from ' + fmtT(t) : '') + '</p><a class="btn" href="' + ytUrl(v.id, t) + '" target="_blank" rel="noopener">▶ Open on YouTube</a><p class="note" style="color:#cbd3db">The embedded player works once the site is hosted on its own address.</p></div>'}</div>
          <h1>${esc(v.title)}</h1>
          <div class="lmeta"><span>${esc(TYPE_LABEL[v.type])}</span><span>${fmtDate(v.publishDate)}</span><span>${fmtT(v.seconds)}</span>${v.speakers.length ? '<span>' + speakersLine(v) + '</span>' : ''}</div>
          <div style="margin:8px 0">${catTags(v, 8)}</div>
          <div class="actions">
            <button class="btn alt sm" id="bm">${u.bookmarks[v.id] ? '★ Bookmarked' : '☆ Bookmark'}</button>
            <button class="wabtn" id="waShare">Share on WhatsApp</button>
            <button class="btn alt sm" id="share">Copy link</button>
            <a class="btn alt sm" href="${ytUrl(v.id)}" target="_blank" rel="noopener">Watch on YouTube</a>
            <a class="subbtn sm" href="${SUB_URL}" target="_blank" rel="noopener">Subscribe</a>
          </div>
        </div>
        <div class="lmore">
          <details class="desc" open><summary>Description (from YouTube)</summary><p style="white-space:pre-wrap;margin-top:8px">${esc(v.description) || '<span class="note">No description on YouTube.</span>'}</p>${v.descriptionTruncated ? '<p class="note">Shortened in this prototype. The full text is on <a href="' + ytUrl(v.id) + '" target="_blank" rel="noopener">YouTube</a>.</p>' : ''}</details>
          <h2>Related DGST videos</h2>
          <div class="vgrid">${ENG.related(v, 6).map(vcard).join('')}</div>
        </div>
        <aside class="panel" aria-label="Learning panel">
          <div class="tabs" role="tablist">${[['find', 'Search'], ['chapters', 'Chapters'], ['summary', 'Summary'], ['notes', 'Notes'], ['quiz', 'Quiz'], ['ask', 'Ask'], ['law', 'Judgments & sections'], ['mine', 'My notes']].map(([k, l]) => '<button role="tab" data-tab="' + k + '" aria-selected="false">' + l + '</button>').join('')}</div>
          <div class="tabbody" id="tabbody"></div>
        </aside>
      </div>`;
    const tabs = main.querySelectorAll('.tabs button');
    const show = k => { tabs.forEach(b => b.setAttribute('aria-selected', b.dataset.tab === k)); renderTab(v, e, k); };
    tabs.forEach(b => b.addEventListener('click', () => show(b.dataset.tab)));
    show(tab || (v.segmentCount || (v.descChapters && v.descChapters.length) ? 'chapters' : 'find'));
    $('#bm').addEventListener('click', () => { const u2 = user(); if (u2.bookmarks[v.id]) delete u2.bookmarks[v.id]; else u2.bookmarks[v.id] = new Date().toISOString(); saveUser(u2); $('#bm').textContent = u2.bookmarks[v.id] ? '★ Bookmarked' : '☆ Bookmark'; });
    $('#share').addEventListener('click', () => copy(learnLink(v.id)));
    $('#waShare').addEventListener('click', () => shareAny(v.title + ' | DGST Knowledge Library', learnLink(v.id)));
    document.title = v.title + ' | DGST Knowledge Library';
    if (C.embed) {
      player = null; playerReady = false; pendingSeek = null; clearInterval(progTimer);
      loadYT(() => {
        if (!document.getElementById('ytp')) return;
        player = new YT.Player('ytp', {
          videoId: v.id, playerVars: { start: Math.floor(t || 0), rel: 0, playsinline: 1 },
          events: { onReady: () => { playerReady = true; if (pendingSeek != null) { seek(v, pendingSeek); pendingSeek = null; } } }
        });
        progTimer = setInterval(() => { try { if (player && playerReady && player.getPlayerState() === 1) { const u3 = user(); u3.progress[v.id] = Math.floor(player.getCurrentTime()); saveUser(u3); } } catch (err) { } }, 15000);
      });
    }
  }
  function tsButton(t) { return '<button class="tbtn" data-t="' + Math.floor(t) + '">' + fmtT(t) + '</button>'; }
  function renderTab(v, e, k) {
    const body = $('#tabbody');
    const segs = v.segs || [];
    const draftBanner = e && e.status === 'draft' ? '<div class="box draft"><b>Draft awaiting DGST review.</b> ' + esc(e.basisNote || '') + '</div>' : '';
    let h = '';
    if (k === 'find') {
      h = `<form id="inForm" role="search"><label for="inq"><b>Search within this lecture</b></label><div class="ctrl" style="margin:8px 0"><input class="input" id="inq" type="search" style="flex:1" placeholder="e.g. limitation, 16(2)(c)"><button class="btn sm">Find</button></div></form><div id="inRes">${segs.length ? '<p class="note">' + segs.length + ' transcript parts are searchable.</p>' : '<p class="note">This lecture\'s authorised transcript has not been imported yet, so search inside it covers the description only. YouTube shows ' + (v.status.captionsOnYouTube.length ? 'captions available (' + v.status.captionsOnYouTube.map(c => c.lang + ' ' + c.kind).join(', ') + ')' : 'no caption track') + ' for it.</p>'}</div>
        <hr style="border:0;border-top:1px solid var(--line);margin:14px 0"><form id="allForm"><label for="allq"><b>Search the whole DGST channel</b></label><div class="ctrl" style="margin-top:8px"><input class="input" id="allq" type="search" style="flex:1"><button class="btn sm">Search</button></div></form>`;
    } else if (k === 'chapters') {
      const ch = (e && e.chapters && e.chapters.length) ? e.chapters : null;
      if (!ch && v.descChapters && v.descChapters.length) h = '<p class="note">Timings as written by DGST in the YouTube description. Tap a time to jump there.</p><ol class="chapters">' + v.descChapters.map(c => '<li>' + tsButton(c.t) + '<span>' + esc(c.title) + '</span></li>').join('') + '</ol>';
      else if (ch) h = draftBanner + '<ol class="chapters">' + ch.map(c => '<li>' + tsButton(c.t) + '<span>' + esc(c.title) + '</span></li>').join('') + '</ol>';
      else if (segs.length) h = '<p class="note">Chapters are prepared after review. Meanwhile, jump through the transcript:</p><ol class="chapters">' + segs.filter((s, i) => i % 10 === 0).map(s => '<li>' + tsButton(s.t) + '<span>' + esc(s.text.slice(0, 110)) + '…</span></li>').join('') + '</ol>';
      else h = '<p>Chapters will appear here once the authorised transcript is imported and DGST approves them. Nothing is guessed in the meantime.</p>';
    } else if (k === 'summary') {
      h = e && e.summary ? draftBanner + '<p>' + esc(e.summary) + '</p>' : '<p>No reviewed summary yet.</p><p class="note">The video description from YouTube is shown under the player. AI summaries are prepared from the authorised transcript and published only after DGST review.</p>';
      const lu = v.legalUpdate || (e && e.legalUpdate);
      if (lu) h += '<div class="box"><h3>Updated legal position</h3><p>' + esc(lu.text) + '</p><p class="note">Verified by ' + esc(lu.verifiedBy || '') + ' on ' + esc(lu.verifiedOn || '') + '</p></div>';
      else h += '<div class="box"><h3>Updated legal position</h3><p class="note">Not yet reviewed. DGST adds a dated, verified update here when the law changes after the lecture.</p></div>';
    } else if (k === 'notes') {
      h = (v.notesLinks.length ? '<div class="box"><h3>Slides / material shared by the speaker</h3>' + v.notesLinks.map(l => '<p><a href="' + esc(l) + '" target="_blank" rel="noopener">Open the file linked in the video description</a></p>').join('') + '</div>' : '') +
        (e && e.notes ? draftBanner + '<div class="box"><h3>Lecture notes</h3><p style="white-space:pre-wrap">' + esc(e.notes) + '</p><div class="actions"><button class="btn sm" id="dlNotes">Download notes</button><button class="btn alt sm" id="cpNotes">Copy</button></div></div>' : '<p>No reviewed notes yet for this lecture.</p>');
    } else if (k === 'quiz') {
      if (e && e.quiz && e.quiz.length) {
        const prev = user().quiz[v.id];
        h = draftBanner + (prev ? '<p class="note">Your last score: ' + prev.score + '/' + prev.total + '</p>' : '') + '<form id="quizForm">' + e.quiz.map((q, i) => '<div class="q"><b>' + (i + 1) + '. ' + esc(q.q) + '</b>' + q.options.map((o, j) => '<label><input type="radio" name="q' + i + '" value="' + j + '"> <span>' + esc(o) + '</span></label>').join('') + '<p class="note expl" hidden>' + esc(q.explanation || '') + '</p></div>').join('') + '<button class="btn y">Check answers</button></form>' +
          (e.practical && e.practical.length ? '<h3 style="margin-top:18px">Practical questions</h3>' + e.practical.map(p => '<details><summary>' + esc(p.q) + '</summary><p>' + esc(p.hint) + '</p></details>').join('') : '');
      } else h = '<p>No approved quiz yet.</p><p class="note">MCQs and practical questions are added by DGST and published after review.</p>';
    } else if (k === 'ask') {
      h = '<form id="askForm"><label for="askq"><b>Ask a question about this lecture</b></label><textarea id="askq" style="min-height:80px;margin-top:8px" placeholder="e.g. What is the time limit discussed?"></textarea><button class="btn sm" style="margin-top:8px">Ask</button></form><div id="askRes"></div><p class="note" style="margin-top:10px">' + (C.askEndpoint ? 'Answers are written only from this lecture\'s transcript and cite the minute they come from.' : 'Shows the passages of this lecture that match your question. AI-written answers switch on when the optional server is configured.') + '</p>';
    } else if (k === 'law') {
      const refs = v.references || [];
      const ap = e && e.references ? e.references : [];
      h = '<p class="note">References found in this video\'s title, description' + (segs.length ? ' and transcript' : '') + ', copied exactly as written. They are not yet checked against the primary source.</p>' +
        (refs.length ? '<table class="stack"><thead><tr><th>Type</th><th>Reference</th><th>Status</th></tr></thead><tbody>' + refs.map(r => '<tr><td>' + esc(r.type) + '</td><td>' + esc(r.text) + '</td><td><span class="tag warn">Not verified</span></td></tr>').join('') + '</tbody></table>' : '<p>No section, rule, circular or case name is written in the title or description.</p>') +
        (ap.length ? '<h3 style="margin-top:14px">Verified by DGST</h3>' + ap.map(r => '<p>' + (r.t != null ? tsButton(r.t) + ' ' : '') + esc(r.text) + ' <span class="tag ok">Verified</span></p>').join('') : '');
    } else if (k === 'mine') {
      const u = user();
      h = '<label for="myn"><b>My notes for this lecture</b> <span class="note">(saved on this device' + (C.supabaseUrl ? ', synced when signed in' : '') + ')</span></label><textarea id="myn" style="margin-top:8px">' + esc(u.notes[v.id] || '') + '</textarea><div class="actions">' + (C.embed ? '<button class="btn alt sm" id="stamp">Insert current time</button>' : '') + '<button class="btn alt sm" id="dlMine">Download</button></div>' + (u.progress[v.id] ? '<p class="note">You stopped at ' + tsButton(u.progress[v.id]) + '</p>' : '');
    }
    body.innerHTML = h;
    body.querySelectorAll('.tbtn').forEach(b => b.addEventListener('click', () => seek(v, Number(b.dataset.t))));
    const on = (sel, ev, fn) => { const el = body.querySelector(sel); if (el) el.addEventListener(ev, fn); };
    on('#inForm', 'submit', ev => {
      ev.preventDefault();
      const q = $('#inq').value.trim(); if (!q) return;
      const out = $('#inRes');
      const p = ENG.parse(q), words = ENG.highlightWords(p);
      if (segs.length) {
        const hits = ENG.within(v.id, q);
        out.innerHTML = hits.length ? '<p class="note">' + hits.length + ' place(s) in this lecture</p><ol class="chapters">' + hits.slice(0, 40).map(x => '<li>' + tsButton(x.t) + '<span>' + highlight(x.text.slice(0, 220), words) + '</span></li>').join('') + '</ol>' : '<p>Not found in this lecture\'s transcript.</p>';
        out.querySelectorAll('.tbtn').forEach(b => b.addEventListener('click', () => seek(v, Number(b.dataset.t))));
      } else {
        const found = words.some(w => v.description.toLowerCase().includes(w.toLowerCase()) || v.title.toLowerCase().includes(w.toLowerCase()));
        out.innerHTML = found ? '<div class="extract">' + highlight(bestSentence(v.description || v.title, words), words) + '</div><p class="note">Found in the description. Timestamps need the transcript.</p>' : '<p>Not found in the title or description. The transcript is not imported yet.</p>';
      }
    });
    on('#allForm', 'submit', ev => { ev.preventDefault(); go($('#allq').value); });
    on('#dlNotes', 'click', () => download('DGST-notes-' + v.id + '.txt', v.title + '\n' + ytUrl(v.id) + '\n\n' + e.notes + '\n\n(Status: ' + e.status + ')'));
    on('#cpNotes', 'click', () => copy(e.notes));
    on('#quizForm', 'submit', ev => {
      ev.preventDefault();
      let score = 0;
      e.quiz.forEach((q, i) => {
        const pick = body.querySelector('input[name=q' + i + ']:checked');
        body.querySelectorAll('input[name=q' + i + ']').forEach(inp => { const l = inp.closest('label'); l.classList.remove('right', 'wrong'); if (Number(inp.value) === q.answer) l.classList.add('right'); else if (inp.checked) l.classList.add('wrong'); });
        if (pick && Number(pick.value) === q.answer) score++;
      });
      body.querySelectorAll('.expl').forEach(x => x.hidden = false);
      const u = user(); u.quiz[v.id] = { score, total: e.quiz.length, at: new Date().toISOString() }; saveUser(u);
      logEvent('quiz', { id: v.id });
      toast('Score: ' + score + ' / ' + e.quiz.length);
    });
    on('#askForm', 'submit', async ev => {
      ev.preventDefault();
      const q = $('#askq').value.trim(); if (!q) return;
      logEvent('ask', { q, id: v.id, at: new Date().toISOString() });
      const out = $('#askRes');
      const p = ENG.parse(q), words = ENG.highlightWords(p);
      const hits = segs.length ? ENG.within(v.id, q).slice(0, 5) : [];
      let html = hits.length ? '<h3 style="margin-top:12px">Where this lecture discusses it</h3><ol class="chapters">' + hits.map(x => '<li>' + tsButton(x.t) + '<span>' + highlight(x.text.slice(0, 240), words) + '</span></li>').join('') + '</ol>'
        : '<p style="margin-top:10px">' + (segs.length ? 'No matching passage in this lecture.' : 'The transcript of this lecture is not imported yet, so there is nothing to answer from. Try the channel-wide search.') + '</p>';
      out.innerHTML = html;
      out.querySelectorAll('.tbtn').forEach(b => b.addEventListener('click', () => seek(v, Number(b.dataset.t))));
      if (C.askEndpoint && segs.length) {
        out.insertAdjacentHTML('afterbegin', '<p class="note" id="thinking">Preparing an answer from the transcript…</p>');
        try {
          const r = await fetch(C.askEndpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ videoId: v.id, question: q }) }).then(x => x.json());
          const th = $('#thinking'); if (th) th.remove();
          out.insertAdjacentHTML('afterbegin', '<div class="box"><h3>Answer from this lecture</h3><p style="white-space:pre-wrap">' + esc(r.answer || 'No answer.') + '</p>' + (r.citations || []).map(c => tsButton(c.t)).join(' ') + '<p class="note">AI-generated from the transcript. Check the cited minute before relying on it.</p></div>');
          out.querySelectorAll('.tbtn').forEach(b => b.addEventListener('click', () => seek(v, Number(b.dataset.t))));
        } catch (err) { const th = $('#thinking'); if (th) th.textContent = 'The answer service is not reachable right now.'; }
      }
    });
    on('#myn', 'input', ev => { const u = user(); u.notes[v.id] = ev.target.value; saveUser(u); });
    on('#stamp', 'click', () => { if (!player || !playerReady) return; const ta = $('#myn'); ta.value += (ta.value ? '\n' : '') + '[' + fmtT(player.getCurrentTime()) + '] '; ta.dispatchEvent(new Event('input')); ta.focus(); });
    on('#dlMine', 'click', () => download('my-notes-' + v.id + '.txt', v.title + '\n' + ytUrl(v.id) + '\n\n' + (user().notes[v.id] || '')));
  }

  // ---------- MY LIBRARY ----------
  function viewMine() {
    setNav('#mine');
    const u = user();
    const bm = Object.keys(u.bookmarks).map(id => byId.get(id)).filter(Boolean);
    const noted = Object.keys(u.notes).filter(id => u.notes[id]).map(id => byId.get(id)).filter(Boolean);
    const cont = Object.keys(u.progress).map(id => byId.get(id)).filter(Boolean);
    const quiz = Object.entries(u.quiz).map(([id, s]) => [byId.get(id), s]).filter(x => x[0]);
    main.innerHTML = '<h1 style="margin-top:24px">My library</h1><p class="note">Bookmarks, notes, quiz scores and progress are kept in this browser. ' + (C.supabaseUrl ? 'Sign in to sync them across devices.' : 'Syncing across devices needs the optional accounts module, which is not switched on.') + '</p>' +
      (cont.length ? '<h2>Continue watching</h2><div class="vgrid">' + cont.map(v => '<a class="vcard" href="' + pageHash(v.id, u.progress[v.id]) + '">' + thumb(v, u.progress[v.id]) + '<h3>' + esc(v.title) + '</h3><div class="meta">Resume at ' + fmtT(u.progress[v.id]) + '</div></a>').join('') + '</div>' : '') +
      '<h2>Bookmarks</h2>' + (bm.length ? '<div class="vgrid">' + bm.map(vcard).join('') + '</div>' : '<p>No bookmarks yet. Use ☆ Bookmark on any lecture page.</p>') +
      (noted.length ? '<h2>Lectures with my notes</h2><div class="vgrid">' + noted.map(vcard).join('') + '</div>' : '') +
      (quiz.length ? '<h2>Quiz scores</h2><table class="stack"><thead><tr><th>Lecture</th><th>Score</th><th>Date</th></tr></thead><tbody>' + quiz.map(([v, s]) => '<tr><td><a href="' + pageHash(v.id) + '">' + esc(v.title) + '</a></td><td>' + s.score + '/' + s.total + '</td><td>' + fmtDate(s.at) + '</td></tr>').join('') + '</tbody></table>' : '');
  }

  // ---------- IMPORT STATUS (public) ----------
  function viewStatus() {
    setNav('');
    const vids = [...LIB.videos].sort((a, b) => b.publishDate.localeCompare(a.publishDate));
    const capYes = vids.filter(v => v.status.captionsOnYouTube.length).length;
    main.innerHTML = `<h1 style="margin-top:24px">Import status</h1>
      <p>Library data generated ${esc(fmtDate(LIB.generatedAt))}. Source of metadata: ${esc(vids[0] ? vids[0].status.metadata : '')}.</p>
      <div class="kpis"><div class="kpi key"><b>${vids.length}</b><span>videos imported</span></div><div class="kpi"><b>${capYes}</b><span>have a caption track on YouTube</span></div><div class="kpi"><b>${vids.filter(v => v.segmentCount).length}</b><span>transcripts imported</span></div><div class="kpi"><b>${vids.filter(v => !v.status.captionsOnYouTube.length).length}</b><span>without any caption track</span></div></div>
      <div class="scroll"><table class="stack"><thead><tr><th>Video</th><th>Type</th><th>Published</th><th>Captions on YouTube</th><th>Transcript in library</th><th>Notes/quiz</th></tr></thead><tbody>
      ${vids.map(v => '<tr><td><a href="' + pageHash(v.id) + '">' + esc(v.title) + '</a></td><td>' + esc(TYPE_LABEL[v.type]) + '</td><td>' + fmtDate(v.publishDate) + '</td><td>' + (v.status.captionsOnYouTube.map(c => esc(c.lang + ' ' + c.kind)).join(', ') || '<span class="tag warn">none</span>') + '</td><td>' + (v.segmentCount ? '<span class="tag ok">' + v.segmentCount + ' parts' + (v.localTranscript ? ' (this device)' : '') + '</span>' : 'Not yet') + '</td><td>' + esc((ENR[v.id] || {}).status || 'not generated') + '</td></tr>').join('')}
      </tbody></table></div>`;
  }

  // ---------- HELP ----------
  function viewHelp() {
    setNav('#help');
    main.innerHTML = `<div style="max-width:780px">
      <h1 style="margin-top:24px">How to use the DGST Library</h1>
      <ol class="steps">
        <li><b>Type what you are looking for</b> in the search bar at the top of any page. You can write a topic (ITC), a section (16(2)(c), Section 74), a case name (Shanti Kiran), a speaker (SV Sir) or a full question. Hindi and Hinglish words such as अपील or “karan batao notice” also work, and small spelling mistakes are corrected.</li>
        <li><b>Read the result card.</b> Each card shows the lecture, speaker, date, subject, a short extract and whether the lecture is a full session on the topic or only mentions it.</li>
        <li><b>Press “Watch from …”</b> to start the video at the exact minute (shown when the lecture's transcript is in the library), or “Watch complete lecture” to start from the beginning.</li>
        <li><b>Use the learning panel</b> next to the video: search inside the lecture, jump through chapters, read the summary and notes, take the quiz, ask a question, and see the judgments and sections referred to.</li>
        <li><b>Save your work.</b> Bookmark lectures and keep personal notes. Find them under “My library”.</li>
      </ol>
      <h2>Good searches to try</h2><div class="tries">${TRIES.map(t => '<button class="chip" data-q="' + esc(t) + '">' + esc(t) + '</button>').join('')}</div>
      <h2>What is checked, and what is not</h2>
      <ul class="help"><li>Titles, dates, durations and descriptions come from the DGST YouTube channel.</li><li>Speakers and subjects are assigned from words actually written in the title, description or transcript. DGST can correct them.</li><li>Sections, rules and case names are copied exactly as written and are marked “Not verified” until DGST checks them against the primary source.</li><li>AI summaries, notes and quizzes are published only after DGST review.</li></ul>
    </div>`;
  }

  // ---------- ADMIN ----------
  const PRICES = { 'claude-opus-5-5': [4, 20, 'Claude Opus 5.5'], 'claude-sonnet-5-5': [2, 10, 'Claude Sonnet 5.5'], 'claude-haiku-5-5': [0.10, 0.50, 'Claude Haiku 5.5'] };
  function viewAdmin() {
    setNav('');
    const vids = LIB.videos;
    const log = store.get('log', { searches: [], asks: [], quizzes: {} });
    const counts = catCounts();
    const maxC = Math.max(1, ...Object.values(counts));
    const sCount = {}, zero = {};
    for (const s of log.searches) { const k = s.q.toLowerCase(); sCount[k] = (sCount[k] || 0) + 1; if (!s.n) zero[k] = (zero[k] || 0) + 1; }
    const topQ = Object.entries(sCount).sort((a, b) => b[1] - a[1]).slice(0, 10);
    const zeroQ = Object.entries(zero).sort((a, b) => b[1] - a[1]).slice(0, 10);
    // subjects people search for, via concepts and category rules
    const subj = {};
    for (const s of log.searches) { const tg = T.tag(s.q); for (const c of T.categoriesFor(tg)) subj[c.id] = (subj[c.id] || 0) + 1; }
    const latestByCat = {};
    for (const v of vids) for (const c of v.categories) if (c.coverage === 'main' && (!latestByCat[c.id] || v.publishDate > latestByCat[c.id])) latestByCat[c.id] = v.publishDate;
    const today = new Date(); const todayStr = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
    const ageDays = d => d ? Math.round((new Date(todayStr) - new Date(d)) / 864e5) : null;
    const needs = T.CATEGORIES.filter(c => c.id !== 'svsir').map(c => ({ c, last: latestByCat[c.id], age: ageDays(latestByCat[c.id]), demand: subj[c.id] || 0 }))
      .filter(x => !x.last || x.age > 365).sort((a, b) => b.demand - a.demand || (a.last ? 1 : -1));
    const drafts = Object.values(ENR).filter(e => e.status === 'draft');
    const refsPending = vids.reduce((a, v) => a + (v.references || []).length, 0);
    const sugg = {}; for (const v of vids) for (const s of v.suggested || []) sugg[s] = (sugg[s] || 0) + 1;
    const capVids = vids.filter(v => v.status.captionsOnYouTube.length);
    const hiMin = capVids.filter(v => v.status.captionsOnYouTube.some(c => c.lang === 'hi')).reduce((a, v) => a + v.seconds / 60, 0);
    const enMin = capVids.filter(v => !v.status.captionsOnYouTube.some(c => c.lang === 'hi')).reduce((a, v) => a + v.seconds / 60, 0);
    const qz = Object.entries(log.quizzes).sort((a, b) => b[1] - a[1]).slice(0, 8);
    main.innerHTML = `<h1 style="margin-top:24px">Admin dashboard</h1>
      <p class="note">This page only shows figures and copy-ready text; it cannot change YouTube or the site. Hide it on the public site with showAdmin: false. Search, question and quiz figures below come from ${C.logEndpoint ? 'the site log' : 'this browser only (connect the log service to see all viewers)'}.</p>
      <div class="kpis">
        <div class="kpi key"><b>${vids.length}</b><span>videos imported</span></div>
        <div class="kpi"><b>${vids.filter(v => !v.segmentCount).length}</b><span>awaiting transcript processing</span></div>
        <div class="kpi"><b>${vids.filter(v => !v.status.captionsOnYouTube.length).length}</b><span>with no caption track on YouTube</span></div>
        <div class="kpi"><b>${drafts.filter(d => d.quiz && d.quiz.length).length}</b><span>quizzes awaiting approval</span></div>
        <div class="kpi"><b>${refsPending}</b><span>legal references awaiting verification</span></div>
        <div class="kpi"><b>${Object.keys(zero).length}</b><span>searches with no result</span></div>
      </div>
      <div class="cols">
        <section><h2>Subject-wise video count</h2><div class="bars">${T.CATEGORIES.map(c => '<div class="bar"><a href="#topic-' + c.id + '">' + esc(c.label) + '</a><i style="width:' + ((counts[c.id] || 0) / maxC * 100) + '%"></i><span>' + (counts[c.id] || 0) + '</span></div>').join('')}</div></section>
        <section>
          <h2>Most searched</h2>${topQ.length ? '<div class="bars">' + topQ.map(([q, n]) => '<div class="bar"><span>' + esc(q) + '</span><i class="y" style="width:' + (n / topQ[0][1] * 100) + '%"></i><span>' + n + '</span></div>').join('') + '</div>' : '<p class="note">No searches recorded yet.</p>'}
          <h2>Searches returning no results</h2>${zeroQ.length ? '<ul>' + zeroQ.map(([q, n]) => '<li>' + esc(q) + ' <span class="note">×' + n + '</span></li>').join('') + '</ul>' : '<p class="note">None recorded yet.</p>'}
          <h2>Most searched subjects</h2>${Object.keys(subj).length ? '<ul>' + Object.entries(subj).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([id, n]) => '<li>' + esc(catLabel(id)) + ' <span class="note">×' + n + '</span></li>').join('') + '</ul>' : '<p class="note">None recorded yet.</p>'}
          <h2>Most attempted quizzes</h2>${qz.length ? '<ul>' + qz.map(([id, n]) => '<li>' + esc((byId.get(id) || {}).title || id) + ' <span class="note">×' + n + '</span></li>').join('') + '</ul>' : '<p class="note">None yet.</p>'}
          <h2>Frequently asked questions</h2>${log.asks.length ? '<ul>' + log.asks.slice(-8).reverse().map(a => '<li>' + esc(a.q) + '</li>').join('') + '</ul>' : '<p class="note">None yet.</p>'}
        </section>
      </div>
      <h2>Topics that may need a new or updated lecture</h2>
      <p class="note">Subjects with no lecture as main topic, or none in the last 12 months, ordered by how often viewers searched for them.</p>
      <div class="scroll"><table class="stack"><thead><tr><th>Subject</th><th>Latest main lecture</th><th>Searches</th></tr></thead><tbody>${needs.map(x => '<tr><td>' + esc(x.c.label) + '</td><td>' + (x.last ? fmtDate(x.last) : 'None') + '</td><td>' + x.demand + '</td></tr>').join('')}</tbody></table></div>
      <h2>Suggested new subjects (awaiting approval)</h2>
      <p class="note">Found in titles/descriptions but not in the approved list. Approve by adding them to <code>web/js/taxonomy.js</code> (CATEGORIES).</p>
      <div class="tries">${Object.entries(sugg).sort((a, b) => b[1] - a[1]).map(([id, n]) => '<span class="chip">' + esc(catLabel(id)) + ' <small>' + n + ' videos</small></span>').join('')}</div>
      <h2>Review queue</h2>
      ${drafts.length ? drafts.map(d => '<details><summary>' + esc((byId.get(d.videoId) || {}).title || d.videoId) + ' — ' + (d.quiz || []).length + ' MCQs, notes, summary</summary><p class="note">' + esc(d.basisNote || '') + '</p><p><a href="' + pageHash(d.videoId) + '">Open learning page</a></p><p class="note">To approve: set <code>"status": "approved"</code>, <code>reviewedBy</code> and <code>reviewedAt</code> in <code>data/enrichment/' + esc(d.videoId) + '.json</code>, then rebuild. Or use the Supabase admin table.</p></details>').join('') : '<p class="note">Nothing waiting.</p>'}
      <h2>Import an authorised transcript</h2>
      <p class="note">Download the caption file from YouTube Studio (Subtitles → ⋮ → Download, .srt or .vtt) or let the pipeline fetch it with DGST's YouTube login. Load it here to preview search with timestamps on this device; the pipeline publishes it for everyone.</p>
      <div class="ctrl"><label class="sr" for="trVid">Video</label><select id="trVid" style="max-width:100%">${[...vids].sort((a, b) => b.publishDate.localeCompare(a.publishDate)).map(v => '<option value="' + esc(v.id) + '">' + esc(fmtDate(v.publishDate) + ' — ' + v.title.slice(0, 80)) + '</option>').join('')}</select><input type="file" id="trFile" accept=".srt,.vtt,.sbv,.txt"></div>
      <p id="trMsg" class="note"></p>
      <h2>YouTube text for a video</h2>
      <p class="note">Copy-ready text. Nothing is posted to YouTube from here. Bulk updates run only through <code>pipeline/update-descriptions.mjs --apply</code>, which saves a backup of every original description first.</p>
      <div class="ctrl"><label class="sr" for="ytVid">Video</label><select id="ytVid" style="max-width:100%">${[...vids].sort((a, b) => b.publishDate.localeCompare(a.publishDate)).map(v => '<option value="' + esc(v.id) + '">' + esc(fmtDate(v.publishDate) + ' — ' + v.title.slice(0, 80)) + '</option>').join('')}</select></div>
      <div id="ytOut"></div>
      <div class="actions"><button class="btn alt sm" id="bulk">Copy description blocks for all videos (JSON)</button><button class="btn alt sm" id="plSug">Show playlist suggestions</button></div>
      <div id="plOut"></div>
      <h2>Estimated AI processing cost</h2><p class="note"><b>Paid AI is switched off. The library costs nothing as set up.</b> This estimate matters only if DGST later turns on ENABLE_PAID_AI.</p>
      <p class="note">Assumptions you can change: spoken English ≈ <input class="input" id="tEn" type="number" value="200" style="width:90px"> tokens per minute, Hindi auto-captions ≈ <input class="input" id="tHi" type="number" value="450" style="width:90px"> tokens per minute, and <input class="input" id="tOut" type="number" value="6000" style="width:100px"> output tokens per video (summary, notes, chapters, quiz, references). Prices: Anthropic list prices as of Nov 2026 (USD per million tokens).</p>
      <div class="ctrl"><select id="model">${Object.entries(PRICES).map(([k, p]) => '<option value="' + k + '">' + p[2] + ' ($' + p[0] + ' in / $' + p[1] + ' out)</option>').join('')}</select><label><input type="checkbox" id="batch" checked> Batch processing (50% off)</label></div>
      <div id="costOut"></div>`;
    // transcript import
    $('#trFile').addEventListener('change', async ev => {
      const f = ev.target.files[0]; if (!f) return;
      const id = $('#trVid').value, txt = await f.text();
      const cues = CAP.parse(txt), segs = CAP.segments(cues, 30);
      if (!segs.length) { $('#trMsg').textContent = 'No timed captions found in that file.'; return; }
      const ok = store.set('tr.' + id, segs);
      const list = store.get('localTr', []); if (!list.includes(id)) list.push(id); store.set('localTr', list);
      $('#trMsg').innerHTML = ok ? esc(cues.length + ' captions → ' + segs.length + ' searchable parts saved on this device. ') + '<a href="' + pageHash(id) + '">Open the lecture</a>. Reload the page to include it in channel search.' : 'This browser refused to store the file (storage full or blocked).';
    });
    const ytText = id => {
      const v = byId.get(id), e = ENR[id];
      const cats = v.categories.filter(c => c.coverage === 'main' && c.id !== 'svsir').map(c => catLabel(c.id));
      const block = '────────\n📚 DGST Smart Library – search every DGST lecture by topic, section or judgment:\n' + (siteBase() || '(your-site-address)/') + '\n▶ Learning page for this lecture (chapters, notes, quiz): ' + learnLink(id) + (cats.length ? '\nTopics: ' + cats.join(' · ') : '');
      const chapters = e && e.status === 'approved' && e.chapters && e.chapters.length >= 3 ? e.chapters.map(c => fmtT(c.t) + ' ' + c.title).join('\n') : '';
      const pinned = 'Find the exact minute where each point is discussed, plus notes and a quiz: ' + learnLink(id);
      return { v, block, chapters, pinned, proposed: (v.description ? v.description + '\n\n' : '') + block };
    };
    const showYt = () => {
      const r = ytText($('#ytVid').value);
      $('#ytOut').innerHTML = '<div class="cols"><div><h3>Block to add at the end of the description</h3><textarea readonly id="ytBlock">' + esc(r.block) + '</textarea><button class="btn sm" data-copy="ytBlock">Copy</button></div><div><h3>Pinned comment</h3><textarea readonly id="ytPin">' + esc(r.pinned) + '</textarea><button class="btn sm" data-copy="ytPin">Copy</button><h3 style="margin-top:12px">Chapters</h3>' + (r.chapters ? '<textarea readonly id="ytCh">' + esc(r.chapters) + '</textarea><button class="btn sm" data-copy="ytCh">Copy</button>' : '<p class="note">Available after the transcript is processed and chapters are approved (YouTube needs at least 3, starting at 0:00).</p>') + '</div></div>' + (r.v.descriptionTruncated ? '<p class="note">The original description is longer than this prototype stores; the pipeline reads the full text before appending.</p>' : '');
      $('#ytOut').querySelectorAll('[data-copy]').forEach(b => b.addEventListener('click', () => copy(document.getElementById(b.dataset.copy).value)));
    };
    $('#ytVid').addEventListener('change', showYt); showYt();
    $('#bulk').addEventListener('click', () => copy(JSON.stringify(vids.map(v => ({ videoId: v.id, append: ytText(v.id).block })), null, 1)));
    $('#plSug').addEventListener('click', () => {
      const have = new Set(LIB.playlists.map(p => p.title.toLowerCase()));
      const rows = T.CATEGORIES.map(c => ({ c, vids: vids.filter(v => v.categories.some(k => k.id === c.id && k.coverage === 'main')) })).filter(x => x.vids.length >= 3 && !have.has(x.c.label.toLowerCase()));
      $('#plOut').innerHTML = '<p class="note">Subjects with 3 or more main-topic videos and no playlist of that name on the channel.</p>' + rows.map(x => '<details><summary>' + esc(x.c.label) + ' — ' + x.vids.length + ' videos</summary><ol>' + x.vids.sort((a, b) => a.publishDate.localeCompare(b.publishDate)).map(v => '<li>' + esc(v.title) + '</li>').join('') + '</ol></details>').join('');
    });
    const cost = () => {
      const [pi, po, name] = PRICES[$('#model').value];
      const f = $('#batch').checked ? 0.5 : 1;
      const tin = enMin * Number($('#tEn').value) + hiMin * Number($('#tHi').value);
      const tout = capVids.length * Number($('#tOut').value);
      const usd = (tin * pi + tout * po) / 1e6 * f;
      const perHour = ((60 * Number($('#tHi').value)) * pi + Number($('#tOut').value) * po) / 1e6 * f;
      $('#costOut').innerHTML = '<div class="kpis"><div class="kpi key"><b>$' + usd.toFixed(2) + '</b><span>one-time: process all ' + capVids.length + ' captioned videos with ' + esc(name) + '</span></div><div class="kpi"><b>' + Math.round(tin / 1000).toLocaleString() + 'k</b><span>input tokens (' + Math.round(enMin + hiMin) + ' minutes)</span></div><div class="kpi"><b>$' + perHour.toFixed(3) + '</b><span>per new 1-hour Hindi lecture</span></div></div><p class="note">An estimate, not a quote. Each video is processed once; results are stored and never regenerated unless the transcript changes.</p>';
    };
    ['#model', '#batch', '#tEn', '#tHi', '#tOut'].forEach(s => $(s).addEventListener('input', cost)); cost();
  }

  // ---------- router ----------
  // Returning visitors: if a newer version of the site has been published, reload once so they
  // get the new design without a hard refresh (GitHub Pages lets browsers keep the page for 10 minutes).
  (async () => {
    try {
      const mine = ((document.querySelector('script[src*="app.js?v="]') || {}).src || '').match(/v=(\d+)/);
      const html = await fetch(location.pathname + '?_=' + Date.now(), { cache: 'no-store' }).then(r => r.text());
      const live = html.match(/app\.js\?v=(\d+)/);
      if (mine && live && live[1] !== mine[1] && sessionStorage.getItem('dgstReloaded') !== live[1]) {
        sessionStorage.setItem('dgstReloaded', live[1]); location.reload();
      }
    } catch (e) { /* offline or blocked: keep the current version */ }
  })();
  const fs = document.getElementById('footShare');
  if (fs) fs.addEventListener('click', e => { e.preventDefault(); shareAny('DGST Knowledge Library – every DGST lecture, judgment and Moot Tribunal, searchable and free', pageLink('')); });
  function route() {
    const h = location.hash.replace(/^#/, '');
    window.scrollTo(0, 0);
    S.ctxCat = '';
    document.title = 'DGST Knowledge Library | Delhi GST Professionals – GST lectures, judgments & Moot Tribunal';
    document.body.classList.toggle('home', !h || h === 'home' || !/^(search|lectures|topics|speakers|mine|help|status|admin|topic-|speaker-|watch-)/.test(h));
    if (!h || h === 'home') return viewHome();
    if (h === 'search') return viewSearch();
    if (h === 'lectures') return viewLectures();
    if (h === 'topics') return viewTopics();
    if (h === 'speakers') return viewSpeakers();
    if (h === 'mine') return viewMine();
    if (h === 'help') return viewHelp();
    if (h === 'status') return viewStatus();
    if (h === 'admin') return C.showAdmin === false ? viewHome() : viewAdmin();
    let m;
    if ((m = h.match(/^topic-([a-z]+)$/))) return viewTopic(m[1]);
    if ((m = h.match(/^speaker-([a-z-]+)$/))) return viewSpeaker(m[1]);
    if ((m = h.match(/^watch-([0-9a-f]+?)(?:-t(\d+))?$/))) return viewWatch(unhex(m[1]), Number(m[2] || 0), S.tab);
    viewHome();
  }

  // ---------- start ----------
  document.addEventListener('click', ev => {
    const b = ev.target.closest('[data-q]'); if (b) { ev.preventDefault(); go(b.dataset.q); return; }
    const a = ev.target.closest('a[data-tab]'); if (a) S.tab = a.dataset.tab; else if (ev.target.closest('a')) S.tab = null;
  });
  $('#topSearch').addEventListener('submit', ev => { ev.preventDefault(); go($('#q').value); });
  window.addEventListener('hashchange', route);
  document.addEventListener('error', ev => { const im = ev.target; if (im.tagName !== 'IMG' || !/i\.ytimg\.com/.test(im.src)) return; if (!/mqdefault/.test(im.src)) im.src = im.src.replace(/\w+default\.jpg$/, 'mqdefault.jpg'); else im.style.visibility = 'hidden'; }, true);
  if (C.showAdmin === false) { const al = $('#adminLink'); if (al) al.remove(); }
  load().then(() => {
    // permanent links: ?v=VIDEO_ID&t=SECONDS and ?q=search
    const p = new URLSearchParams(location.search);
    if (p.get('v') && !location.hash) { location.hash = pageHash(p.get('v'), Number(p.get('t') || 0)).slice(1); return; }
    if (p.get('q') && !location.hash) { S.q = p.get('q'); $('#q').value = S.q; location.hash = '#search'; return; }
    if (location.hash === '#search') location.hash = '#home';
    route();
  }).catch(err => { main.innerHTML = '<div class="empty"><h3>The library data could not be loaded.</h3><p class="note">' + esc(err.message) + '</p></div>'; });
}
