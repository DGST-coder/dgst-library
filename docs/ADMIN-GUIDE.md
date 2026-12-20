# Admin guide (for the DGST team)

## The daily cycle (automatic once deployed)
The GitHub Action in `.github/workflows/update.yml` runs every day at 6:00 AM India time:
1. `import-youtube.mjs` – finds new uploads, live recordings and Shorts and refreshes metadata (needs `YT_API_KEY`).
2. `import-captions.mjs --limit 30` – downloads authorised caption files of up to 30 videos (needs channel-owner OAuth).
3. `enrich.mjs --limit 10` – **paid and switched off by default.** Runs only if the repository variable `ENABLE_PAID_AI` is `true`.
   When on, it drafts summary, notes, chapters, quiz and FAQs; everything stays a draft until approved.
4. `build-library.mjs` – rebuilds `web/data`, then the site is republished.

You can also run it any time from GitHub → Actions → "Update DGST Library" → Run workflow.

## Adding notes, chapters and quizzes at no cost
1. Copy `docs/templates/notes-quiz-template.json` to `data/enrichment/<videoId>.json`.
2. Fill in summary, notes, chapters (seconds from the start; YouTube needs at least 3, the first at 0), quiz
   (`answer` is the position of the right option, counting from 0), practical questions and FAQs.
3. Approve it (below) and rebuild. The learning page shows it at once.
Tip: if a team member already has a Claude or other AI chat subscription, they can paste a lecture's caption text there to get a first draft,
then check it against the video before saving. That uses their existing plan and adds no cost to this project.

## Reviewing drafts (nothing goes public without approval)
- Open the site's **Admin** page → Review queue. Drafts are visible only there (or in the preview).
- Check summary, chapters and quiz against the video. Edit the file `data/enrichment/<videoId>.json` if needed.
- Approve: `node pipeline/approve.mjs <videoId> --by "CA Name"`
- Reject: `node pipeline/approve.mjs <videoId> --by "CA Name" --reject`
- Verify legal references only after checking each in the primary source:
  `node pipeline/approve.mjs <videoId> --by "CA Name" --verify-refs`
- Every decision is logged in `data/reports/review-log.json`.

## Correcting subjects, speakers and adding updated legal position
Create or edit `data/admin/overrides.json` (subject and speaker ids are listed in `web/js/taxonomy.js`):
```json
{
  "VIDEO_ID": {
    "addCategories": ["itc"], "removeCategories": ["penalty"],
    "speakers": ["sushil-verma"],
    "legalUpdate": { "text": "Later amendment or judgment, with citation and date.", "verifiedBy": "CA Name", "verifiedOn": "2026-12-20" }
  }
}
```
New subjects proposed by the system appear in Admin → Suggested categories; add an approved one to
`web/js/taxonomy.js` (CATEGORIES) with its matching words.

## Captions
- Best route: OAuth of the channel owner (see `docs/API-REQUIREMENTS.md`), then the daily job handles it.
- Without OAuth: download caption files from YouTube Studio → Subtitles, name each `<videoId>.srt`, put them
  in a folder and run `node pipeline/import-captions.mjs --from-folder ./captions`.
- To test one file without the pipeline: Admin page → "Add a transcript file" (stays in your browser only).
- Admin → Status lists every video with its caption and transcript state.

## Putting links on YouTube (only with approval)
1. Admin page → choose a video → copy the description block, pinned comment and chapters. Paste by hand in YouTube Studio, or:
2. Bulk: Admin → "Copy description blocks for all videos (JSON)" → save as `approved.json`, delete any you do not want, then
   `node pipeline/update-descriptions.mjs --list approved.json` (dry run: shows the changes)
   `node pipeline/update-descriptions.mjs --list approved.json --apply` (makes them)
   A full backup of every title and description is saved in `data/backups/` before any change. The old text is never removed;
   the block is added at the end, and videos that already have it are skipped.
3. Pinned comments must be posted by hand (YouTube's API cannot pin a comment).

## Dashboard
Admin shows videos imported, transcripts pending, quizzes awaiting approval, references awaiting verification,
subject counts, most-searched and zero-result searches, topics needing new lectures, and an AI cost estimator.
Search and quiz figures cover all viewers only when the optional server (`worker/`) is connected; otherwise they are from your browser.
