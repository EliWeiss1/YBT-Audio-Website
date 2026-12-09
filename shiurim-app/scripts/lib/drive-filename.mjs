// Pure helpers for the Google Drive ingest worker (scripts/drive-sync.mjs).
//
// Recordings land in Drive named `YYYY-MM-DD_<Rabbi>_<Title>.m4a`, e.g.
//   2026-02-25_RabbiBald_Megillah-Pirsumei-Nisah.m4a
//   2026-05-03_Rabbi-Elie-Feder_Omer-Shtei-Halechem-and-More.m4a
//   2026-03-04_RabbiBald_Minhag05_Afikoman01.m4a   (title itself contains "_")
// The rabbi token is inconsistently formatted (camelCase "RabbiBald" vs hyphenated
// "Rabbi-Zimmer"); title words are hyphen-separated. Kept dependency-free and tested
// in isolation (scripts/__tests__/drive-filename.test.mjs) so parsing can be validated
// against the real file list before anything is downloaded or uploaded.

const AUDIO_EXT_RE = /\.(m4a|mp4|mp3|mpga|wav|aac)$/i

// Accept ISO "2026-02-25" or compact "20260225"; return normalized YYYY-MM-DD or null.
function normalizeDate(seg) {
  let y, m, d
  const iso = seg.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  const compact = seg.match(/^(\d{4})(\d{2})(\d{2})$/)
  if (iso) [, y, m, d] = iso
  else if (compact) [, y, m, d] = compact
  else return null

  const year = +y, month = +m, day = +d
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  // Reject impossible days for the month (also catches 2026-02-30).
  const dt = new Date(Date.UTC(year, month - 1, day))
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) return null
  return `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

// Turn a hyphen/underscore-delimited title fragment into readable text.
function cleanTitle(fragment) {
  return fragment.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim()
}

// Parse a Drive filename into { ok, date, rabbiToken, title } or { ok:false, reason }.
export function parseDriveFilename(filename) {
  const base = String(filename).replace(AUDIO_EXT_RE, '')
  const parts = base.split('_')
  if (parts.length < 3) {
    return { ok: false, reason: `expected date_rabbi_title, got ${parts.length} underscore-segment(s)` }
  }

  const date = normalizeDate(parts[0])
  if (!date) return { ok: false, reason: `unparseable date segment "${parts[0]}"` }

  const rabbiToken = parts[1].trim()
  if (!rabbiToken) return { ok: false, reason: 'empty rabbi segment' }

  const title = cleanTitle(parts.slice(2).join(' '))
  if (!title) return { ok: false, reason: 'empty title after cleanup' }

  return { ok: true, date, rabbiToken, title }
}

// Accept "M-D-YY" or "M-D-YYYY" (1-2 digit month/day); return normalized YYYY-MM-DD or null.
function normalizeShortDate(seg) {
  const m = seg.match(/^(\d{1,2})-(\d{1,2})-(\d{2}|\d{4})$/)
  if (!m) return null
  const [, mo, d, yr] = m
  const year = yr.length === 2 ? `20${yr}` : yr
  return normalizeDate(`${year}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`)
}

// Rabbi Weiss's Masoret recordings use a different convention from the canonical
// date_rabbi_title form: `<Rabbi> - <Title> - Masoret[ - ]<M-D-YY>[ Edit]`, e.g.
//   Rabbi Weiss - Haggadah - Dayeinu - Masoret 3-22-26.m4a
//   Rabbi Weiss - Parshat Behar - ... 2025-2026 - Masoret - 5-10-26.m4a
// The date is sometimes omitted entirely (title just ends "- Masoret") — callers should
// fall back to the file's Drive creation time when `date` comes back null.
// A season label ("2026-2027") may trail the marker instead of a date — it's skipped, not
// treated as a date (the 2026-12-08 "Rachel naming Yosef - Masoret - 2026-2027" file).
const MASORET_SUFFIX_RE = /^(.*)-\s*Masoret\b[\s-]*(?:\d{4}-\d{4}\b[\s-]*)?(\d{1,2}-\d{1,2}-(?:\d{4}|\d{2}))?\s*(?:edit)?\s*$/i

export function parseMasoretFilename(filename) {
  const base = String(filename).replace(AUDIO_EXT_RE, '').trim()
  const m = base.match(MASORET_SUFFIX_RE)
  if (!m) return { ok: false, reason: 'no "- Masoret" marker found' }

  let head = m[1].replace(/\s+/g, ' ').trim()
  // Newer files put the date BEFORE the marker: "<Rabbi> - <Title> - 11-8-26 - Masoret".
  // Strip that trailing date off the title and use it (only when nothing followed the marker).
  let leadingDate = null
  if (!m[2]) {
    const t = head.match(/^(.*?)\s*-\s*(\d{1,2}-\d{1,2}-(?:\d{4}|\d{2}))$/)
    if (t && normalizeShortDate(t[2])) { head = t[1].trim(); leadingDate = normalizeShortDate(t[2]) }
  }
  const sep = head.indexOf(' - ')
  if (sep < 0) return { ok: false, reason: 'no "Rabbi - Title" separator before the Masoret marker' }

  const rabbiToken = head.slice(0, sep).trim()
  const title = head.slice(sep + 3).replace(/\s+/g, ' ').trim()
  if (!rabbiToken) return { ok: false, reason: 'empty rabbi segment' }
  if (!title) return { ok: false, reason: 'empty title after cleanup' }

  let date = leadingDate
  if (m[2]) {
    date = normalizeShortDate(m[2])
    if (!date) return { ok: false, reason: `unparseable date segment "${m[2]}"` }
  }

  return { ok: true, date, rabbiToken, title }
}

// Derive a display speaker name from the rabbi token. An override map (raw token OR
// normalized-name keys, case-insensitive) wins when present — mirrors data/sender-rabbi-map.json.
export function normalizeSpeaker(rabbiToken, overrideMap = {}) {
  const lookup = {}
  for (const [k, v] of Object.entries(overrideMap)) lookup[k.toLowerCase()] = v

  if (lookup[rabbiToken.toLowerCase()]) return lookup[rabbiToken.toLowerCase()]

  const normalized = rabbiToken
    .replace(/-+/g, ' ')            // hyphens → spaces
    .replace(/([a-z])([A-Z])/g, '$1 $2') // camelCase boundary → space ("RabbiBald" → "Rabbi Bald")
    .replace(/\s+/g, ' ')
    .trim()

  return lookup[normalized.toLowerCase()] ?? normalized
}

// URL/key-safe slug for the R2 object key, e.g. "Rabbi Bald" → "rabbi-bald".
export function speakerSlug(speaker) {
  return String(speaker)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

const words = (s) => String(s).toLowerCase().split(/\s+/).filter(Boolean)
const isSubset = (a, b) => { const set = new Set(b); return a.length > 0 && a.every(w => set.has(w)) }

// Drop a "Name - Topic" folder suffix so root folders name the speaker:
// "Rabbi Bald - Gemara" → "Rabbi Bald"; per-rabbi subfolders ("Rabbi Zimmer") pass through.
export function folderSpeaker(folderLabel) {
  const i = String(folderLabel).indexOf(' - ')
  return (i >= 0 ? String(folderLabel).slice(0, i) : String(folderLabel)).trim()
}

// Resolve the display speaker from BOTH the filename token and the containing folder.
// The folder name is authoritative (the filename token is inconsistently formatted and
// sometimes wrong — e.g. a `date_Title_Speaker` file), but when the token is a more
// specific version of the same name (folder "Rabbi Feder" ⊂ token "Rabbi Elie Feder")
// the token wins. An override map (raw token / folder / normalized, case-insensitive) beats both.
export function resolveSpeaker(rabbiToken, folderLabel, overrideMap = {}) {
  const lookup = {}
  for (const [k, v] of Object.entries(overrideMap)) lookup[k.toLowerCase()] = v

  const fromToken = normalizeSpeaker(rabbiToken)
  const fromFolder = folderSpeaker(folderLabel)
  for (const key of [rabbiToken, folderLabel, fromToken, fromFolder]) {
    if (key && lookup[key.toLowerCase()]) return lookup[key.toLowerCase()]
  }
  if (!fromFolder) return fromToken

  const fw = words(fromFolder), tw = words(fromToken)
  if (isSubset(fw, tw)) return fromToken   // folder ⊆ token → token is more specific
  if (isSubset(tw, fw)) return fromFolder  // token ⊆ folder → folder is more specific
  return fromFolder                        // they disagree → trust the folder
}

// True when the parsed title is just the speaker's name — a sign the filename is
// misordered (date_Title_Speaker instead of date_Speaker_Title), so it should be flagged.
export function titleLooksMisordered(title, speaker) {
  const norm = (s) => String(s).toLowerCase().replace(/\s+/g, ' ').trim()
  return norm(title) === norm(speaker) && norm(title).length > 0
}

const AUDIO_EXT_ONLY = /\.(m4a|mp3|wav|aac|mpga)$/i
const VIDEO_EXT_ONLY = /\.(mp4|mov|m4v)$/i
export const isAudioFile = (name) => AUDIO_EXT_ONLY.test(name)
export const isVideoFile = (name) => VIDEO_EXT_ONLY.test(name)

// The rabbis often upload the same shiur twice (an .m4a AND an .mp4 screen recording).
// We only serve audio, so drop the video when an audio sibling exists for the same
// folder + date. `files` is [{ name, folder, ... }]; returns { kept, dropped }.
export function dedupePreferAudio(files) {
  const keyOf = (f) => {
    const p = parseDriveFilename(f.name)
    return p.ok ? `${f.folder} ${p.date}` : null
  }
  const audioKeys = new Set()
  for (const f of files) {
    if (isAudioFile(f.name)) { const k = keyOf(f); if (k) audioKeys.add(k) }
  }
  const kept = [], dropped = []
  for (const f of files) {
    const k = keyOf(f)
    if (isVideoFile(f.name) && k && audioKeys.has(k)) dropped.push(f)
    else kept.push(f)
  }
  return { kept, dropped }
}
