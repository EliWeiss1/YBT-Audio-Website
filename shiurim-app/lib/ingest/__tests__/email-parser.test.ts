import { describe, it, expect } from 'vitest'
import { parseIngestEmail } from '../email-parser'

// Minimal raw MIME fixture — real emails will be multipart/alternative; this
// covers the happy path. Edge-case fixtures added below.
const FIXTURE_FULL = `From: rabbi@example.com
To: shiurim@ybt.org
Date: Wed, 15 Jan 2025 10:30:00 +0000
Subject: Fwd: Recording Ready
Content-Type: text/plain; charset=utf-8

Bava Kamma 34a — Damages for Fire
Rabbi Weiss
Covers the halacha of aish mamono

---------- Forwarded message ---------
From: no-reply@zoom.us

Your recording is ready.
Join URL: https://zoom.us/rec/share/ABCDEF123456
`

const FIXTURE_NO_RABBI = `From: known@yeshiva.edu
To: shiurim@ybt.org
Date: Thu, 16 Jan 2025 08:00:00 +0000
Subject: Fwd: Recording Ready
Content-Type: text/plain; charset=utf-8

Shabbos 10b — Kavod Shabbat

---------- Forwarded message ---------
From: no-reply@zoom.us

Join URL: https://zoom.us/rec/share/XYZ789
`

const FIXTURE_KNOWN_SENDER_NO_RABBI_LINE = `From: efeder@ybt.org
To: shiurim@ybt.org
Date: Thu, 16 Jan 2025 08:00:00 +0000
Subject: Fwd: Recording Ready
Content-Type: text/plain; charset=utf-8

Shabbos 10b — Kavod Shabbat

---------- Forwarded message ---------
From: no-reply@zoom.us

Join URL: https://zoom.us/rec/share/XYZ789
`

// A known sender types a title on line 1 and a description on line 2 without
// including their name. Line 2 has more than 4 words, so it's read as the
// description (no rabbi's name is that long) and the rabbi comes from the map.
const FIXTURE_LINE2_LONG_DESCRIPTION = `From: efeder@ybt.org
To: shiurim@ybt.org
Date: Thu, 16 Jan 2025 08:00:00 +0000
Subject: Fwd: Recording Ready
Content-Type: text/plain; charset=utf-8

Shabbos 10b — Kavod Shabbat
An in-depth look at the halachos of honoring Shabbos

---------- Forwarded message ---------
From: no-reply@zoom.us

Join URL: https://zoom.us/rec/share/XYZ789
`

const FIXTURE_NO_PREAMBLE = `From: unknown@gmail.com
To: shiurim@ybt.org
Date: Fri, 17 Jan 2025 09:00:00 +0000
Subject: Meeting assets are ready
Content-Type: text/plain; charset=utf-8

---------- Forwarded message ---------
From: no-reply@zoom.us

Join URL: https://zoom.us/rec/share/NOID
`

const FIXTURE_MULTI_ZOOM = `From: rabbi@example.com
To: shiurim@ybt.org
Date: Sat, 18 Jan 2025 09:00:00 +0000
Subject: Fwd: Recording Ready
Content-Type: text/plain; charset=utf-8

Multi-link test
Rabbi Test

---------- Forwarded message ---------
Join URL: https://zoom.us/rec/share/FIRST
Additional: https://zoom.us/rec/share/SECOND
`

const FIXTURE_LABELED = `From: rabbi@example.com
To: shiurim@ybt.org
Date: Wed, 15 Jan 2025 10:30:00 +0000
Subject: Fwd: Recording Ready
Content-Type: text/plain; charset=utf-8

Title: Bava Kamma 34a — Damages for Fire
Rabbi: Rabbi Weiss
Description: Covers the halacha of aish mamono

---------- Forwarded message ---------
From: no-reply@zoom.us

Join URL: https://zoom.us/rec/share/ABCDEF123456
`

// Real Apple Mail double-forward: Feder → Akiva/Hillel → shiurim@, each hop
// nesting "Begin forwarded message:" (no dashes) one level deeper than the last.
const FIXTURE_APPLE_MAIL_NESTED = `From: hillel@example.com
To: shiurim@ybt.org
Date: Wed, 3 Jun 2026 09:00:00 +0000
Subject: Fwd: Fwd: Meeting assets for Rabbi Feder's Shiur are ready!
Content-Type: text/plain; charset=utf-8

Shiur title here

Begin forwarded message:

From: Rabbi Elie Feder <efeder@ybt.org>
Date: May 31, 2026 at 12:27:52 PM EDT
To: Akiva Kreiger <akiva.krieger@gmail.com>, Hillel Wolf <wolfy12@gmail.com>
Subject: Fwd: Meeting assets for Rabbi Feder's Shiur are ready!

The philosophy of achilas kodshim
Hillel Wolf

Begin forwarded message:

From: Zoom <no-reply@zoom.us>
Date: May 31, 2026 at 11:49:52 AM EDT
To: efeder@ybt.org
Subject: Meeting assets for Rabbi Feder's Shiur are ready!

Meeting assets for Rabbi Feder's Shiur are ready!

Recording
Duration: 01:04:41
Shareable link: https://us06web.zoom.us/rec/share/k1kAMSoaYz69KK_qfmh0kuWXBDp9ltWJxpdWoCpwYcG5AnCRd52pT0h5FUBytrj0.MRJwbVGc0tcOx-Ak
View in Zoom

Thank you for choosing Zoom,
The Zoom Team
`

// Apple Mail inline-forwards of Zoom's rich HTML email are often HTML-ONLY —
// no text/plain alternative at all (mailparser then leaves both `text` and
// `textAsHtml` undefined). This is exactly what Rabbi Feder's live tests sent
// on 2026-07-05/06; all three failed `no_title` because the parser only read
// the text part. The title is deliberately >80 chars to pin html-to-text's
// wordwrap OFF (wrapping would spill the title onto line 2, which the
// positional parser would misread as the rabbi's name).
const FIXTURE_APPLE_MAIL_HTML_ONLY = [
  'From: Rabbi Elie Feder <efeder@ybt.org>',
  'To: shiurim@ybtshiurim.org',
  'Date: Sun, 5 Jul 2026 21:56:38 -0400',
  "Subject: Fwd: Meeting assets for Rabbi Feder's Shiur are ready!",
  'MIME-Version: 1.0',
  'Content-Type: multipart/alternative; boundary=APPLE-BOUNDARY',
  '',
  '--APPLE-BOUNDARY',
  'Content-Type: text/html; charset=utf-8',
  '',
  '<html><body>',
  '<div>How Do We Balance Hashem&#8217;s Hashgachah and the Laws of Nature? The Middle Path of Tefillah and Gratitude</div>',
  '<br><div>Begin forwarded message:</div>',
  '<blockquote type="cite">',
  '<div>From: Zoom &lt;no-reply@zoom.us&gt;</div>',
  '<div>Date: July 2, 2026 at 7:46:02 PM EDT</div>',
  '<div>To: efeder@ybt.org</div>',
  "<div>Subject: Meeting assets for Rabbi Feder's Shiur are ready!</div>",
  '<div><a href="https://us06web.zoom.us/rec/share/k1kAMSoaYz69KK_qfmh0kuWXBDp9ltWJxpdWoCpwYcG5AnCRd52pT0h5FUBytrj0.MRJwbVGc0tcOx-Ak">View recording</a></div>',
  '</blockquote>',
  '</body></html>',
  '--APPLE-BOUNDARY--',
  '',
].join('\r\n')

// Gmail forward: multipart/alternative carrying BOTH a text/plain and a
// text/html part. Gmail HARD-WRAPS the plain-text part at ~70 columns, so a long
// shiur title spans two physical lines there — while the html part keeps the
// whole typed line in a single <div>. This is Rabbi Feder's shiur as the owner
// actually forwarded it on 2026-07-07: the title wrapped after "The Middle", so
// positional parsing read "Path of Tefillah and Gratitude" as the rabbi and
// "Rabbi E. Feder" as the description (shiur INGEST-20260707-875023). The html
// part must win so the title stays intact.
const FULL_TITLE =
  'How Do We Balance Hashem’s Hashgachah and the Laws of Nature? The Middle Path of Tefillah and Gratitude'
const FIXTURE_GMAIL_WRAPPED_TITLE = [
  'From: Eliezer Weiss <eliisaweiss@gmail.com>',
  'To: shiurim@ybtshiurim.org',
  'Date: Mon, 7 Jul 2026 01:27:00 +0000',
  "Subject: Fwd: Meeting assets for Rabbi Feder's Shiur are ready!",
  'MIME-Version: 1.0',
  'Content-Type: multipart/alternative; boundary=GMAIL-B',
  '',
  '--GMAIL-B',
  'Content-Type: text/plain; charset=UTF-8',
  '',
  // hard-wrapped title (two physical lines), then rabbi, then Gmail forward
  'How Do We Balance Hashem’s Hashgachah and the Laws of Nature? The Middle',
  'Path of Tefillah and Gratitude',
  'Rabbi E. Feder',
  '',
  '---------- Forwarded message ---------',
  'From: Rabbi Elie Feder <efeder@ybt.org>',
  'Date: Sun, Jul 5, 2026 at 9:56 PM',
  'Shareable link: https://us06web.zoom.us/rec/share/GmAiL123.abc',
  '',
  '--GMAIL-B',
  'Content-Type: text/html; charset=UTF-8',
  '',
  `<div>${FULL_TITLE.replace(/’/g, '&#8217;')}</div><div>Rabbi E. Feder</div>` +
    '<div><br></div><div>---------- Forwarded message ---------</div>' +
    '<div>From: Rabbi Elie Feder &lt;efeder@ybt.org&gt;</div>' +
    '<div>Date: Sun, Jul 5, 2026 at 9:56 PM</div>' +
    '<div><a href="https://us06web.zoom.us/rec/share/GmAiL123.abc">Shareable link</a></div>',
  '--GMAIL-B--',
  '',
].join('\r\n')

// A rebbe stopped/restarted recording mid-shiur and wants the clips joined into
// one shiur — signalled by a bare `merge` keyword line under the usual preamble.
const FIXTURE_MERGE = `From: rabbi@example.com
To: shiurim@ybt.org
Date: Wed, 15 Jan 2025 10:30:00 +0000
Subject: Fwd: Recording Ready
Content-Type: text/plain; charset=utf-8

Bava Kamma 34a — Damages for Fire
Rabbi Weiss
Covers the halacha of aish mamono
merge

---------- Forwarded message ---------
From: no-reply@zoom.us

Join URL: https://zoom.us/rec/share/ABCDEF123456
`

// Real-world layout (Rabbi Feder, Dec 2026): the keyword sits right under the rabbi line
// and the description — two paragraphs — comes BELOW it. `merge` takes no lines of its
// own, so the lines after it are the description.
const FIXTURE_MERGE_DESC_BELOW = `From: efeder@ybt.org
To: shiurim@ybtshiurim.org
Date: Wed, 09 Dec 2026 02:21:29 +0000
Subject: Fwd: Meeting assets for Rabbi Feder's Shiur are ready!
Content-Type: text/plain; charset=utf-8

The Name and Haftorah of Chanukah
Rabbi Feder
merge
Three reasons are given for the name Chanukah.

What is the connection to the haftorah from Zechariah?


Begin forwarded message:

From: Zoom <no-reply@zoom.us>
Date: December 8, 2026 at 9:17:43 PM EST

Shareable link: https://us06web.zoom.us/rec/share/ABCDEF123456
`

// Two distinct shiurim in one recording session — `separate` keyword, then the
// remaining titles one per line (line 1 is reused as the first shiur's title).
const FIXTURE_SEPARATE = `From: rabbi@example.com
To: shiurim@ybt.org
Date: Wed, 15 Jan 2025 10:30:00 +0000
Subject: Fwd: Recording Ready
Content-Type: text/plain; charset=utf-8

Bava Kamma 12a
Rabbi Weiss
Damages for fire
separate
Bava Kamma 12b

---------- Forwarded message ---------
From: no-reply@zoom.us

Join URL: https://zoom.us/rec/share/ABCDEF123456
`

// Separate with the optional rabbi/description lines omitted — the keyword lands
// right under the title. It must still be recognized by its text (not misread as
// the rabbi), which is why detection is by keyword, not fixed line number.
const FIXTURE_SEPARATE_MINIMAL = `From: rabbi@example.com
To: shiurim@ybt.org
Date: Wed, 15 Jan 2025 10:30:00 +0000
Subject: Fwd: Recording Ready
Content-Type: text/plain; charset=utf-8

Bava Kamma 12a
separate
Bava Kamma 12b

---------- Forwarded message ---------
From: no-reply@zoom.us

Join URL: https://zoom.us/rec/share/ABCDEF123456
`

// `separate` with no title after the keyword — nothing to split into, so it fails.
const FIXTURE_SEPARATE_NO_TITLES = `From: rabbi@example.com
To: shiurim@ybt.org
Date: Wed, 15 Jan 2025 10:30:00 +0000
Subject: Fwd: Recording Ready
Content-Type: text/plain; charset=utf-8

Bava Kamma 12a
Rabbi Weiss
separate

---------- Forwarded message ---------
From: no-reply@zoom.us

Join URL: https://zoom.us/rec/share/ABCDEF123456
`

// The first recording was a mistake — keep only the second via `only 2`.
const FIXTURE_PICK = `From: rabbi@example.com
To: shiurim@ybt.org
Date: Wed, 15 Jan 2025 10:30:00 +0000
Subject: Fwd: Recording Ready
Content-Type: text/plain; charset=utf-8

Bava Kamma 12a
Rabbi Weiss
Damages for fire
only 2

---------- Forwarded message ---------
From: no-reply@zoom.us

Join URL: https://zoom.us/rec/share/ABCDEF123456
`

// Rabbi Fistel doesn't get a Zoom notification to forward — he just pastes the
// share link directly under the title, with no rabbi/description line and no
// forwarded-message wrapper at all.
const FIXTURE_BARE_LINK_KNOWN_SENDER = `From: davidfistelcpa@gmail.com
To: shiurim@ybt.org
Date: Wed, 15 Jan 2025 10:30:00 +0000
Subject: Shmuel II Perek 19 - 20
Content-Type: text/plain; charset=utf-8

Shmuel II Perek 19 - 20

https://us06web.zoom.us/rec/share/xyAdDVTF7IbZOtRBkg_TWDRePYAorDzJBneP4BU6IuxlVjfS8gmPZkELxxl8P4KJ.GnlBHpsXamckVskp?from=hub
`

describe('parseIngestEmail', () => {
  it('does not misread a bare pasted share link as the rabbi/description, and resolves the sender map', async () => {
    const result = await parseIngestEmail(Buffer.from(FIXTURE_BARE_LINK_KNOWN_SENDER))
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.title).toBe('Shmuel II Perek 19 - 20')
      expect(result.data.rabbi).toBe('Rabbi Fistel')
      expect(result.data.description).toBe('')
      expect(result.data.recordingUrl).toBe(
        'https://us06web.zoom.us/rec/share/xyAdDVTF7IbZOtRBkg_TWDRePYAorDzJBneP4BU6IuxlVjfS8gmPZkELxxl8P4KJ.GnlBHpsXamckVskp'
      )
      // No forwarded Zoom header to date it from — falls back to the email's own Date header.
      expect(result.data.date).toBe('2025-01-15')
    }
  })


  it('parses an `only N` keyword into multi.mode = pick with the 1-based index', async () => {
    const result = await parseIngestEmail(Buffer.from(FIXTURE_PICK))
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.title).toBe('Bava Kamma 12a')
      expect(result.data.rabbi).toBe('Rabbi Weiss')
      expect(result.data.description).toBe('Damages for fire')
      expect(result.data.multi).toEqual({ mode: 'pick', titles: ['Bava Kamma 12a'], index: 2 })
    }
  })

  it('parses a `merge` keyword into multi.mode = merge, leaving title/rabbi/description positional', async () => {
    const result = await parseIngestEmail(Buffer.from(FIXTURE_MERGE))
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.title).toBe('Bava Kamma 34a — Damages for Fire')
      expect(result.data.rabbi).toBe('Rabbi Weiss')
      expect(result.data.description).toBe('Covers the halacha of aish mamono')
      expect(result.data.multi).toEqual({ mode: 'merge', titles: ['Bava Kamma 34a — Damages for Fire'] })
    }
  })

  it('takes lines typed BELOW a `merge` keyword as the description', async () => {
    const result = await parseIngestEmail(Buffer.from(FIXTURE_MERGE_DESC_BELOW))
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.title).toBe('The Name and Haftorah of Chanukah')
      expect(result.data.rabbi).toBe('Rabbi Feder')
      expect(result.data.description).toBe(
        'Three reasons are given for the name Chanukah. What is the connection to the haftorah from Zechariah?',
      )
      expect(result.data.multi).toEqual({ mode: 'merge', titles: ['The Name and Haftorah of Chanukah'] })
    }
  })

  it('parses a `separate` keyword: line 1 is the first title, lines after the keyword are the rest', async () => {
    const result = await parseIngestEmail(Buffer.from(FIXTURE_SEPARATE))
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.title).toBe('Bava Kamma 12a')
      expect(result.data.rabbi).toBe('Rabbi Weiss')
      expect(result.data.description).toBe('Damages for fire')
      expect(result.data.multi).toEqual({ mode: 'separate', titles: ['Bava Kamma 12a', 'Bava Kamma 12b'] })
    }
  })

  it('recognizes the keyword even when rabbi/description are omitted (does not misread it as the rabbi)', async () => {
    const result = await parseIngestEmail(Buffer.from(FIXTURE_SEPARATE_MINIMAL))
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.title).toBe('Bava Kamma 12a')
      expect(result.data.rabbi).toBe('') // unknown sender, no line 2 — NOT 'separate'
      expect(result.data.multi).toEqual({ mode: 'separate', titles: ['Bava Kamma 12a', 'Bava Kamma 12b'] })
    }
  })

  it('fails with no_separate_titles when `separate` has no title after the keyword', async () => {
    const result = await parseIngestEmail(Buffer.from(FIXTURE_SEPARATE_NO_TITLES))
    expect(result).toEqual({ ok: false, reason: 'no_separate_titles', senderEmail: 'rabbi@example.com', subject: 'Fwd: Recording Ready' })
  })

  it('leaves multi undefined when no keyword is present', async () => {
    const result = await parseIngestEmail(Buffer.from(FIXTURE_FULL))
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.data.multi).toBeUndefined()
  })

  it('keeps a long title intact from a Gmail forward whose plain-text part hard-wraps it', async () => {
    const result = await parseIngestEmail(Buffer.from(FIXTURE_GMAIL_WRAPPED_TITLE))
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.title).toBe(FULL_TITLE)
      expect(result.data.rabbi).toBe('Rabbi E. Feder')
      expect(result.data.recordingUrl).toBe('https://us06web.zoom.us/rec/share/GmAiL123.abc')
    }
  })

  it('parses an HTML-only Apple Mail forward (no text/plain part) — title, recording URL, and nested Zoom date', async () => {
    const result = await parseIngestEmail(Buffer.from(FIXTURE_APPLE_MAIL_HTML_ONLY))
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.title).toBe(
        'How Do We Balance Hashem’s Hashgachah and the Laws of Nature? The Middle Path of Tefillah and Gratitude'
      )
      expect(result.data.recordingUrl).toBe(
        'https://us06web.zoom.us/rec/share/k1kAMSoaYz69KK_qfmh0kuWXBDp9ltWJxpdWoCpwYcG5AnCRd52pT0h5FUBytrj0.MRJwbVGc0tcOx-Ak'
      )
      expect(result.data.date).toBe('2026-07-02')
      expect(result.data.rabbi).toBe('Rabbi Feder') // from sender-rabbi-map, no line 2
    }
  })

  it('extracts the title from an Apple Mail double-forward and dates it from the nested Zoom header, not the outer send date', async () => {
    const result = await parseIngestEmail(Buffer.from(FIXTURE_APPLE_MAIL_NESTED))
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.title).toBe('Shiur title here')
      expect(result.data.date).toBe('2026-05-31')
      expect(result.data.senderEmail).toBe('hillel@example.com')
    }
  })


  it('extracts all fields positionally: title/rabbi/description on lines 1-3', async () => {
    const result = await parseIngestEmail(Buffer.from(FIXTURE_FULL))
    expect(result).toEqual({
      ok: true,
      data: {
        title: 'Bava Kamma 34a — Damages for Fire',
        rabbi: 'Rabbi Weiss',
        description: 'Covers the halacha of aish mamono',
        recordingUrl: 'https://zoom.us/rec/share/ABCDEF123456',
        date: '2025-01-15',
        senderEmail: 'rabbi@example.com',
      },
    })
  })

  it('leaves rabbi empty when line 2 is absent and sender is unknown', async () => {
    const result = await parseIngestEmail(Buffer.from(FIXTURE_NO_RABBI))
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.rabbi).toBe('')
      expect(result.data.title).toBe('Shabbos 10b — Kavod Shabbat')
      expect(result.data.senderEmail).toBe('known@yeshiva.edu')
    }
  })

  it('falls back to the sender-rabbi map when line 2 is absent and sender is known', async () => {
    const result = await parseIngestEmail(Buffer.from(FIXTURE_KNOWN_SENDER_NO_RABBI_LINE))
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.data.rabbi).toBe('Rabbi Feder')
  })

  it('treats a line 2 with more than 4 words as the description, pulling the rabbi from the sender map', async () => {
    const result = await parseIngestEmail(Buffer.from(FIXTURE_LINE2_LONG_DESCRIPTION))
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.title).toBe('Shabbos 10b — Kavod Shabbat')
      expect(result.data.rabbi).toBe('Rabbi Feder') // from sender-rabbi-map, not line 2
      expect(result.data.description).toBe('An in-depth look at the halachos of honoring Shabbos')
    }
  })

  it('always treats line 2 as the description for Rabbi Fistel, even when short', async () => {
    const email = FIXTURE_LINE2_LONG_DESCRIPTION
      .replace('efeder@ybt.org', 'davidfistelcpa@gmail.com')
      .replace('An in-depth look at the halachos of honoring Shabbos', 'Hilchos Shabbos')
    const result = await parseIngestEmail(Buffer.from(email))
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.rabbi).toBe('Rabbi Fistel')
      expect(result.data.description).toBe('Hilchos Shabbos')
    }
  })

  it('still accepts legacy Title:/Rabbi:/Description: labels', async () => {
    const result = await parseIngestEmail(Buffer.from(FIXTURE_LABELED))
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.title).toBe('Bava Kamma 34a — Damages for Fire')
      expect(result.data.rabbi).toBe('Rabbi Weiss')
      expect(result.data.description).toBe('Covers the halacha of aish mamono')
    }
  })

  it('returns a no_title failure when the preamble is empty, ignoring the Zoom-generated Subject', async () => {
    const result = await parseIngestEmail(Buffer.from(FIXTURE_NO_PREAMBLE))
    expect(result).toEqual({ ok: false, reason: 'no_title', senderEmail: 'unknown@gmail.com', subject: 'Meeting assets are ready' })
  })

  it('returns a no_recording_url failure when no link is found', async () => {
    const fixture = `From: rabbi@example.com
To: shiurim@ybt.org
Date: Wed, 15 Jan 2025 10:30:00 +0000
Subject: Fwd: Recording Ready
Content-Type: text/plain; charset=utf-8

Berachos 5a
Rabbi Cohen
`
    const result = await parseIngestEmail(Buffer.from(fixture))
    expect(result).toEqual({ ok: false, reason: 'no_recording_url', senderEmail: 'rabbi@example.com', subject: 'Fwd: Recording Ready' })
  })

  it('uses only the first zoom share URL when multiple are present', async () => {
    const result = await parseIngestEmail(Buffer.from(FIXTURE_MULTI_ZOOM))
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.data.recordingUrl).toBe('https://zoom.us/rec/share/FIRST')
  })

  it('extracts a Dropbox link as the recording URL', async () => {
    const fixture = `From: rabbi@example.com
To: shiurim@ybt.org
Date: Wed, 15 Jan 2025 10:30:00 +0000
Subject: Shiur recording
Content-Type: text/plain; charset=utf-8

Berachos 5a
Rabbi Cohen
On suffering

Recording: https://www.dropbox.com/s/abc123/shiur.mp3?dl=0
`
    const result = await parseIngestEmail(Buffer.from(fixture))
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.data.recordingUrl).toBe('https://www.dropbox.com/s/abc123/shiur.mp3?dl=0')
  })

  it('extracts a direct mp3 URL as the recording URL', async () => {
    const fixture = `From: rabbi@example.com
To: shiurim@ybt.org
Date: Wed, 15 Jan 2025 10:30:00 +0000
Subject: Shiur recording
Content-Type: text/plain; charset=utf-8

Berachos 5a
Rabbi Cohen

https://cdn.example.com/recordings/berachos-5a.mp3
`
    const result = await parseIngestEmail(Buffer.from(fixture))
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.data.recordingUrl).toBe('https://cdn.example.com/recordings/berachos-5a.mp3')
  })
})
