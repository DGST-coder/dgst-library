# Deployment

The site is static files, so it can be hosted free. Two tested-in-design routes:

## Route A – GitHub Pages (simplest; includes the daily automatic update)
1. Create a GitHub repository (for example `dgst-library`) under the DGST account and upload this whole folder
   (the `.gitignore` keeps `.env` and `node_modules` out).
   - A **public** repository also makes the `data/` folder public, including AI drafts before approval.
     If that is not acceptable, use a private repository with Route B, or check whether your GitHub plan allows Pages on private repositories.
2. Repository → Settings → Pages → Source: **GitHub Actions**.
3. Repository → Settings → Secrets and variables → Actions → add secrets:
   `YT_API_KEY` (required), `YT_CLIENT_ID`, `YT_CLIENT_SECRET`, `YT_REFRESH_TOKEN` (for captions).
   Do **not** add `ANTHROPIC_API_KEY` or the variable `ENABLE_PAID_AI` unless DGST decides to pay for AI drafts.
4. Actions → "Update DGST Library" → Run workflow. The site appears at `https://<account>.github.io/dgst-library/`.
5. Edit `web/js/config.js`: set `siteUrl` to that address (it is used in the YouTube links), commit.
6. Optional custom address such as `library.dgstprofessionalsgroup.com`: Settings → Pages → Custom domain, and add the
   CNAME record at the domain registrar.

## Route B – Cloudflare Pages (works with a private repository)
1. Cloudflare dashboard → Workers & Pages → Create → Pages → connect the GitHub repository.
2. Build command: none. Output directory: `web`.
3. Keep the GitHub Action for the daily import but delete its last three steps (Pages deploy);
   Cloudflare republishes on each commit.

## Optional server (AI answers and shared statistics) – not needed for the free setup
The Worker has a free plan, but its AI answers are paid. For a zero-cost setup, skip this section.
```bash
cd worker && npm install
npx wrangler login
npx wrangler d1 create dgst-library          # paste the id into wrangler.toml
npx wrangler d1 execute dgst-library --remote --file=schema.sql
npx wrangler secret put ANTHROPIC_API_KEY
npx wrangler secret put ADMIN_KEY            # any long password for /stats
# set SITE_URL and SITE_ORIGIN in wrangler.toml, then:
npx wrangler deploy
```
Put the worker address in `web/js/config.js`: `askEndpoint: 'https://…workers.dev/ask'`, `logEndpoint: 'https://…workers.dev/log'`.
`DAILY_ASK_LIMIT` caps how many AI answers are given per day.

## Optional accounts
`supabase/schema.sql` creates the tables and security rules for viewer accounts. The prototype keeps
bookmarks, notes and scores in the browser; wiring the sign-in screen to Supabase is a later step,
needed only if DGST wants sync across devices.

## Optional extension
Change `SITE` in `extension/content.js` and `extension/popup.js`, then Chrome → Extensions → Developer mode →
Load unpacked → select `extension/`. Publishing on the Chrome Web Store needs a developer account (one-time fee; check current amount).

## Checklist before announcing
- [ ] `siteUrl` set in `web/js/config.js`; DGST logo file placed in `web/assets/` and `logo` set
- [ ] First import run with the API key (replaces the snapshot with full descriptions)
- [ ] Captions imported for at least the most-watched lectures
- [ ] Admin page protected (see note below)
- [ ] Description blocks added (dry run reviewed first)

Admin page: on a static host the Admin view is visible to anyone who opens `#admin`, but it only shows
counts and copy tools; it cannot change anything on YouTube or the site. All changes need the repository or the API keys.
To hide it from the public site, set `showAdmin: false` in `web/js/config.js` and keep a local copy with `true` for the team (or protect the site with Cloudflare Access).
