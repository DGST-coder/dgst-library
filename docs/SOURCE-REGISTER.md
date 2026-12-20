# Source and verification register

Research cut-off: 20 December 2026.

## Channel data
| Item | Source | Date | Status |
|---|---|---|---|
| 161 items (137 videos, 3 live, 21 Shorts): ids, titles, dates, durations, views, caption languages, descriptions | Public pages of youtube.com/@DelhiGSTProfessionals (videos, streams, shorts tabs and each watch page), read in a browser | 20 Dec 2026 | Verified: file `snapshot/channel-snapshot-2026-12-20.psv`, SHA-256 c3f9f65bf7e1395b6468cbf42544f36941c8e86763481d6407b944ed28e75748, checked line by line against the browser capture |
| Descriptions | Same | 20 Dec 2026 | Partially captured: hashtags and URLs removed, shortened to about 420 characters. The first API import replaces them with the full text |
| 3 playlists and their videos | Same | 20 Dec 2026 | Verified |
| Transcripts | — | — | Not imported. No transcript text, timestamp or quote appears in the prototype |
| Subjects | Rules in `web/js/taxonomy.js` applied to title/description | 20 Dec 2026 | Rule-based; each label shows the matched rule. Needs DGST review |
| Speakers | Names written in the title or description only | 20 Dec 2026 | Not independently verified against the recordings |
| Legal references (sections, circulars, cases) | Copied from titles/descriptions by pattern matching | 20 Dec 2026 | Unverified. Shown as "Not verified" until DGST checks the primary source |
| Notes and quiz for 0PfeeVIMln4 and O5EOHY5XWEc | Written only from those videos' full YouTube descriptions | 20 Dec 2026 | Draft, not approved; hidden on the public site |

## Technical facts relied on
| Fact | Source | Status |
|---|---|---|
| YouTube default quota 10,000 units/day; list calls 1 unit; captions.list 50; captions.download 200; videos.update 50 | developers.google.com/youtube/v3/determine_quota_cost | Verified 20 Dec 2026 |
| captions.download needs youtube.force-ssl (or youtubepartner) scope and permission to edit the video's captions | developers.google.com/youtube/v3/docs/captions/download | Verified 20 Dec 2026 |
| OAuth apps in "Testing" status (external user type) get refresh tokens that expire in 7 days | developers.google.com/identity/protocols/oauth2 | Verified 20 Dec 2026 |
| Claude model ids and prices (Opus 5.5 $4/$20, Sonnet 5.5 $2/$10, Haiku 5.5 $0.10/$0.50 per MTok; Batch 50% off) | Anthropic API reference material dated 3 Nov 2026 | Partially verified: Anthropic's live pricing page was not fetched. Check before budgeting |
| Anthropic Node SDK version 1.23.0 and `jsonSchemaOutputFormat` helper | npm package installed and inspected | Verified 20 Dec 2026 |
| Free tiers of GitHub Pages, GitHub Actions, Cloudflare Pages/Workers/D1, Supabase | Not checked | Not independently verified. Check current limits |
| YouTube API cannot pin comments | Not checked against the API reference in this session | Not independently verified |

## Not used
No judgment, section text, notification or circular was added to the library by this work. The library shows only
what DGST's own videos say, and marks it unverified.
