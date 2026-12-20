# DGST Smart Video & Knowledge Library

A free-to-host website that turns the DGST Professionals Group YouTube channel
(https://www.youtube.com/@DelhiGSTProfessionals, channel ID UCQRdOyx4msMcj3StJ9KylnQ)
into a searchable GST learning library. It works on mobile, tablet and desktop in any browser.
Viewers do not install anything, register, or add an extension.

## Do viewers get this automatically on YouTube?

No. YouTube does not let a channel add search, notes or quizzes inside its own player.
The library is a separate website. Viewers reach it through links that DGST places:

1. At the end of every video description (the Admin page writes this block for each video).
2. In a pinned comment under each video.
3. In the channel's About section and channel links.
4. In DGST WhatsApp groups, newsletters and LinkedIn posts.

Ready-to-paste text is in `docs/SHARING-KIT.md`. The browser extension in `extension/` is optional
and only helps people who choose to install it; nobody needs it.

## What is in this folder

| Folder | What it does |
|---|---|
| `web/` | The website. Plain HTML, CSS and JavaScript, no build step. Open `web/index.html` through any web server. |
| `web/data/` | The library data the site reads (built by the pipeline). |
| `snapshot/` | The real channel list captured on 20 Dec 2026 (161 items), used for the prototype. |
| `pipeline/` | Node.js scripts: import videos and captions from YouTube, draft notes/quizzes with AI, approve, build, update descriptions. |
| `data/` | Raw imports, transcripts, AI drafts, admin corrections, reports and description backups. |
| `worker/` | Optional server (Cloudflare Worker) for AI answers to viewer questions and a shared usage log. |
| `supabase/` | Full database structure, for optional viewer accounts or moving data into a database. |
| `extension/` | Optional Chrome/Edge extension that adds a DGST button on DGST videos. |
| `.github/workflows/` | Daily automatic update and publishing on GitHub Pages. |
| `docs/` | User guide, admin guide, deployment, database, API requirements, costs, source register, sharing kit. |

## Quick start (local test, about 5 minutes)

```bash
cd pipeline
npm install
node build-library.mjs          # builds web/data from data/raw (already seeded from the snapshot)
cd ../web
python3 -m http.server 8080      # or any static server
# open http://localhost:8080
```

Then read `docs/DEPLOYMENT.md` to put it online, and `docs/ADMIN-GUIDE.md` for the daily routine.

## Cost

Zero by default. Search, timestamps, learning pages, quizzes written by DGST and the daily import all run free.
The AI features are paid and switched off (`ENABLE_PAID_AI`). See `docs/COSTS.md`.

## Current status of the prototype

- 161 real items (137 videos, 3 live streams, 21 Shorts) with titles, dates, durations and descriptions
  exactly as published on YouTube on 20 Dec 2026. Descriptions are shortened to about 420 characters in the snapshot.
- Transcripts are **not yet imported**, so search works on titles, descriptions and topics, and
  "watch from this point" timestamps appear only after captions are imported (see `docs/ADMIN-GUIDE.md`).
- Subjects and speakers are assigned by fixed rules from the title and description. Each assignment
  shows the rule that matched, so it can be checked.
- Legal references are copied as written and marked "Not verified" until DGST checks them.
- Two sample quizzes and notes exist as drafts, written only from those videos' descriptions.
- No video is downloaded or re-hosted. Every lecture plays in YouTube's own embedded player.
