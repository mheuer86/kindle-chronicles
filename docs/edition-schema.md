# Edition Schema and Curation

`build:mvp` writes `edition.json` into each run directory. Agent-assisted
curation may edit this file, then rebuild with:

```bash
npm run build:mvp -- --from-edition runs/<timestamp>/edition.json
```

## Top-Level Shape

```json
{
  "id": "uuid",
  "title": "Kindle Chronicles",
  "subtitle": "This Week in ...",
  "issueLabel": "WW19 / 2026",
  "generatedAt": "2026-05-10T12:58:54.134Z",
  "articleCount": 27,
  "totalMinutes": 288,
  "introBullets": ["..."],
  "sections": []
}
```

## Section Shape

```json
{
  "title": "AI, Tools, and Engineering",
  "articles": []
}
```

## Article Fields Used By The Builder

The builder expects each article to keep:

- `id`
- `title`
- `author`
- `siteName`
- `sourceUrl`
- `publishedDate`
- `readingMinutes`
- `summary`
- `tags`
- `paragraphs`

Do not edit `paragraphs` unless fixing obvious extraction noise.

## Curation Principles

- Keep sections scannable: split any section that feels too long to browse.
- Put the strongest or most timely article first in each section.
- Keep article objects intact; move whole objects between section arrays.
- Keep intro bullets calm and editorial, not promotional.
- Recalculate `articleCount` and `totalMinutes` only if articles are added or removed.
- Prefer section names that read well on Kindle divider pages.
