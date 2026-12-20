// Packs the whole website into ONE html file (CSS, JS and data inlined).
// Used for the shareable preview. Usage:
//   node pipeline/build-single-file.mjs [out.html] [--preview]
// --preview: no embedded player / thumbnails (for hosts that block YouTube frames) and shows drafts.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const web = p => fs.readFileSync(path.join(root, 'web', p), 'utf8');
const out = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : path.join(root, 'dist', 'dgst-library-single.html');
const preview = process.argv.includes('--preview');
const library = JSON.parse(web('data/library.json'));
const enrichment = JSON.parse(web('data/enrichment.json'));
const transcripts = {};
for (const v of library.videos) if (v.segmentCount) transcripts[v.id] = JSON.parse(web('data/transcripts/' + v.id + '.json'));
const safe = s => s.replace(/<\/script/gi, '<\\/script');
let html = web('index.html');
html = html.replace(/<link rel="stylesheet" href="css\/app.css(\?v=\d+)?">/, () => '<style>\n' + web('css/app.css') + '\n</style>');
const cfg = preview ? 'window.DGST_CONFIG={embed:false,thumbnails:false,showDrafts:true};\n' : '';
const data = 'window.DGST_DATA=' + safe(JSON.stringify({ library, enrichment, transcripts })) + ';\n';
html = html.replace(/<script src="js\/config.js(\?v=\d+)?"><\/script>[\s\S]*?<script src="js\/app.js(\?v=\d+)?"><\/script>/, () =>
  ['<script>\n' + cfg + data + safe(web('js/config.js')) + '\n</script>',
   ...['taxonomy.js', 'captions.js', 'search.js', 'app.js'].map(f => '<script>\n' + safe(web('js/' + f)) + '\n</script>')].join('\n'));
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, html);
console.log('Wrote', out, Math.round(html.length / 1024) + ' KB');
