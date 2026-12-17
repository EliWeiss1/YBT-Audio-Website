/**
 * r2-compare-buckets.mjs
 *
 * YBT Cloudflare migration (docs/cloudflare-ybt-migration.md): compares the old
 * audio bucket (source) with the new one in YBT's account (destination). It
 * reports keys missing from the destination or with a different size, and with
 * --copy-missing it copies those over itself. Use it to verify the bulk
 * (Super Slurper) copy and to pick up stragglers uploaded after it.
 *
 * Usage (from shiurim-app/):
 *   node scripts/r2-compare-buckets.mjs                 # report only
 *   node scripts/r2-compare-buckets.mjs --copy-missing  # also copy what's missing/different
 *
 * Credentials (.env.local). Source = the OLD_R2_* vars, falling back to the R2_*
 * vars (which point at the old bucket until cutover). Destination = the YBT_* vars:
 *   OLD_R2_ACCOUNT_ID / OLD_R2_ACCESS_KEY_ID / OLD_R2_SECRET_ACCESS_KEY / OLD_R2_BUCKET_NAME
 *   YBT_CF_ACCOUNT_ID / YBT_R2_ACCESS_KEY_ID / YBT_R2_SECRET_ACCESS_KEY / YBT_R2_BUCKET_NAME (default ybt-audio)
 * Refuses to run if source and destination are the same account + bucket.
 */

import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { config } from 'dotenv'
import { S3Client, ListObjectsV2Command, GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3'

const __dirname = dirname(fileURLToPath(import.meta.url))
config({ path: join(__dirname, '../.env.local') })

const COPY = process.argv.includes('--copy-missing')
const CONCURRENCY = 4
const e = process.env

const src = {
  account: e.OLD_R2_ACCOUNT_ID || e.R2_ACCOUNT_ID,
  keyId: e.OLD_R2_ACCESS_KEY_ID || e.R2_ACCESS_KEY_ID,
  secret: e.OLD_R2_SECRET_ACCESS_KEY || e.R2_SECRET_ACCESS_KEY,
  bucket: e.OLD_R2_BUCKET_NAME || 'shiurim-audio',
}
const dst = {
  account: e.YBT_CF_ACCOUNT_ID,
  keyId: e.YBT_R2_ACCESS_KEY_ID,
  secret: e.YBT_R2_SECRET_ACCESS_KEY,
  bucket: e.YBT_R2_BUCKET_NAME || 'ybt-audio',
}
for (const [name, c] of [['source', src], ['destination', dst]]) {
  const missing = Object.entries(c).filter(([, v]) => !v).map(([k]) => k)
  if (missing.length) throw new Error(`${name} credentials incomplete (${missing.join(', ')}); see header comment`)
}
if (src.account === dst.account && src.bucket === dst.bucket) throw new Error('source and destination are the same bucket')

const client = c => new S3Client({
  region: 'auto',
  endpoint: `https://${c.account}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: c.keyId, secretAccessKey: c.secret },
})
const srcS3 = client(src)
const dstS3 = client(dst)

async function listAll(s3, bucket) {
  const map = new Map()
  let token
  do {
    const r = await s3.send(new ListObjectsV2Command({ Bucket: bucket, ContinuationToken: token }))
    for (const o of r.Contents ?? []) map.set(o.Key, o.Size)
    token = r.IsTruncated ? r.NextContinuationToken : undefined
  } while (token)
  return map
}

const gb = n => (n / 1e9).toFixed(2) + ' GB'

console.log(`source:      ${src.bucket} (account …${src.account.slice(-6)})`)
console.log(`destination: ${dst.bucket} (account …${dst.account.slice(-6)})`)
const [a, b] = await Promise.all([listAll(srcS3, src.bucket), listAll(dstS3, dst.bucket)])
const sum = m => [...m.values()].reduce((x, y) => x + y, 0)
console.log(`source:      ${a.size} objects, ${gb(sum(a))}`)
console.log(`destination: ${b.size} objects, ${gb(sum(b))}`)

const todo = []
for (const [key, size] of a) {
  if (!b.has(key)) todo.push({ key, size, why: 'missing' })
  else if (b.get(key) !== size) todo.push({ key, size, why: `size ${b.get(key)} ≠ ${size}` })
}
const extra = [...b.keys()].filter(k => !a.has(k))
console.log(`\nmissing/different in destination: ${todo.length} (${gb(todo.reduce((x, t) => x + t.size, 0))})`)
for (const t of todo.slice(0, 25)) console.log(`  ${t.why.padEnd(22)} ${t.key}`)
if (todo.length > 25) console.log(`  … and ${todo.length - 25} more`)
console.log(`only in destination (new uploads since cutover, fine): ${extra.length}`)

if (!COPY || todo.length === 0) {
  console.log(todo.length ? '\nRun with --copy-missing to copy them.' : '\n✓ Destination has every source object.')
  process.exit(0)
}

// Each object is streamed through this machine (GET from source → PUT to destination).
// Fine for stragglers; the bulk copy is Super Slurper's job (server-side).
let done = 0, failed = 0
const queue = [...todo]
async function worker() {
  for (let t = queue.shift(); t; t = queue.shift()) {
    try {
      const got = await srcS3.send(new GetObjectCommand({ Bucket: src.bucket, Key: t.key }))
      await dstS3.send(new PutObjectCommand({
        Bucket: dst.bucket,
        Key: t.key,
        Body: got.Body,
        ContentLength: got.ContentLength,
        ContentType: got.ContentType,
        CacheControl: got.CacheControl,
        ContentDisposition: got.ContentDisposition,
      }))
      done++
      console.log(`  copied (${done}/${todo.length}) ${t.key}`)
    } catch (err) {
      failed++
      console.error(`  FAILED ${t.key}: ${err.name}: ${err.message}`)
    }
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker))
console.log(`\nCopied ${done}, failed ${failed}.${failed ? ' Re-run to retry.' : ''}`)
process.exit(failed ? 1 : 0)
