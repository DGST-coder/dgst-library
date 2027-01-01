/*
 * DGST Smart Video & Knowledge Library - shared taxonomy.
 * Used by the web app (browser) and by the pipeline (Node).
 *
 * Everything here is a RULE, not data: categories are assigned only when
 * one of these patterns actually occurs in the video's own title,
 * description, playlist name or (once imported) authorised transcript.
 * Nothing is guessed.
 */
(function (g) {
  'use strict';

  // ---------- 1. Search concepts (synonyms, abbreviations, Hindi / Hinglish) ----------
  // Every surface form is matched as a whole phrase on normalised text.
  // When any form is found, the concept token "§id" is added, so ITC,
  // "input tax credit" and "इनपुट टैक्स क्रेडिट" all find each other.
  const CONCEPTS = [
    { id: 'itc', label: 'Input Tax Credit', forms: ['itc', 'input tax credit', 'input credit', 'tax credit', 'इनपुट टैक्स क्रेडिट', 'इनपुट क्रेडिट', 'आईटीसी', 'credit reversal', 'itc reversal', 'blocked credit', 'ineligible credit', 'ineligible credits', 'crredits'] },
    { id: 'rcm', label: 'Reverse Charge Mechanism', forms: ['rcm', 'reverse charge', 'reverse charge mechanism', 'रिवर्स चार्ज', 'self invoice', 'self invoicing', 'self-invoice', 'self-invoicing'] },
    { id: 'isd', label: 'Input Service Distributor', forms: ['isd', 'input service distributor', 'isd credit', 'isd distribution'] },
    { id: 'scn', label: 'Show Cause Notice', forms: ['scn', 'show cause notice', 'show cause', 'show-cause', 'कारण बताओ नोटिस', 'karan batao notice', 'notice'] },
    { id: 'gstat', label: 'GST Appellate Tribunal', forms: ['gstat', 'gst appellate tribunal', 'appellate tribunal', 'gst tribunal', 'gst tribunals', 'tribunal appeal', 'जीएसटी ट्रिब्यूनल', 'ट्रिब्यूनल'] },
    { id: 'ibc', label: 'Insolvency and Bankruptcy Code', forms: ['ibc', 'insolvency and bankruptcy code', 'insolvency', 'bankruptcy', 'दिवाला'] },
    { id: 'appeal', label: 'Appeals', forms: ['appeal', 'appeals', 'appellate', 'अपील', 'pre deposit', 'pre-deposit', 'predeposit'] },
    { id: 'refund', label: 'Refunds', forms: ['refund', 'refunds', 'रिफंड', 'withholding of refund', 'refund withholding'] },
    { id: 'reg', label: 'Registration', forms: ['registration', 'gst registration', 'रजिस्ट्रेशन', 'पंजीकरण', 'rc cancellation', 'cancellation of registration', 'registeration'] },
    { id: 'gstr9', label: 'GSTR-9 / 9C', forms: ['gstr-9', 'gstr 9', 'gstr9', 'gstr-9c', 'gstr 9c', '9c', 'annual return'] },
    { id: 'pos', label: 'Place of Supply', forms: ['place of supply', 'pos', 'intermediary'] },
    { id: 'tos', label: 'Time of Supply', forms: ['time of supply'] },
    { id: 'ewb', label: 'E-Way Bill', forms: ['e-way bill', 'eway bill', 'e way bill', 'ewb'] },
    { id: 'einv', label: 'E-Invoicing', forms: ['e-invoicing', 'einvoicing', 'e invoicing', 'e-invoice', 'einvoice'] },
    { id: 'penalty', label: 'Penalty', forms: ['penalty', 'penalties', 'जुर्माना', 'दंड'] },
    { id: 'interest', label: 'Interest', forms: ['interest', 'ब्याज'] },
    { id: 'arrest', label: 'Arrest and Bail', forms: ['arrest', 'bail', 'गिरफ्तारी', 'जमानत'] },
    { id: 'summons', label: 'Summons', forms: ['summons', 'summon', 'समन'] },
    { id: 'search', label: 'Search and Seizure', forms: ['search and seizure', 'gst search', 'search at', 'seizure', 'seize', 'तलाशी', 'जब्ती'] },
    { id: 'limitation', label: 'Limitation', forms: ['limitation', 'time limit', 'time-barred', 'time barred', 'परिसीमा', 'condonation'] },
    { id: 'judgment', label: 'Judgments', forms: ['judgment', 'judgments', 'judgement', 'judgements', 'ruling', 'rulings', 'case law', 'case laws', 'supreme court', 'high court', 'फैसला', 'निर्णय'] },
    { id: 'sv', label: 'SV Sir (Adv. Sushil Verma)', forms: ['sv sir', 's v sir', 's.v. sir', 'sushil verma', 'sushil k verma', 'sushil k. verma', 'adv sushil verma', 'svsir'] },
    { id: 'it', label: 'Income Tax', forms: ['income tax', 'income-tax', 'आयकर', 'इनकम टैक्स'] },
    { id: 'customs', label: 'Customs', forms: ['customs', 'सीमा शुल्क', 'import classification'] },
    { id: 'vat', label: 'International VAT', forms: ['eu vat', 'gulf vat', 'gcc vat', 'european vat', 'international vat', 'vat'] },
    { id: 'ai', label: 'Artificial Intelligence', forms: ['ai', 'artificial intelligence', 'एआई'] },
    { id: 'moot', label: 'Moot Tribunal', forms: ['moot', 'moot tribunal', 'moot court'] }
  ];

  // ---------- 2. Subject categories (the 33 requested + rule patterns) ----------
  // Patterns are JavaScript regular-expression sources, applied to normalised text.
  const CATEGORIES = [
    { id: 'itc', label: 'Input Tax Credit', rx: ['§itc', 'section 16\\b', '\\b16\\(2\\)', '\\b17\\(5\\)', 'shanti kiran', 'ecom gill', 'safari retreats', 'bharti airtel', 'maruti enterprise', 'bhandari scrap', 'prime metals', 'shaurya alloys', 'non[- ]existent supplier'] },
    { id: 'rcm', label: 'Reverse Charge Mechanism', rx: ['§rcm'] },
    { id: 'isd', label: 'Input Service Distributor', rx: ['§isd', 'rule 39'] },
    { id: 'registration', label: 'GST Registration', rx: ['§reg', 'gst no\\.? required'] },
    { id: 'returns', label: 'GST Returns', rx: ['\\bgstr[- ]?(1|3b|2a|2b|4|5|6|7|8)\\b', 'gst returns?\\b', 'return filing'] },
    { id: 'annual', label: 'Annual Return and Reconciliation', rx: ['§gstr9', 'reconciliation'] },
    { id: 'ewaybill', label: 'E-Way Bills', rx: ['§ewb'] },
    { id: 'einvoice', label: 'E-Invoicing', rx: ['§einv'] },
    { id: 'refunds', label: 'GST Refunds', rx: ['§refund', 'section 54\\b', '\\b54\\(11\\)'] },
    { id: 'exim', label: 'Export and Import', rx: ['\\bexports?\\b', '\\bimports?\\b', '\\bimported\\b', 'high sea', 'bill to ship', 'zero[- ]rated', 'import of services', 'export of services'] },
    { id: 'pos', label: 'Place of Supply', rx: ['place of supply', 'intermediary', 'section 2\\(13\\)'] },
    { id: 'valuation', label: 'Valuation', rx: ['valuation', 'section 15\\b', 'transaction value', 'pure agent', 'credit notes?\\b', 'section 34\\b'] },
    { id: 'tos', label: 'Time of Supply', rx: ['§tos'] },
    { id: 'audit', label: 'GST Audit', rx: ['basics of audit', 'gst audit', 'during audit', '\\baudit\\b'] },
    { id: 'notices', label: 'GST Notices', rx: ['§scn', 'section 73\\b', 'section 74\\b', 'section 74a\\b', '\\b74a\\b', 'sections? 73', 'faceless', 'section 169', 'mode of service', 'demand'] },
    { id: 'assessment', label: 'Assessment', rx: ['assessments?\\b', 'faceless', 'scrutiny', '\\b74a\\b'] },
    { id: 'search', label: 'Search and Seizure', rx: ['§search', 'section 67\\b'] },
    { id: 'summons', label: 'Summons', rx: ['§summons', 'section 70\\b'] },
    { id: 'arrest', label: 'Arrest and Bail', rx: ['§arrest', 'section 69\\b', 'section 132\\b'] },
    { id: 'appeals', label: 'Appeals', rx: ['§appeal', 'section 107\\b', 'condonation'] },
    { id: 'gstat', label: 'GST Appellate Tribunal', rx: ['§gstat', 'section 112\\b', 'appellate authority (&|and) tribunal'], minDesc: 1 },
    { id: 'limitation', label: 'Limitation and Condonation of Delay', rx: ['condon(e|ed|ation)\\b', 'limitation', 'time[- ]barred', 'delay in filing', 'section 107\\(4\\)'] },
    { id: 'litigation', label: 'Litigation and Drafting', rx: ['litigation', 'drafting', 'draft an appeal', 'jurisdiction', 'natural justice', 'litigation strategy', '\\bwrits?\\b'] },
    { id: 'penalty', label: 'Interest and Penalty', rx: ['§penalty', 'interest (on|under|liability|u/s)', 'section 50\\b', 'section 122\\b', 'section 125\\b', 'late fee'] },
    { id: 'judgments', label: 'Judicial Pronouncements', rx: ['§judgment', '\\bhc\\b', 'case discussed', 'safari retreats', 'bharti airtel', ' v\\. ', ' vs?\\.? (the )?(commissioner|union|state|uoi|assistant|deputy|joint|additional|principal|sales tax|cce|cit|dcit)'] },
    { id: 'constitutional', label: 'Constitutional Law', rx: ['constitution', 'constitutional', 'article \\d+', 'delegated legislation', 'rules? (cannot )?override'] },
    { id: 'ibc', label: 'IBC', rx: ['§ibc'] },
    { id: 'incometax', label: 'Income Tax', rx: ['§it', 'house property', 'digital assets', 'residential status', 'rental income'] },
    { id: 'customs', label: 'Customs', rx: ['§customs', 'bill of entry', 'section 230'] },
    { id: 'intlvat', label: 'International VAT', rx: ['§vat'] },
    { id: 'labour', label: 'Labour Codes', rx: ['labour code', 'labour laws?', 'code on wages', 'social security code', 'industrial relations'] },
    { id: 'workscontract', label: 'Works Contract', rx: ['works? contract'] },
    { id: 'supply', label: 'Supply and Levy', rx: ['composite and mixed supply', 'scope of supply', 'section 7\\b', 'section 9\\b', 'job work'] },
    { id: 'events', label: 'DGST Events and Conferences', rx: ['mega conference', 'mega gst conference', 'th session', 'opening remarks', 'tribute', 'flood relief'] },
    { id: 'invitations', label: 'Invitations to DGST Events', rx: ['invitation', 'opportunity to speak', 'mega (gst )?conference (january )?2027', 'book (your )?seats? (now|today)'] },
    { id: 'appreciation', label: 'Voices of Appreciation', rx: ['appreciation by', 'message by', 'recogni[sz]ed by', 'chief guest', 'felicitat\\w*'] },
    { id: 'ai', label: 'Artificial Intelligence', rx: ['§ai'] },
    { id: 'profdev', label: 'Professional Development', rx: ['professional success', 'career', 'techniques of learning', 'ways to read law', 'learning the law', 'younger minds', 'role of a teacher', 'wisdom from', 'knowledge can do wonders', 'read law'] },
    { id: 'moot', label: 'Moot Tribunal', rx: ['§moot'], minDesc: 1 },
    { id: 'live', label: 'Live Sessions', rx: ['dgst live', 'session live'] },
    { id: 'others', label: 'Others', rx: [] },
    { id: 'series', label: 'DGST Series', rx: ['dgst series'] },
    { id: 'svsir', label: "SV Sir's Sessions", rx: [] } // assigned from detected speaker, not from text
  ];

  // Topics noticed in the channel that are NOT in the approved list.
  // Shown in the admin dashboard as "suggested - awaiting approval".
  const SUGGESTED_CATEGORIES = [
    { id: 'creditnotes', label: 'Credit Notes', rx: ['credit notes?\\b'] },
    { id: 'msme', label: 'MSME', rx: ['\\bmsme\\b'] },
    { id: 'classification', label: 'Classification', rx: ['classification'] },
    { id: 'composition', label: 'Composition Scheme', rx: ['composition scheme'] },
    { id: 'council', label: 'GST Council Updates', rx: ['gst council', 'gstcouncil'] }
  ];

  // ---------- 3. Speakers ----------
  // Chief guests and dignitaries who only praise or greet DGST (e.g. Shri Praveen Khandelwal, MP;
  // Adv. H.C. Bhatia; Delhi GST Asst. Commissioner Mr. Dinesh Gondiyal)
  // are not speakers and are deliberately not listed here (DGST decision, 21 Dec 2026).
  // A name is recorded only if it is written in the video's own title or description.
  const SPEAKERS = [
    { id: 'sushil-verma', name: 'Adv. Sushil Verma (SV Sir)', rx: ['§sv', '\\bby sv\\b', '\\bwith sv\\b', '\\bsv[- ]interplay', '\\bsv (explains|discusses)\\b', 'my take - by sv'] },
    { id: 'narender-ahuja', name: 'Adv. Narender Ahuja', rx: ['narender ahuja'] },
    { id: 'rakesh-kumar', name: 'Rakesh Kumar', rx: ['rakesh kumar'] },
    { id: 'rk-khurana', name: 'Adv. R.K. Khurana', rx: ['r\\.? ?k\\.? khurana'] },
    { id: 'pk-gambhir', name: 'Adv. P K Gambhir', rx: ['p\\.? ?k\\.? gambhir'] },
    { id: 'rakesh-garg', name: 'CA Rakesh Garg', rx: ['rakesh garg'] },
    { id: 'renu-sharma', name: 'CA Renu Sharma', rx: ['renu sharma'] },
    { id: 'rashmi-jain', name: 'CA Rashmi Jain', rx: ['rashmi jain'] },
    { id: 'ankit-mittal', name: 'CA Ankit Mittal', rx: ['ankit mittal'] },
    { id: 'akash-srivatsan', name: 'CA Akash Srivatsan', rx: ['akash srivatsan'] },
    { id: 'ak-babbar', name: 'Adv. A K Babbar', rx: ['a\\.? ?k\\.? babbar'] },
    { id: 'neetika-khanna', name: 'Adv. Neetika Khanna', rx: ['neetika khanna'] },
    { id: 'bb-dewan', name: 'Adv. B B Dewan', rx: ['b\\.? ?b\\.? dewan'] },
    { id: 'himanshu', name: 'Adv. Himanshu', rx: ['adv\\.? himanshu'] },
    { id: 'mayank-ahuja', name: 'CA Mayank Ahuja', rx: ['mayank ahuja'] },
    { id: 'rajmani-jindal', name: 'Adv. Rajmani Jindal', rx: ['rajmani jindal'] },
    { id: 'ck-gupta', name: 'CA C K Gupta', rx: ['c\\.? ?k\\.? gupta'] },
    { id: 'yugal-goyal', name: 'CA Yugal Goyal', rx: ['yugal goyal'] },
    { id: 'kp-singh', name: 'CA K P Singh', rx: ['k\\.? ?p\\.? singh'] },
    { id: 'kumar-jee-bhat', name: 'Adv. Kumar Jee Bhat', rx: ['kumar j(ee|i) bhat'] },
    { id: 'arpita-aggarwal', name: 'Adv. Arpita Aggarwal', rx: ['arpita aggarwal'] },

  ];

  // Words ignored in natural-language queries ("show all videos on ITC").
  const STOPWORDS = new Set(('a an and are as at be by can did do does explain explained explains find for from give how i in is it lecture lectures me my of on or please related relating session sessions show the to video videos what when where which who with discussion discussions about all any talk talks regarding ' +
    'gst implications under law laws act regarding kindly tell explain kya kaise hai ka ki ke ko mein me par se wala wali batao dikhao chahiye').split(' '));

  // ---------- helpers ----------
  function normalise(text) {
    return String(text || '')
      .toLowerCase()
      .replace(/[’‘`]/g, "'")
      .replace(/[“”]/g, '"')
      .replace(/\bu\/s\.?\s*/g, 'section ')
      .replace(/\bsec\.?\s+(?=\d)/g, 'section ')
      .replace(/\bsections\s+(?=\d)/g, 'section ')
      .replace(/धारा\s*/g, 'section ')
      .replace(/(\d)\s+\(/g, '$1(')         // "16 (2)" -> "16(2)"
      .replace(/\)\s+\(/g, ')(')            // "(2) (c)" -> "(2)(c)"
      .replace(/\(\s+/g, '(').replace(/\s+\)/g, ')')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function escapeRx(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  // Pre-compile concept matchers. Word boundaries that also work for Devanagari.
  const B = '(^|[^a-z0-9\\u0900-\\u097f])';
  const E = '(?=$|[^a-z0-9\\u0900-\\u097f])';
  const conceptRx = CONCEPTS.map(c => ({ id: c.id, rx: new RegExp(B + '(' + c.forms.map(escapeRx).join('|') + ')' + E, 'i') }));

  function conceptsIn(normText) {
    const out = [];
    for (const c of conceptRx) if (c.rx.test(normText)) out.push(c.id);
    return out;
  }

  // Normalised text plus concept tokens, used for classification.
  function tag(text) {
    const n = normalise(text);
    const cs = conceptsIn(n);
    return n + ' ' + cs.map(c => '§' + c).join(' ');
  }

  // "§it" must not match "§itc": concept tokens always end at a word boundary
  function compile(list) { return list.map(x => ({ ...x, re: x.rx.map(r => new RegExp(r.replace(/§(\w+)/g, '§$1(?![a-z0-9])'), 'i')) })); }
  const CAT_C = compile(CATEGORIES), SUG_C = compile(SUGGESTED_CATEGORIES), SPK_C = compile(SPEAKERS);

  function matchList(compiled, tagged) {
    const hits = [];
    for (const x of compiled) {
      const m = x.re.find(re => re.test(tagged));
      if (m) hits.push({ id: x.id, rule: m.source });
    }
    return hits;
  }

  function tokenize(normText) {
    // keeps section-style tokens like 16(2)(c), 74a, gstr-9 together
    const raw = normText.match(/[a-z0-9\u0900-\u097f]+(?:[-()][a-z0-9\u0900-\u097f]+\)?)*\)?|§[a-z0-9]+/g) || [];
    const out = [];
    for (let t of raw) {
      t = t.replace(/^\(+/, '');
      if (!t) continue;
      out.push(t);
      // also index the parts of a compound token: 16(2)(c) -> 16, 16(2)
      if (/[()]/.test(t)) {
        const base = t.split('(')[0];
        if (base) out.push(base);
        const m = t.match(/^(\w+\(\w+\))/);
        if (m && m[1] !== t) out.push(m[1]);
      }
      if (t.includes('-') && !t.startsWith('§')) out.push(...t.split('-').filter(Boolean));
    }
    return out;
  }

  const api = {
    CONCEPTS, CATEGORIES, SUGGESTED_CATEGORIES, SPEAKERS, STOPWORDS,
    normalise, conceptsIn, tag, tokenize,
    categoriesFor: tagged => matchList(CAT_C, tagged),
    // how many times a subject's rules match in a text (used to tell a real discussion from a passing mention)
    categoryCount: (id, tagged) => { const c = CAT_C.find(x => x.id === id); if (!c) return 0; let n = 0; for (const re of c.re) n += (tagged.match(new RegExp(re.source, 'gi')) || []).length; return n; },
    suggestedFor: tagged => matchList(SUG_C, tagged),
    speakersFor: tagged => matchList(SPK_C, tagged),
    categoryById: id => CATEGORIES.find(c => c.id === id) || SUGGESTED_CATEGORIES.find(c => c.id === id),
    speakerById: id => SPEAKERS.find(s => s.id === id)
  };
  g.DGST = g.DGST || {};
  g.DGST.taxonomy = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
