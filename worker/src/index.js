// DGST Library - optional server (Cloudflare Worker).
//   POST /ask  {videoId, question}  -> answer written only from that lecture's transcript, with cited minutes
//   POST /log  {kind, q, n, id}          -> anonymous usage log (search text, result count, quiz score) for the admin dashboard
//   GET  /stats?key=ADMIN_KEY       -> totals for the admin dashboard
// No viewer name, email or IP address is stored.
import Anthropic from '@anthropic-ai/sdk';

const cors = env => ({ 'access-control-allow-origin': env.SITE_ORIGIN || '*', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': 'content-type' });
const json = (env, v, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json', ...cors(env) } });

function topPassages(segs, q, n = 12) {
  const words = q.toLowerCase().split(/[^\p{L}\p{N}()]+/u).filter(w => w.length > 2);
  return segs.map((s, i) => ({ i, s, score: words.reduce((a, w) => a + (s.text.toLowerCase().includes(w) ? 1 : 0), 0) }))
    .sort((a, b) => b.score - a.score).slice(0, n).sort((a, b) => a.i - b.i).map(x => x.s);
}

async function ask(req, env) {
  const { videoId, question } = await req.json();
  if (!/^[\w-]{11}$/.test(videoId || '') || !question || question.length > 500) return json(env, { error: 'Bad request' }, 400);
  const day = new Date().toISOString().slice(0, 10);
  const used = await env.DB.prepare('SELECT COUNT(*) AS n FROM events WHERE kind = ? AND day = ?').bind('ask', day).first();
  if (used.n >= Number(env.DAILY_ASK_LIMIT || 300)) return json(env, { answer: 'The daily question limit has been reached. Please use "Search in this lecture" for now.', citations: [] });
  const r = await fetch(`${env.SITE_URL}/data/transcripts/${videoId}.json`);
  if (!r.ok) return json(env, { answer: 'This lecture has no transcript yet.', citations: [] });
  const segs = await r.json();
  const passages = topPassages(segs, question);
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  const msg = await client.messages.create({
    model: env.DGST_MODEL || 'claude-opus-5-5',
    max_tokens: 1500,
    output_config: { effort: 'low' },
    system: 'You answer questions about one recorded GST lecture of the DGST Professionals Group. Use ONLY the transcript passages given. Each passage starts with its time in seconds in square brackets. If the passages do not answer the question, say "This lecture does not appear to cover that." Never add law, case names, section numbers or dates that are not in the passages. Reply in the language of the question, in plain sentences, under 150 words. End with a line "Times:" followed by the bracketed seconds you relied on, comma separated.',
    messages: [{ role: 'user', content: passages.map(p => `[${p.t}] ${p.text}`).join('\n') + '\n\nQuestion: ' + question }]
  });
  if (msg.stop_reason === 'refusal') return json(env, { answer: 'No answer is available for this question.', citations: [] });
  const text = msg.content.filter(b => b.type === 'text').map(b => b.text).join('');
  const [answer, times = ''] = text.split(/\nTimes:/);
  const valid = new Set(segs.map(s => s.t));
  const citations = [...times.matchAll(/\d+/g)].map(m => Number(m[0])).filter(t => valid.has(t)).map(t => ({ t }));
  await env.DB.prepare('INSERT INTO events (day, kind, video_id, query, n) VALUES (?, ?, ?, ?, ?)').bind(day, 'ask', videoId, question.slice(0, 300), msg.usage.output_tokens).run();
  return json(env, { answer: answer.trim(), citations });
}

async function log(req, env) {
  const b = await req.json().catch(() => ({}));
  let kind = String(b.kind || '').slice(0, 20);
  if (kind === 'ask') kind = 'question'; // questions typed when the AI service is off (passage search only)
  if (!['search', 'quiz', 'view', 'topic', 'question'].includes(kind)) return json(env, { ok: false }, 400);
  await env.DB.prepare('INSERT INTO events (day, kind, video_id, query, n) VALUES (?, ?, ?, ?, ?)')
    .bind(new Date().toISOString().slice(0, 10), kind, String(b.videoId || b.id || '').slice(0, 11) || null, String(b.q || b.topic || '').slice(0, 200) || null, Number(b.n ?? b.score ?? 0) || 0).run();
  return json(env, { ok: true });
}

async function stats(url, env) {
  if (url.searchParams.get('key') !== env.ADMIN_KEY) return json(env, { error: 'Not allowed' }, 403);
  const q = s => env.DB.prepare(s).all().then(r => r.results);
  return json(env, {
    totals: await q('SELECT kind, COUNT(*) AS n FROM events GROUP BY kind'),
    topSearches: await q("SELECT query, COUNT(*) AS n FROM events WHERE kind='search' GROUP BY query ORDER BY n DESC LIMIT 50"),
    zeroResults: await q("SELECT query, COUNT(*) AS n FROM events WHERE kind='search' AND n=0 GROUP BY query ORDER BY n DESC LIMIT 50"),
    questions: await q("SELECT video_id, query, day FROM events WHERE kind IN ('ask','question') ORDER BY id DESC LIMIT 100"),
    topVideos: await q("SELECT video_id, COUNT(*) AS n FROM events WHERE kind='view' GROUP BY video_id ORDER BY n DESC LIMIT 30")
  });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors(env) });
    try {
      if (req.method === 'POST' && url.pathname === '/ask') return await ask(req, env);
      if (req.method === 'POST' && url.pathname === '/log') return await log(req, env);
      if (req.method === 'GET' && url.pathname === '/stats') return await stats(url, env);
      return json(env, { error: 'Not found' }, 404);
    } catch (e) { return json(env, { error: 'Server error' }, 500); }
  }
};
