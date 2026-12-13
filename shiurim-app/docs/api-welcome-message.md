# Shiurim Library API — intro message for new API users

Send this (with `API_CONTRACT.md` attached) to anyone who asks for access to the public API.

---

The API is live, public, and read-only - no authentication needed.

What you can do with it:

- Browse the full subject hierarchy (Gemara, Chumash, Halacha, etc.) with `GET /api/v1/categories`
- Search and filter the ~19,000-lecture catalog by speaker, category, topic tag, title keyword, or date range with `GET /api/v1/lectures`
- Fetch a single lecture by ID with `GET /api/v1/lectures/:id`
- Nearly every lecture includes a direct audio URL (MP3) you can play or download. A handful have no URL or a different format, so please handle that gracefully.

A couple of data notes:

- About 12% of the older lectures have no recorded date (`date` is an empty string). A `date_from` filter excludes them.
- Results come back grouped by category, not sorted by date, so sort on your side if you need chronological order.
- `tags` can be missing on a few lectures. Treat a missing value as an empty list.

I attached the API contract, which has all the details. Let me know if you want anything else added.

One rule: please keep requests under 60/minute. Responses are cached (searches for 60 seconds, single lectures and the category tree for 5 minutes), so there's no benefit to repeating the same request faster than that. Please also don't bulk-download the audio archive. If you need offline copies of many files, get in touch first.
