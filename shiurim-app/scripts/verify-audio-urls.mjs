/**
 * verify-audio-urls.mjs
 *
 * YBT Cloudflare migration (docs/cloudflare-ybt-migration.md): sends a HEAD
 * request to every audioUrl in data/lectures.json that starts with --base and
 * reports any that don't answer 200. Run it after the cutover rewrite, or
 * before it with --base pointing at the new host and --rebase-from set to the
 * old one, to test the new domain against the current URLs before switching.
 *
 * Usage (from shiurim-app/):
 *   node scripts/verify-audio-urls.mjs                                    # base = https://audio.ybtshiurim.org
 *   node scripts/verify-audio-urls.mjs --rebase-from https://pub-….r2.dev # pre-cutover: test old URLs on the new host
 *   Options: --base <url>  --sample <N>  --concurrency <N> (default 24)
 */

import { readFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2)
const opt = (name, fallback) => {
  const i = args.indexOf(name)
  return i !== -1 && args[i + 1] ? args[i + 1] : fallback
}
const BASE = opt('--base', 'https://audio.ybtshiurim.org').replace(/\/$/, '')
const REBASE_FROM = opt('--rebase-from', '')?.replace(/\/$/, '')
const SAMPLE = parseInt(opt('--sample', '0'))
const CONCURRENCY = parseInt(opt('--concurrency', '24'))

const data = JSON.parse(readFileSync(join(__dirname, '../data/lectures.json'), 'utf8'))
const urls = new Set()
;(function walk(nodes) {
  for (const n of nodes ?? []) {
    for (const l of n.lectures ?? []) {
      const u = l.audioUrl ?? ''
      if (REBASE_FROM && u.startsWith(`${REBASE_FROM}/`)) urls.add(BASE + u.slice(REBASE_FROM.length))
      else if (u.startsWith(`${BASE}/`)) urls.add(u)
    }
    walk(n.children)
  }
})(data.categories)

let list = [...urls]
if (SAMPLE > 0) list = list.sort(() => Math.random() - 0.5).slice(0, SAMPLE)
console.log(`[verify-audio-urls] checking ${list.length} URL(s) on ${BASE} (concurrency ${CONCURRENCY})`)
if (list.length === 0) process.exit(1)

async function head(u) {
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await fetch(u, { method: 'HEAD' })
      if (r.status === 200 || attempt >= 3 || (r.status < 500 && r.status !== 429)) return r.status
    } catch (err) {
      if (attempt >= 3) return `ERR ${err.cause?.code ?? err.message}`
    }
    await new Promise(res => setTimeout(res, 1000 * attempt))
  }
}

const bad = []
let checked = 0
const queue = [...list]
async function worker() {
  for (let u = queue.shift(); u; u = queue.shift()) {
    const s = await head(u)
    if (s !== 200) bad.push({ u, s })
    if (++checked % 1000 === 0) console.log(`  ${checked}/${list.length}  (${bad.length} bad)`)
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker))

console.log(`\n${list.length - bad.length}/${list.length} OK`)
const byStatus = {}
for (const b of bad) byStatus[b.s] = (byStatus[b.s] ?? 0) + 1
if (bad.length) {
  console.log('failures by status:', byStatus)
  for (const b of bad.slice(0, 50)) console.log(`  ${b.s}  ${b.u}`)
  if (bad.length > 50) console.log(`  … and ${bad.length - 50} more`)
}
process.exit(bad.length ? 1 : 0)
