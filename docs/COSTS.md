# Cost: zero by default

The library is set up to cost nothing. Every paid feature is switched off and stays off unless DGST
deliberately switches it on.

## What works at zero cost
| Feature | How it stays free |
|---|---|
| Website on mobile, tablet and desktop | Static files on GitHub Pages (public repository) or Cloudflare Pages free plan |
| Import of all videos, live sessions, Shorts, playlists and new uploads | YouTube Data API, free quota of 10,000 units a day (a daily import uses under 20) |
| Import of authorised captions | Same free quota (about 30 videos a day), or caption files downloaded free from YouTube Studio |
| Search by topic, section, speaker, Hindi/English/Hinglish, spelling fixes, abbreviations | Runs inside the viewer's browser. No AI, no server |
| "Watch from this point" timestamps and search inside a lecture | From the caption files, free |
| Subject and speaker classification | Fixed rules, no AI |
| Learning page with YouTube player, bookmarks, personal notes, progress, quiz scoring | In the viewer's browser |
| Notes, chapters and quizzes | Written by the DGST team using the template in `docs/templates/` (see ADMIN-GUIDE) |
| "Ask" on a lecture | Shows the matching passages of that lecture with their minute (no AI) |
| Admin dashboard, description blocks, pinned comments, backups | Free |
| Daily automatic update | GitHub Actions, about a minute a day. Free for public repositories; check current limits for private ones |

Not independently verified: the free plans of GitHub and Cloudflare can change. Check their current terms when setting up.

## Paid features (OFF; switch on only if DGST decides later)
| Feature | How it is switched on | Indicative cost |
|---|---|---|
| AI drafts of summary, notes, chapters, quiz | Set `ENABLE_PAID_AI=true` and add an Anthropic API key | About $13–25 once for all 159 captioned videos with Claude Opus 5.5, then about $1.50 a month; Claude Haiku 5.5 is under $1 once |
| AI-written answers to viewer questions | Deploy `worker/` and set `askEndpoint` | About $0.02–0.03 per question, capped by a daily limit |
| Custom domain | Only if a new domain is bought (a sub-domain of the existing DGST domain costs nothing) | Registrar's price |
| Chrome Web Store listing of the optional extension | Only if DGST wants it listed | One-time developer fee |

Prices: Anthropic list prices as of Nov 2026 (Opus 5.5 $4 / $20, Haiku 5.5 $0.10 / $0.50 per million input/output tokens).
These matter only if the paid features are switched on.

## Safeguards against accidental spending
- `pipeline/enrich.mjs` exits without sending anything unless `ENABLE_PAID_AI` is exactly `true`.
- The daily GitHub job skips the AI step unless the repository variable `ENABLE_PAID_AI` is `true`.
- `web/js/config.js` has `askEndpoint` empty, so no question goes to any AI service.
- No step needs a credit card: the YouTube API key and Google Cloud project used here do not require billing for the free quota.
  Not independently verified for every account type; if Google asks for billing, stop and use the Studio caption-download route.
