# Kindle Chronicles

Build a weekly Kindle periodical from Readwise Reader articles tagged for Kindle.

![Example Kindle Chronicles cover](assets/kindle-chronicles-ww19-2026-cover.png)

## Current Sending Requirement

The build pipeline is local, but MVP delivery currently depends on the host agent
having a Gmail tool/connector/MCP enabled. The agent sends the generated EPUB
attachment to the configured Kindle address.

Standalone sending outside the host agent is not implemented yet. The intended next step
is an SMTP or Gmail API sender so the whole flow can run from cron, launchd, or
another scheduler without an agent session.

## MVP Flow

1. Fetch Reader articles with `READWISE_QUEUE_TAG`.
2. Normalize article metadata, readable text, and Kindle-safe content blocks.
3. Group articles into simple sections.
4. Build a reflowable EPUB with a generated title-image cover, intro, global TOC, linked section TOCs, article pages, and downloaded article images when Readwise HTML exposes them.
5. Send the EPUB to Kindle via a host-provided Gmail tool/connector/MCP.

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
npm run validate -- --run runs/<timestamp>
npm run show:config
npm run mark:processed -- --run runs/<timestamp>
npm run mark:processed -- --run runs/<timestamp> --apply
```

Output is written to `runs/<timestamp>/`.

The MVP does not mark Readwise articles as processed yet.

For agent-assisted curation, run `npm run dry-run`, let the agent edit the
generated `edition.json`, then rebuild with `--from-edition`. See
[docs/edition-schema.md](docs/edition-schema.md).

`mark:processed` is dry-run by default. It only calls Readwise when `--apply` is
present. Sending is currently performed by the host Gmail tool, not by an
included SMTP script.

## Skill Packaging

This repository is also an agent skill. The root [SKILL.md](SKILL.md) describes
the operator workflow, while `scripts/` contains the deterministic build and
Readwise update mechanics.
