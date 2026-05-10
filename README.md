# Kindle Chronicles

Build a weekly Kindle periodical from Readwise Reader articles tagged for Kindle.

![Example Kindle Chronicles cover](assets/kindle-chronicles-ww19-2026-cover.png)

## MVP Flow

1. Fetch Reader articles with `READWISE_QUEUE_TAG`.
2. Normalize article metadata and readable text.
3. Group articles into simple sections.
4. Build a reflowable EPUB with a generated title-image cover, intro, global TOC, linked section TOCs, and article pages.
5. Send the EPUB to Kindle from Codex via the configured Gmail connector.

## Local Config

Create `.env` in this project root:

```bash
READWISE_TOKEN=...
READWISE_QUEUE_TAG=tokindle
KINDLE_EMAIL=...
GMAIL_SENDER=...
```

Readwise may display the tag as `toKindle`, while the API key is `tokindle`.

## Commands

```bash
npm run dry-run
npm run build:mvp
npm run build:mvp -- --limit 5
npm run build:mvp -- --from-edition runs/<timestamp>/edition.json
npm run show:config
npm run mark:processed -- --run runs/<timestamp>
npm run mark:processed -- --run runs/<timestamp> --apply
```

Output is written to `runs/<timestamp>/`.

The MVP does not mark Readwise articles as processed yet.

For Codex-assisted curation, run `npm run dry-run`, let Codex edit the generated
`edition.json`, then rebuild with `--from-edition`.

`mark:processed` is dry-run by default. It only calls Readwise when `--apply` is
present.

## Skill Packaging

This repository is also a Codex skill. The root [SKILL.md](SKILL.md) describes
the operator workflow, while `scripts/` contains the deterministic build and
Readwise update mechanics.
