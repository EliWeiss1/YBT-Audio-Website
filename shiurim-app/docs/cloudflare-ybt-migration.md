# Moving YBT's Cloudflare services into a YBT-owned account

Status: **planned** (written 2026-12-17). Steps are tagged **[YOU]** (needs a browser login, a credit card, or a registrar) or **[CLAUDE]** (Claude Code does it from the repo with API tokens). Do the steps in order. Checkboxes are there to tick off as you go.

## What moves, and the facts it rests on

| Thing | Today (Eli's Cloudflare account) | After (YBT's account) |
|---|---|---|
| Audio bucket | `shiurim-audio`, served at `https://pub-f7e468cb….r2.dev` — **18,809 objects, 428.6 GB** (96 files > 100 MB) | `ybt-audio`, served at **`https://audio.ybtshiurim.org`** |
| Links to audio | 18,014 lectures in `data/lectures.json` + 348 Supabase `pending_lectures` rows | same rows, host rewritten (paths unchanged) |
| Domain DNS `ybtshiurim.org` | Cloudflare zone in Eli's account. The domain was **bought through Vercel** and is managed in Eli's Vercel account; Vercel's upstream registrar is Name.com, which is why WHOIS shows Name.com. Expires 2027-05-18. | Cloudflare zone in YBT's account. The registration stays at Vercel for now (see Phase 6). |
| Email ingest | Email Routing → Worker `shiur-email-ingest` | same Worker, redeployed in YBT's account |
| Transcripts + search export | — | **private** bucket `ybt-transcripts` (no public URL) |
| Search DBs | — | D1 (chunk text + FTS5) and Vectorize (768-d, gemini-embedding-2 vectors from the Shiur_Transcriber exporter) — per Shiur_Transcriber Addendum 53. No Workers AI. `/api/chat` on Vercel does the rerank (OpenRouter) and Gemini answer. |

Two hard Cloudflare rules decide the order:
1. **An R2 custom domain must be a zone in the same account as the bucket.** So `ybtshiurim.org` has to move into YBT's account *before* `audio.ybtshiurim.org` can be attached.
2. **Email Routing only works on a zone in the same account as the Worker.** So the email Worker moves with the zone.

## Will anything break during this?

No, if the order below is followed:
- **The old bucket and its `r2.dev` URL stay live the whole time and for months after** (see "Why the old bucket has to stay live" below). Nothing ever points at a file that doesn't exist yet.
- **The copy runs in the background.** The site keeps using the old bucket until one cutover deploy switches it.
- **Cutover is one deploy.** Vercel env vars only take effect on a new deployment. The URL rewrite and env changes land in the same deploy, so the site switches atomically.
- **The code learns both hosts first (Phase 0).** Downloads and the "download" button work for old and new URLs alike, so a late-arriving old URL (from a cached page, a pending row, or Shiur_Transcriber) still works.
- **The domain move is zero-downtime.** DNS records are copied to the new zone *before* the nameservers change, and both zones answer identically during propagation. The one small risk: an emailed shiur landing in the minutes between activation and the Email Routing rule being enabled could bounce. We do that step at night and Claude enables the rule within minutes.
- **Offline downloads and listening progress are keyed by lecture id**, not URL, so they're unaffected.

## Why the old bucket has to stay live, and for how long

**Every link we control gets rewritten** at cutover: `lectures.json`, the Supabase `pending_lectures` rows, and therefore the site, the public `/api/v1` responses and the generated `lectures-data/` files. That part is complete on day one.

**The old bucket is for links we *don't* control**, which we can't rewrite:
- direct mp3 links people have shared (WhatsApp, email, bookmarks);
- anyone who pulled `audioUrl`s from the public `/api/v1` and stored them;
- Shiur_Transcriber's stored URLs, used during the TTL backfill;
- browsers holding an old copy of a page or of `lectures-data/` until it refreshes.

**Why we can't redirect them:** `pub-f7e4….r2.dev` is Cloudflare's hostname, not ours. It isn't a zone in any account, so it can't take redirect rules, Workers or DNS changes. A bucket's r2.dev URL can only serve the file or return 404. The only way to keep those old links working is to keep the old bucket. (This is the problem the custom domain fixes for the future: if YBT ever moves storage again, `audio.ybtshiurim.org` can be repointed or redirected, so links never have to change again.)

**How long:** let the traffic decide, not the calendar. After cutover, check the old bucket's **R2 → `shiurim-audio` → Metrics → Class B operations** (reads) every few weeks. When it has been near zero for about a month, and the TTL backfill is finished, delete the bucket. Expect roughly **3–6 months**. Keeping it costs about $6.30/month, so there's no pressure to rush.

## Time estimate

| Phase | Your hands-on time | Wall-clock |
|---|---|---|
| 1. Create account, billing, tokens | ~30 min | — |
| 2. Move the domain | ~15 min | 1–24 h for nameserver propagation (usually < 2 h) |
| 3. Copy 429 GB | ~5 min to start the job | **likely 2–8 h; plan on overnight** |
| 4. Cutover | ~10 min (GitHub secrets) | ~30 min |
| 5. Transcript/search setup | ~0 | ~30 min |

## Cost (charged to YBT's card)

- R2 storage: 428.6 GB − 10 GB free ≈ **$6.30/month**, growing ~$0.015 per GB added. Downloads/egress are free. Reads fall under the free 10M/month for this traffic.
- **Workers Paid: $5/month.** This is needed for Vectorize at this size: the free tier stores ~5M vector dimensions, and ~1M chunks × 768 dims is far over that.
- Super Slurper (the copy tool): free.
- Old bucket on Eli's account: ~$6.30/month until it's deleted (months from now).

---

## Phase 0: code prep, before anything moves **[CLAUDE]** (done 2026-12-17)

- [x] The app accepts both audio hosts. `lib/r2.ts::r2KeyFromUrl` also accepts any base URL in the new, optional env var `R2_LEGACY_PUBLIC_URLS` (comma-separated), so downloads of old-host URLs are still presigned from the new bucket. `lib/lecture-utils.ts::isR2Hosted` also accepts `audio.ybtshiurim.org` (it used to accept only `*.r2.dev`, which would have hidden every download button after cutover). Covered by `lib/__tests__/r2-hosts.test.ts`.
- [x] `scripts/rewrite-audio-host.mjs` (`--dry-run` first). It swaps the host prefix in `data/lectures.json` (text-level, so the diff is only the URLs) and in `pending_lectures.audio_url`. A dry run on 2026-12-17 found 18,490 URL occurrences in `lectures.json` (cross-listed shiurs repeat) and 348 Supabase rows.
- [x] `scripts/r2-compare-buckets.mjs`. It compares old and new buckets key by key and size by size; `--copy-missing` copies the stragglers.
- [x] `scripts/verify-audio-urls.mjs`. It sends a HEAD request to every audio URL; `--rebase-from <old>` tests the new domain *before* the rewrite.
- [x] One-off scripts handle the new host: `patch-hash-urls.js` and `fetch-durations.mjs` (R2_ONLY) accept both hosts, and `convert-wma-to-r2.js` reads `R2_*` from `.env.local`. `add-sefer-hamitzvos.js` is left as-is: it's a record of an already-applied one-time insert, and the rewrite fixes its URLs in `lectures.json`.
- [x] Deployed on its own. Nothing changes until `R2_LEGACY_PUBLIC_URLS` and the new `R2_*` values are set at cutover.

**Security, do this now [YOU]:** `scripts/convert-wma-to-r2.js` used to contain a hardcoded R2 access key and secret for your current account, and **this repo is public on GitHub**. They were removed from the file, but they are still in git history, so anyone could have copied them. In **your** Cloudflare account, go to **R2 → Manage R2 API Tokens** and delete the token whose Access Key ID starts with `a46217fa`. If it's the same token the site uses, which isn't the case as of 2026-12-17 because `.env.local` has a different key, roll that one too and Claude updates the env vars. The old bucket stays live for months, so a leaked write key to it matters.

## Phase 1: create YBT's account **[YOU]**

1. [ ] Sign up at dash.cloudflare.com with **a YBT-controlled email that is not on `@ybtshiurim.org`** (for example a YBT Gmail or the yeshiva's main domain). If the login email lives on the domain this account controls, a DNS mistake could lock everyone out.
2. [ ] Turn on 2FA (Profile → Authentication). Store the recovery codes with YBT.
3. [ ] **Billing → Payment info:** add YBT's credit card.
4. [ ] **R2 → Purchase/Enable R2** (requires the card; you're only billed for usage).
5. [ ] **Workers & Pages → Plans → Workers Paid** ($5/mo).
6. [ ] **Manage Account → Members → Invite** your own Cloudflare login as **Super Administrator**. YBT owns the account and you have full access from your existing login.
7. [ ] Copy the **Account ID** (right sidebar of the account home).
8. [ ] **Create API token A, for Claude, on YBT's account.** Go to Profile → API Tokens → Create Token → Custom token and add these permissions:
   - Account: **Workers R2 Storage: Edit**
   - Account: **Workers Scripts: Edit**
   - Account: **D1: Edit**
   - Account: **Vectorize: Edit**
   - Account: **Account Settings: Read**
   - Zone: **Zone: Read**
   - Zone: **DNS: Edit**
   - Zone: **Zone Settings: Edit**
   - Zone: **Config Rules: Edit**
   - Zone: **Email Routing Rules: Edit**
   - Zone resources: *All zones from YBT's account*.
9. [ ] **Create token B, for Claude, on your current account (read-only).** Use the same screen and add:
   - Zone: **Zone: Read**
   - Zone: **DNS: Read**
   - Zone: **Zone Settings: Read**
   - Zone: **Email Routing Rules: Read**
   - Zone: **Config Rules: Read**
   - Zone: **Page Rules: Read**

   Limit it to the `ybtshiurim.org` zone. Claude uses it to copy every DNS record and setting exactly.
10. [ ] **Create R2 S3 keys on YBT's account.** Go to R2 → Manage R2 API Tokens → Create, choose **Object Read & Write**, and apply it to buckets `ybt-audio` and `ybt-transcripts`. Create the token after Phase 3 step 1 if the buckets don't exist yet, or use "all buckets". Save the Access Key ID and Secret.
11. [ ] **Paste everything into `shiurim-app/.env.local`**, never into chat:
    ```
    YBT_CF_ACCOUNT_ID=
    YBT_CF_API_TOKEN=          # token A
    OLD_CF_READ_TOKEN=         # token B
    YBT_R2_ACCESS_KEY_ID=
    YBT_R2_SECRET_ACCESS_KEY=
    ```

## Phase 2: move `ybtshiurim.org` into YBT's account

1. [ ] **[CLAUDE]** Use token B to export the current zone: every DNS record (including the Vercel records, the Cloudflare MX records and SPF/DKIM TXT), SSL/TLS mode, Always-Use-HTTPS, redirect/page/config/cache rules, Bot Fight Mode, and the Email Routing rules and destination addresses. Claude writes a checklist of everything that must be recreated.
2. [ ] **[YOU]** In YBT's account choose **Add a domain → `ybtshiurim.org` → Free plan**. When it offers to scan records, continue. Cloudflare then shows **two new nameservers**. They are deliberately different from the current ones. Tell Claude when you're at this screen.
3. [ ] **[CLAUDE]** Use token A to recreate every DNS record with the same proxy (orange/grey cloud) status, the same SSL/TLS mode (**a mismatch causes a redirect loop on the site**), and the same rules. Claude then diffs the old and new zones record by record.
4. [ ] **[CLAUDE]** Deploy the email Worker to YBT's account (`wrangler deploy` from `cloudflare-worker/`) and set the secrets `INGEST_URL` = `https://ybtshiurim.org/api/ingest-shiur` and `INGEST_SECRET`. Pre-create the Email Routing rule now if Cloudflare allows it on a pending zone; otherwise Claude does it the moment the zone goes active.
5. [ ] **[YOU]** If the current Email Routing forwards any address to a personal inbox (Claude's export from step 1 will show this), approve the "verify destination address" emails Cloudflare sends from the new account.
6. [ ] **[YOU], in the evening:** at **Vercel → (your team) → Domains → `ybtshiurim.org` → Nameservers → Edit**, replace the two current Cloudflare nameservers with the two new ones from step 2, and save. Tell Claude.
   - Vercel may warn that DNS records managed in Vercel won't apply. That's expected: DNS is already served by Cloudflare, not Vercel, and nothing changes there.
   - The site's domain setting in the Vercel *project* (Project → Settings → Domains) stays untouched. It keeps working because Claude copies the same DNS records into the new zone.
   - If Vercel's UI doesn't offer a nameserver edit for this domain, tell Claude, who will check it through the Vercel connector. The fallback is Vercel support.
7. [ ] **[CLAUDE]** Poll until YBT's zone is **Active**. Then enable or confirm the Email Routing → Worker rule, and check the site loads over HTTPS, `/api/*` responds, and the MX records resolve.
8. [ ] **[YOU]** Send one test email to the ingest address with a short real Zoom recording link, or skip this and wait for the next real one. **[CLAUDE]** Confirm it reached `/api/ingest-shiur` in the Vercel logs.
9. [ ] **[YOU]** In your old account, the zone will show as **Moved**. Leave it alone; Cloudflare removes it. Delete the old `shiur-email-ingest` Worker in your account after a week of clean ingests.

## Phase 3: copy the recordings (can overlap Phase 2)

1. [ ] **[CLAUDE]** Create the buckets in YBT's account:
   - `ybt-audio` (public via custom domain only)
   - `ybt-transcripts` (**private**: no r2.dev URL and no custom domain)

   Copy the old bucket's CORS policy onto `ybt-audio` (GET from `https://ybtshiurim.org` and `http://localhost:3000`).
2. [ ] **[YOU]** In YBT's account, start the copy at **R2 → Data Migration → Migrate files** (Super Slurper):
   - Source: **S3-compatible storage**
   - Endpoint: `https://<old R2_ACCOUNT_ID>.r2.cloudflarestorage.com`
   - Bucket: `shiurim-audio`
   - Keys: the existing `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` from `.env.local` (Super Slurper only reads with them)
   - Destination: `ybt-audio`, using the YBT R2 keys from Phase 1 step 10

   Start it and leave it running overnight.
3. [ ] **[CLAUDE]** Once the zone is active, attach **`audio.ybtshiurim.org`** as the custom domain of `ybt-audio`. Then add a **Configuration Rule** for that hostname that turns Browser Integrity Check off and sets Security Level to essentially off. Soniox and Gemini fetch audio from these URLs, so no bot challenges may sit in front of them. Bot Fight Mode stays **off** zone-wide (on the free plan it can't be excluded per hostname).
4. [ ] **[CLAUDE]** When Super Slurper reports done, run `r2-compare-buckets.mjs` (all 18,809+ keys present with matching sizes) and spot-check playback and Range requests on `audio.ybtshiurim.org`.

**Fallback if Super Slurper stalls or errors:** Claude can run the copy with `rclone` in a GitHub Actions job instead. That has datacenter bandwidth, takes roughly 1–3 h split across a couple of runners, and needs both sets of keys as repo secrets. A copy through your home connection would take days, so don't use it.

## Phase 4: cutover (one ~30-minute window, outside 11:00–13:30 UTC when the ingest crons run)

1. [ ] **[CLAUDE]** Run `verify-audio-urls.mjs --rebase-from <old r2.dev URL>` to prove every current URL already works on `audio.ybtshiurim.org`. Then run `r2-compare-buckets.mjs --copy-missing` to bring over anything uploaded to the old bucket since the big copy. Before changing the local `R2_*` values in `.env.local`, copy the old ones to `OLD_R2_*` so the compare script can still reach the old bucket.
2. [ ] **[CLAUDE]** Set the Vercel env vars (Production + Preview) through the Vercel connector. If the connector refuses, you set them in Vercel → Settings → Environment Variables:
   - `R2_ACCOUNT_ID`: YBT's account id
   - `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY`: the YBT keys
   - `R2_BUCKET_NAME` = `ybt-audio`
   - `R2_PUBLIC_URL` = `https://audio.ybtshiurim.org`
   - `R2_LEGACY_PUBLIC_URLS` = the old `pub-…r2.dev` URL
3. [ ] **[YOU]** Set the same five `R2_*` values as **GitHub → repo → Settings → Secrets and variables → Actions** secrets. They're used by the zoom-ingest, drive-ingest, dropbox-ingest, schneeweiss-daily-sync and r2-migration workflows. Claude can't do this step because the `gh` CLI isn't installed or logged in. If you run `winget install GitHub.cli` then `gh auth login`, Claude can do it for you.
4. [ ] **[CLAUDE]** Run `rewrite-audio-host.mjs` on `lectures.json` and the 348 `pending_lectures` rows. Commit and push to main; the deploy picks up the new env.
5. [ ] **[CLAUDE]** After the deploy, run `verify-audio-urls.mjs` (every URL must return 200) and test play, seek, download and offline download on the live site. Run `--copy-missing` once more for anything that landed in the old bucket during the window.
6. [ ] **[YOU]** Update Shiur_Transcriber's two hardcoded references to the old host (on that side).
7. [ ] **[CLAUDE]** Update `CLAUDE.md`, `README` and `API_CONTRACT.md` if it mentions the audio host, plus memory notes.

## Phase 5: transcript and search infrastructure **[CLAUDE]**, per Shiur_Transcriber Addendum 53

- [ ] `ybt-transcripts` private bucket (created in Phase 3), with a separate R2 key for the Shiur_Transcriber exporter, scoped to that bucket only. **[YOU]** create the key in R2 → Manage API Tokens.
- [ ] D1 database for chunk text + FTS5 keyword index.
- [ ] Vectorize index: 768 dimensions, metric per Addendum 53. Metadata indexes (for filtering, e.g. by rabbi or category) must be created **before** the first vectors are inserted.
- [ ] Credentials for Vercel `/api/chat` to query D1 and Vectorize, set as Vercel env vars. No Workers AI anywhere: the question is embedded with gemini-embedding-2 to match the exported vectors.

## Phase 6: later cleanup

- [ ] **Months from now**, when the old bucket's read traffic is near zero (see "Why the old bucket has to stay live") and the TTL backfill is done: delete `shiurim-audio` from your account, and drop `R2_LEGACY_PUBLIC_URLS` handling only if nothing references the old host. **[YOU]** You delete the bucket; Claude confirms nothing still points at it first.
- [ ] **Recommended: move the domain registration to YBT.** Right now the domain itself (the thing that expires 2027-05-18 and has to be renewed) sits in Eli's Vercel account. Even with DNS in YBT's Cloudflare account, whoever holds the registration ultimately controls the domain. There are two options:
  - **Transfer it into YBT's Cloudflare account** (Cloudflare Registrar, at-cost, about $10/yr for `.org`). Everything is then in one place YBT owns. **[YOU]**: at Vercel → Domains → `ybtshiurim.org`, use **Transfer out** to unlock the domain and get the auth code, then start the transfer in YBT's Cloudflare → Domain Registration → Transfer, and approve the confirmation email. Nameservers and DNS don't change, so the site doesn't go down. A transfer also adds a year to the registration (paid on YBT's card).
  - Or **move the Vercel project and domain into a YBT-owned Vercel team**, if YBT should own the hosting as well. That's a bigger, separate change (env vars, deploy hooks, GitHub integration); plan it on its own if wanted.
- [ ] **Until then: renewal.** Make sure auto-renew is on in Vercel and that the card on your Vercel account is valid, so the domain doesn't lapse on 2027-05-18.
