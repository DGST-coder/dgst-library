# API requirements

| Need | Service | Required? | Who creates it |
|---|---|---|---|
| Import videos, Shorts, live recordings, playlists, metadata | YouTube Data API v3 – API key | Yes | Any Google account (DGST's preferred) |
| Download caption files | YouTube Data API v3 – OAuth (scope `youtube.force-ssl`) | For timestamps | Channel owner or manager |
| Add the library block to descriptions | Same OAuth | Only when approved | Channel owner or manager |
| AI drafts (summary, notes, chapters, quiz, FAQs) and AI answers | Anthropic Claude API key | **Paid – off by default, not needed** | DGST, only if it decides to pay |
| Shared statistics, AI answer server | Cloudflare account (Workers + D1) | Optional | DGST |
| Viewer accounts | Supabase project | Optional | DGST |

## 1. YouTube API key (5 minutes)
1. https://console.cloud.google.com → create project "DGST Library".
2. APIs & Services → Library → enable **YouTube Data API v3**.
3. Credentials → Create credentials → API key → restrict it to YouTube Data API v3.
4. Put it in `.env` as `YT_API_KEY` and in the GitHub secret of the same name.

## 2. OAuth for captions and descriptions
1. Same project → OAuth consent screen → External → add the channel owner's Google account as a test user.
2. Credentials → Create credentials → OAuth client ID → **Desktop app**. Copy client ID and secret into `.env`.
3. On a computer: `cd pipeline && npm run oauth`, sign in **with the account that owns or manages the DGST channel**,
   and copy the printed `YT_REFRESH_TOKEN` into `.env` and GitHub secrets.
4. Important: while the consent screen is in "Testing" status, Google issues refresh tokens that expire in 7 days
   (source: developers.google.com/identity/protocols/oauth2). For an unattended daily job, move the app to "In production";
   Google may ask for verification for this scope. Until then, re-run step 3 weekly or use the Studio download route
   (`import-captions.mjs --from-folder`).

Caption download is allowed only for videos whose captions the signed-in account can edit, which is why it must be
the DGST channel's own account (source: developers.google.com/youtube/v3/docs/captions/download).

## 3. Quota (free, 10,000 units a day by default)
Source: developers.google.com/youtube/v3/determine_quota_cost (checked 20 Dec 2026).

| Call | Units | Used for |
|---|---|---|
| channels.list, playlistItems.list, videos.list, playlists.list | 1 each | Daily import of ~161 videos costs under 20 units |
| captions.list | 50 | Finding the caption track of one video |
| captions.download | 200 | Downloading one caption file |
| videos.update | 50 | Adding the block to one description |

So the free quota allows about 35–40 caption downloads a day (the job is set to 30). The existing 159 captioned videos
take about 5–6 days once; after that only new uploads are processed. Bulk description updates of all 161 videos need
about 8,100 units, so run them on a day without caption imports, or in two halves.

## 4. Anthropic API key (paid – skip for the zero-cost setup)
https://console.anthropic.com → API keys. Set a monthly spend limit there. Default model `claude-opus-5-5`;
change with `DGST_MODEL` (for example `claude-sonnet-5-5` or `claude-haiku-5-5` to reduce cost).
`enrich.mjs --batch` uses the Message Batches API at half price for the first bulk run.

## Data the APIs receive
- Google: nothing beyond API calls on the DGST channel.
- Anthropic: the transcript text of DGST's own public lectures, for drafting. Viewer questions go to Anthropic only when the
  optional answer server is switched on. No viewer names or emails are sent anywhere.
