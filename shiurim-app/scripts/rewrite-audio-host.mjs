/**
 * rewrite-audio-host.mjs
 *
 * Cutover step of the YBT Cloudflare migration (docs/cloudflare-ybt-migration.md):
 * swaps the audio host prefix on every audio URL we control. Only the host changes.
 * Object keys (paths) are identical in the new bucket, so the rest of each URL,
 * percent-encoding included, is left byte-for-byte untouched.
 *
 *   1. data/lectures.json: textual prefix swap (keeps the file's formatting, so
 *      the git diff is exactly the changed URLs)
 *   2. Supabase pending_lectures.audio_url (rows from the live ingest pipelines;
 *      generate-node-data folds them into the site at build time)
 *
 * Usage (from shiurim-app/):
 *   node scripts/rewrite-audio-host.mjs --dry-run      # counts only, writes nothing
 *   node scripts/rewrite-audio-host.mjs                # do it
 *   Options: --from <url> --to <url> --skip-supabase
 *
 * Defaults: --from = the old public r2.dev bucket, --to = https://audio.ybtshiurim.org
 * Needs NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY (from .env.local) unless --skip-supabase.
 * Safe to re-run: already-rewritten URLs no longer match --from.
 */

import { readFileSync, writeFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { config } from 'dotenv'

const __dirname = dirname(fileURLToPath(import.meta.url))
config({ path: join(__dirname, '../.env.local') })

const args = process.argv.slice(2)
const flag = name => args.includes(name)
const opt = (name, fallback) => {
  const i = args.indexOf(name)
  return i !== -1 && args[i + 1] ? args[i + 1] : fallback
}

const FROM = opt('--from', 'https://pub-f7e468cb523143d080b0a917b25420fd.r2.dev').replace(/\/$/, '')
const TO = opt('--to', 'https://audio.ybtshiurim.org').replace(/\/$/, '')
const DRY = flag('--dry-run')
const SKIP_SUPABASE = flag('--skip-supabase')

if (FROM === TO) throw new Error('--from and --to are the same')
console.log(`[rewrite-audio-host] ${FROM}/  →  ${TO}/${DRY ? '   (DRY RUN)' : ''}`)

// ─── 1. lectures.json ────────────────────────────────────────────────────────
const DATA_PATH = join(__dirname, '../data/lectures.json')
const text = readFileSync(DATA_PATH, 'utf8')
// Match only where the old base starts a JSON string value: `"https://pub-…r2.dev/`
const needle = `"${FROM}/`
const count = text.split(needle).length - 1
const out = text.split(needle).join(`"${TO}/`)
JSON.parse(out) // must still be valid JSON
const stillOld = out.split(FROM).length - 1
console.log(`lectures.json: ${count} URL(s) rewritten; ${stillOld} remaining mention(s) of the old host`)
if (!DRY && count > 0) writeFileSync(DATA_PATH, out, 'utf8')

// ─── 2. Supabase pending_lectures ────────────────────────────────────────────
if (SKIP_SUPABASE) {
  console.log('pending_lectures: skipped (--skip-supabase)')
} else {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new Error('NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing (or pass --skip-supabase)')
  const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }

  // like.<prefix>* : PostgREST `*` is the LIKE wildcard. Escape LIKE metacharacters in the prefix.
  const likePrefix = encodeURIComponent(`${FROM}/`.replace(/[\\%_]/g, m => '\\' + m))
  const rows = []
  for (let offset = 0; ; offset += 1000) {
    const r = await fetch(
      `${url}/rest/v1/pending_lectures?select=id,audio_url&audio_url=like.${likePrefix}*&order=id&offset=${offset}&limit=1000`,
      { headers },
    )
    if (!r.ok) throw new Error(`select failed: ${r.status} ${await r.text()}`)
    const page = await r.json()
    rows.push(...page)
    if (page.length < 1000) break
  }
  console.log(`pending_lectures: ${rows.length} row(s) to rewrite`)

  if (!DRY) {
    let done = 0
    for (const row of rows) {
      const next = TO + row.audio_url.slice(FROM.length)
      const r = await fetch(`${url}/rest/v1/pending_lectures?id=eq.${encodeURIComponent(row.id)}`, {
        method: 'PATCH',
        headers: { ...headers, Prefer: 'return=minimal' },
        body: JSON.stringify({ audio_url: next }),
      })
      if (!r.ok) throw new Error(`update ${row.id} failed: ${r.status} ${await r.text()}`)
      done++
    }
    console.log(`pending_lectures: ${done} row(s) updated`)
  }
}

console.log(DRY ? '\nDry run: nothing written.' : '\nDone. Commit data/lectures.json and deploy.')
