// Marks a reviewed AI draft as approved (or rejected) so it appears on the public site.
//   node approve.mjs <videoId> --by "CA Name" [--reject] [--verify-refs]
// --verify-refs moves the references whose quote was found in the transcript into the
// "verified" list. Use it only after checking each one against the primary source.
import { readJSON, writeJSON, args, flag, opt } from './lib/env.mjs';
const id = args[0];
const by = opt('by');
if (!id || !by) { console.error('Usage: node approve.mjs <videoId> --by "Reviewer name" [--reject] [--verify-refs]'); process.exit(1); }
const f = 'data/enrichment/' + id + '.json';
const e = readJSON(f, null);
if (!e) { console.error('No draft for', id); process.exit(1); }
e.status = flag('reject') ? 'rejected' : 'approved';
e.reviewedBy = by;
e.reviewedAt = new Date().toISOString().slice(0, 10);
if (flag('verify-refs')) e.references = (e.referencesFound || []).filter(r => r.quoteFound).map(r => ({ ...r, status: 'verified', verifiedBy: by, verifiedOn: e.reviewedAt }));
writeJSON(f, e);
const audit = readJSON('data/reports/review-log.json', []);
audit.push({ at: new Date().toISOString(), videoId: id, status: e.status, by, verifyRefs: flag('verify-refs') });
writeJSON('data/reports/review-log.json', audit);
console.log(id, '->', e.status, 'by', by, '. Run "npm run build" to publish.');
