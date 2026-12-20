// Prepares DRAFT learning material from an authorised transcript with Claude:
// summary, notes, chapters, MCQs, practical questions, legal references, FAQs.
// Everything is saved with status "draft" and appears publicly only after DGST approves it.
//
//   node enrich.mjs --limit 10            process up to 10 videos now
//   node enrich.mjs --batch --limit 200   use the Message Batches API (50% cheaper, results within 24h)
//   node enrich.mjs --dry-run             show what would be processed and the estimated cost
//
// Cost control: a video is processed once. It is processed again only if its transcript changes
// (content hash) or --force is given. Model: DGST_MODEL (default claude-opus-5-5).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import Anthropic from '@anthropic-ai/sdk';
import { jsonSchemaOutputFormat } from '@anthropic-ai/sdk/helpers/json-schema';
import { createRequire } from 'node:module';
import { root, env, readJSON, writeJSON, flag, opt } from './lib/env.mjs';
const require = createRequire(import.meta.url);
const T = require('../web/js/taxonomy.js');

const MODEL = env('DGST_MODEL', 'claude-opus-5-5');
// USD per million tokens (Anthropic list prices, Nov 2026). Update if prices change.
const PRICE = { 'claude-opus-5-5': [4, 20], 'claude-sonnet-5-5': [2, 10], 'claude-haiku-5-5': [0.10, 0.50] };
const videos = readJSON('data/raw/videos.json', []);
const fmt = s => { s = Math.floor(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
const norm = s => T.normalise(s).replace(/[^a-z0-9\u0900-\u097f]+/g, ' ').trim();

const SCHEMA = {
  type: 'object', additionalProperties: false,
  required: ['summary', 'notes', 'chapters', 'topics', 'speakers', 'quiz', 'practical', 'references', 'faqs'],
  properties: {
    summary: { type: 'string', description: '3-5 sentences in plain professional English.' },
    notes: { type: 'string', description: 'Structured lecture notes in English, numbered points, each ending with [mm:ss].' },
    chapters: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['t', 'title'], properties: { t: { type: 'integer' }, title: { type: 'string' } } } },
    topics: { type: 'array', items: { type: 'string', enum: T.CATEGORIES.map(c => c.id).concat(T.SUGGESTED_CATEGORIES.map(c => c.id)) } },
    speakers: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['name', 't', 'quote'], properties: { name: { type: 'string' }, t: { type: 'integer' }, quote: { type: 'string' } } } },
    quiz: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['q', 'options', 'answer', 'explanation', 't'], properties: { q: { type: 'string' }, options: { type: 'array', items: { type: 'string' } }, answer: { type: 'integer' }, explanation: { type: 'string' }, t: { type: 'integer' } } } },
    practical: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['q', 'hint', 't'], properties: { q: { type: 'string' }, hint: { type: 'string' }, t: { type: 'integer' } } } },
    references: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['type', 'text', 't', 'quote'], properties: { type: { type: 'string', enum: ['section', 'rule', 'notification', 'circular', 'case', 'other'] }, text: { type: 'string' }, t: { type: 'integer' }, quote: { type: 'string' } } } },
    faqs: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['q', 't'], properties: { q: { type: 'string' }, t: { type: 'integer' } } } }
  }
};

const SYSTEM = `You prepare study material for Delhi GST Professionals (DGST) from the transcript of one of their recorded lectures.
Rules:
- Use only what is said in the transcript. Do not add law, judgments, dates or facts from your own knowledge, even if you believe them to be correct.
- Each transcript line starts with [mm:ss|SECONDS]. Every "t" you return must be the SECONDS value of the line that supports the item.
- The transcript may be auto-generated Hindi, Hinglish or English with recognition errors. Write all output in clear professional English. Where a word is unclear, leave it out rather than guess.
- references: list every section, rule, notification, circular or case the speaker mentions. "text" is the reference as the speaker states it; "quote" is the exact words from that transcript line (copy them, do not translate).
- speakers: include a person only if the transcript itself introduces them or they introduce themselves by name; give the line and quote. Otherwise return an empty list.
- chapters: 5 to 15 chapters for long lectures, fewer for short ones, the first at the start of the talk.
- quiz: 5 to 10 multiple-choice questions with 4 options, exactly one correct ("answer" is its 0-based index), testing points actually made in the lecture.
- practical: 2 to 4 practice questions a professional could face, answerable from the lecture.
- faqs: questions the lecture answers, phrased as a viewer would ask them.
- topics: choose from the allowed list only.`;

function transcriptText(segs) { return segs.map(s => `[${fmt(s.t)}|${s.t}] ${s.text}`).join('\n'); }

function validate(out, segs, seconds) {
  const times = segs.map(s => s.t);
  const snap = t => { if (typeof t !== 'number' || t < 0 || t > seconds + 5) return null; let best = times[0]; for (const x of times) if (x <= t) best = x; return best; };
  const full = norm(segs.map(s => s.text).join(' '));
  const issues = [];
  out.chapters = out.chapters.map(c => ({ ...c, t: snap(c.t) })).filter(c => c.t != null).sort((a, b) => a.t - b.t);
  if (out.chapters.length && out.chapters[0].t !== 0) out.chapters[0].t = 0;
  out.quiz = out.quiz.filter(q => q.options.length >= 2 && q.answer >= 0 && q.answer < q.options.length).map(q => ({ ...q, t: snap(q.t) }));
  out.practical = out.practical.map(p => ({ ...p, t: snap(p.t) }));
  out.faqs = out.faqs.map(f => ({ ...f, t: snap(f.t) }));
  out.references = out.references.map(r => {
    const found = r.quote && full.includes(norm(r.quote));
    if (!found) issues.push('Reference quote not found in transcript: ' + r.text);
    return { ...r, t: snap(r.t), quoteFound: !!found, status: 'unverified' };
  });
  out.speakers = out.speakers.filter(s => s.quote && full.includes(norm(s.quote)));
  return issues;
}

function request(v, segs) {
  return {
    model: MODEL,
    max_tokens: 16000,
    system: SYSTEM,
    output_config: { effort: 'medium', format: jsonSchemaOutputFormat(SCHEMA) },
    messages: [{ role: 'user', content: `Lecture: ${v.title}\nPublished: ${v.publishDate}\nDuration: ${fmt(v.seconds)}\n\nTranscript:\n${transcriptText(segs)}` }]
  };
}

function record(v, tr, hash, out, usage) {
  const issues = validate(out, tr.segments, v.seconds);
  const [pi, po] = PRICE[MODEL] || [0, 0];
  const usd = usage ? ((usage.input_tokens || 0) * pi + (usage.output_tokens || 0) * po) / 1e6 * (flag('batch') ? 0.5 : 1) : 0;
  writeJSON('data/enrichment/' + v.id + '.json', {
    videoId: v.id, status: 'draft', basis: 'transcript', transcriptHash: hash,
    basisNote: 'AI draft prepared from the authorised transcript (' + (tr.trackKind || 'captions') + ', ' + (tr.lang || '') + '). Check every point against the lecture before approving.',
    generatedBy: MODEL, generatedAt: new Date().toISOString(), issues,
    summary: out.summary, notes: out.notes, chapters: out.chapters, topics: out.topics, speakersDetected: out.speakers,
    quiz: out.quiz, practical: out.practical, references: [], referencesFound: out.references, faqs: out.faqs,
    legalUpdate: null, reviewedBy: null, reviewedAt: null, usage, usd
  });
  const costs = readJSON('data/reports/ai-costs.json', []);
  costs.push({ at: new Date().toISOString(), videoId: v.id, model: MODEL, usage, usd });
  writeJSON('data/reports/ai-costs.json', costs);
  console.log(`Draft saved: ${v.id} (${out.quiz.length} MCQs, ${out.chapters.length} chapters, $${usd.toFixed(3)})${issues.length ? ' - ' + issues.length + ' issue(s) flagged' : ''}`);
}

// ---- choose what to process ----
const todo = [];
for (const v of videos) {
  const f = path.join(root, 'data', 'transcripts', v.id + '.json');
  if (!fs.existsSync(f)) continue;
  const tr = JSON.parse(fs.readFileSync(f, 'utf8'));
  const hash = crypto.createHash('sha256').update(JSON.stringify(tr.segments)).digest('hex').slice(0, 16);
  const prev = readJSON('data/enrichment/' + v.id + '.json', null);
  if (prev && prev.transcriptHash === hash && !flag('force')) continue;
  if (prev && prev.status === 'approved' && !flag('force')) continue; // never overwrite approved material
  todo.push({ v, tr, hash });
}
const limit = Number(opt('limit', 10));
const batch = todo.slice(0, limit);
const estIn = batch.reduce((a, x) => a + transcriptText(x.tr.segments).length / 2.5, 0); // rough: ~2.5 chars per token (Hindi uses more tokens)
const [pi, po] = PRICE[MODEL] || [0, 0];
console.log(`${todo.length} video(s) need processing; this run: ${batch.length}. Rough estimate: ${Math.round(estIn / 1000)}k input tokens, ~$${((estIn * pi + batch.length * 6000 * po) / 1e6 * (flag('batch') ? 0.5 : 1)).toFixed(2)} with ${MODEL}.`);
if (flag('dry-run') || !batch.length) process.exit(0);
// Paid feature: OFF by default. It runs only when ENABLE_PAID_AI=true AND an API key is set.
if (process.env.ENABLE_PAID_AI !== 'true') { console.log('Paid AI drafting is switched off (ENABLE_PAID_AI is not "true"). Nothing was sent and nothing was charged.'); process.exit(0); }
if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) { console.log('No ANTHROPIC_API_KEY set - skipping AI drafts.'); process.exit(0); }

const client = new Anthropic();

if (flag('batch')) {
  // Batches cannot use server-side fallbacks; refused or failed items are simply retried next run.
  const created = await client.messages.batches.create({ requests: batch.map(x => ({ custom_id: x.v.id, params: request(x.v, x.tr.segments) })) });
  console.log('Batch submitted:', created.id, '- waiting for results (can take up to 24 hours)…');
  let b;
  do { await new Promise(r => setTimeout(r, 60000)); b = await client.messages.batches.retrieve(created.id); } while (b.processing_status !== 'ended');
  for await (const r of await client.messages.batches.results(created.id)) {
    const x = batch.find(y => y.v.id === r.custom_id);
    if (r.result.type !== 'succeeded') { console.error('Not processed:', r.custom_id, r.result.type); continue; }
    const m = r.result.message;
    if (m.stop_reason !== 'end_turn') { console.error('Skipped', r.custom_id, 'stop_reason', m.stop_reason); continue; }
    const text = m.content.find(c => c.type === 'text');
    record(x.v, x.tr, x.hash, JSON.parse(text.text), m.usage);
  }
} else {
  for (const x of batch) {
    try {
      const stream = client.beta.messages.stream({ ...request(x.v, x.tr.segments), betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' });
      const m = await stream.finalMessage();
      if (m.stop_reason === 'refusal') { console.error('Declined:', x.v.id); continue; }
      if (m.stop_reason === 'max_tokens') { console.error('Output too long, skipped:', x.v.id); continue; }
      const text = m.content.find(c => c.type === 'text');
      record(x.v, x.tr, x.hash, JSON.parse(text.text), m.usage);
    } catch (e) {
      if (e instanceof Anthropic.RateLimitError) { console.error('Rate limited - stopping; the rest will run next time.'); break; }
      if (e instanceof Anthropic.APIError) console.error('API error', e.status, x.v.id, e.message);
      else console.error('Failed', x.v.id, e.message);
    }
  }
}
