# Shiurim Library — Public API Contract

**Base URL:** `https://ybtshiurim.org`  
**Authentication:** None (public, read-only).  
**Rate limit:** Please keep requests under 60/minute. Responses are cached at the CDN: list/search results for 60 seconds, single lectures and the category tree for 5 minutes. Repeating an identical request faster than that gains nothing.  
**Format:** All responses are `application/json`. Errors return `{ "error": "message" }` with an appropriate HTTP status code.

---

## Endpoints

### 1. List / Search Lectures

```
GET /api/v1/lectures
```

Returns a paginated list of lectures, optionally filtered.

#### Query Parameters

| Parameter  | Type   | Default | Description |
|------------|--------|---------|-------------|
| `speaker`  | string | —       | Filter by speaker name (case-insensitive partial match against the speaker's canonical name). Spelling variants are grouped — e.g. `speaker=Chait` matches lectures recorded as "Rabbi Yisroel Chait", "R. Chait", etc., all grouped under "Rabbi Chait". There's currently no endpoint that lists speakers — browse `/api/v1/lectures` results to discover them. |
| `category` | string | —       | Filter by category or subcategory label (case-insensitive exact match against any level of the breadcrumb). E.g. `category=Gemarah` or `category=Bava Kamma`. Also accepts subcategory node IDs. |
| `tag`      | string | —       | Filter by tag (case-insensitive exact match). E.g. `tag=bereishis`. There's currently no endpoint to list all valid tags — browse `/api/v1/lectures` results to discover them. |
| `search`   | string | —       | Partial text match on lecture title (case-insensitive). E.g. `search=genesis`. |
| `date_from`| string | —       | Only return lectures on or after this date. Format: `YYYY-MM-DD`. Lectures with no recorded date are excluded. |
| `date_to`  | string | —       | Only return lectures on or before this date. Format: `YYYY-MM-DD`. Note: used on its own, `date_to` also returns lectures with no recorded date (`""`). Add a `date_from` to exclude them. |
| `limit`    | number | `20`    | Number of results per page. Min: 1, Max: 100. |
| `offset`   | number | `0`     | Number of results to skip (for pagination). |

Filters are ANDed together — you can combine any of them. URL-encode parameter values (e.g. `category=Bava%20Kamma`).

Results are returned in catalog order (grouped by category), **not** sorted by date. There is no sort parameter — sort client-side if you need chronological order.

#### Response

```json
{
  "total": 150,
  "offset": 0,
  "limit": 20,
  "results": [
    {
      "id": "BN-9293",
      "title": "Genesis 25 (Set 1)",
      "speaker": "Rabbi Chait",
      "date": "1992-12-02",
      "duration": 3600,
      "description": "",
      "tags": ["bnei noach", "bereishis"],
      "audioUrl": "https://cdn.example.com/audio/BN-9293.mp3",
      "breadcrumb": ["Bnai Noach", "Weekly Classes"],
      "nodeId": "bnai-noach-sets"
    }
  ]
}
```

#### Response Fields

| Field        | Type       | Description |
|--------------|------------|-------------|
| `total`      | number     | Total number of lectures matching the filters (before pagination). |
| `offset`     | number     | The offset used for this page. |
| `limit`      | number     | The limit used for this page. |
| `results`    | array      | Array of lecture objects for this page. |
| `id`         | string     | Unique lecture identifier. |
| `title`      | string     | Lecture title. |
| `speaker`    | string     | Speaker name as recorded (may be a spelling variant of the canonical name the `speaker` filter matches against). |
| `date`       | string     | Recording date in `YYYY-MM-DD` format, or an empty string `""` if unknown (about 12% of the catalog, mostly older recordings). |
| `duration`   | number     | Duration in seconds. |
| `description`| string     | Description (may be empty). |
| `tags`       | string[]?  | Topic tags. May be absent on a few lectures — treat a missing value as `[]`. |
| `audioUrl`   | string     | Direct URL to the audio file — MP3 for virtually all lectures. A handful (well under 1%) have an empty string or a different format (`.m4a`, `.mp4`); handle both gracefully. |
| `breadcrumb` | string[]   | Display path from root, e.g. `["Gemarah", "Bava Kamma"]`. Use this to show the category path in a UI. |
| `nodeId`     | string     | ID of the subcategory node that contains this lecture. Use this (not `breadcrumb`) to re-query that exact node via `category=<nodeId>` — it's stable even if the display label changes. |

A lecture can be catalogued under more than one category node internally, but each lecture `id` is returned only once from this API (deduplicated) — `breadcrumb`/`nodeId` reflect just one of its placements, not necessarily all of them.

#### Pagination

Use `limit` and `offset` together to page through results:

- Page 1: `?limit=50&offset=0`
- Page 2: `?limit=50&offset=50`
- Page 3: `?limit=50&offset=100`

When `offset >= total`, `results` will be an empty array.

New lectures are added daily, which can shift positions in the list between deploys. If you page through the whole catalog, do it in one session and de-duplicate by `id`.

#### Examples

```bash
# All lectures (first 20)
GET /api/v1/lectures

# Filter by speaker
GET /api/v1/lectures?speaker=Berkowitz&limit=50

# Filter by top-level category
GET /api/v1/lectures?category=Halacha

# Filter by subcategory
GET /api/v1/lectures?category=Bava%20Kamma

# Search by title
GET /api/v1/lectures?search=shabbos&limit=10

# Date range
GET /api/v1/lectures?date_from=2000-01-01&date_to=2010-12-31

# Combined: lectures by a speaker in a category since 2005
GET /api/v1/lectures?speaker=Chait&category=Chumash&date_from=2005-01-01

# Fetch all lectures (paginate through entire catalog)
GET /api/v1/lectures?limit=100&offset=0
GET /api/v1/lectures?limit=100&offset=100
# ...repeat until results array is empty
```

---

### 2. Get Single Lecture

```
GET /api/v1/lectures/:id
```

Returns a single lecture by its ID.

#### Path Parameter

| Parameter | Description |
|-----------|-------------|
| `id`      | The lecture's unique ID (e.g. `BN-9293`). |

#### Response (200)

Same object shape as a single item in the list endpoint's `results` array — includes all fields including `audioUrl`. Cached for 5 minutes at the CDN.

#### Response (404)

```json
{ "error": "Not found" }
```

#### Example

```bash
GET /api/v1/lectures/BN-9293
```

---

### 3. Get Category Tree

```
GET /api/v1/categories
```

Returns the full category hierarchy (without embedded lectures — use the lectures endpoint to query by category).

#### Response

```json
{
  "categories": [
    {
      "id": "gemarah",
      "label": "Gemarah",
      "icon": "📜",
      "children": [
        {
          "id": "bava-kamma",
          "label": "Bava Kamma"
        },
        {
          "id": "bava-metzia",
          "label": "Bava Metzia",
          "children": [...]
        }
      ]
    },
    {
      "id": "chumash",
      "label": "Chumash",
      "icon": "📖",
      "children": [...]
    }
  ]
}
```

A leaf node (no subcategories) simply omits `children` entirely, e.g.:

```json
{ "id": "bava-kamma", "label": "Bava Kamma" }
```

#### Response Fields

| Field      | Type     | Description |
|------------|----------|-------------|
| `id`       | string   | Node ID. Use this value in the `category` param of the lectures endpoint. |
| `label`    | string   | Display name. Also accepted by the `category` param. |
| `icon`     | string?  | Emoji icon (top-level categories only). May be absent. |
| `children` | array?   | Child nodes. Absent for leaf nodes. |

This response is cached for 5 minutes at the CDN.

#### Example

```bash
GET /api/v1/categories
```

---

## Error Responses

| Status | When |
|--------|------|
| `400`  | Invalid query parameter (e.g. `limit=200`, malformed date). |
| `404`  | Lecture ID not found. |
| `500`  | Server error. |

`400` and `404` errors return `{ "error": "<description>" }`. An unexpected `500` may not have a JSON body, so check the status code before parsing.

---

## Catalog Size

The catalog is currently around 19,000 lectures across 13 top-level categories, and grows daily as new recordings are ingested. Don't hardcode a count — use `GET /api/v1/lectures` with no filters and read the `total` field for the live number.

---

## Notes

- `audioUrl` is a direct link to the audio file (MP3 in virtually all cases). It can be played or downloaded directly. Please don't bulk-download the audio archive. If you need offline copies of many files, get in touch first.
- `duration` is in seconds. To format: `Math.floor(duration/3600)` hours, etc.
- `date` fields are `YYYY-MM-DD` strings (or `""` when unknown) and sort lexicographically; empty dates sort first.
- All text filtering is case-insensitive.
- The API is read-only. No write operations are exposed.
- Response fields are additive-only — existing fields won't be renamed or removed without advance notice. New fields may be added at any time, so parse defensively (ignore unrecognized fields).
