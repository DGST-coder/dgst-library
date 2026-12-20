# Database structure

## How the prototype stores data (no database server)
| File | Content |
|---|---|
| `data/raw/videos.json` | One record per video: id, type (video/live/short), title, description, publish date, seconds, views, caption languages, playlists, slide/notes links, firstSeen |
| `data/raw/playlists.json` | Playlists with their video ids |
| `data/transcripts/<id>.json` | `{source, lang, importedAt, segments:[{t, text}]}` – `t` is the start second from the caption file |
| `data/enrichment/<id>.json` | AI draft or approved material: status (draft/approved/rejected), basis, summary, notes, chapters, quiz, practical, faqs, references, model, cost, reviewer |
| `data/admin/overrides.json` | DGST corrections: add/remove subjects, speakers, updated legal position |
| `data/reports/*.json` | import-log, caption-status, ai-costs, review-log |
| `data/backups/*.json` | Full copies of titles and descriptions taken before any YouTube update |
| `web/data/library.json` | Built file the website reads (videos + subjects + speakers + status) |
| `web/data/transcripts/<id>.json` | Segments the website searches |
| `web/data/enrichment.json` | Drafts/approved material the website shows (drafts only when `showDrafts` is true) |

## Moving to a database (optional)
`supabase/schema.sql` holds the same structure as PostgreSQL tables:
videos, playlists, playlist_videos, transcript_segments, categories, video_categories (with coverage and matched rule),
speakers, video_speakers (with source), enrichment, legal_references (with verification status, primary-source URL,
updated position), description_backups, events (anonymous usage), and viewer tables user_bookmarks, user_notes,
user_progress, user_quiz. Row-level security lets the public read only approved material and lets each viewer read and
write only their own rows.

The optional Cloudflare server uses one table `events` (`worker/schema.sql`) for search, quiz and question statistics.
