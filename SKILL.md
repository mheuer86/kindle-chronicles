---
name: kindle-chronicles
description: Builds, curates, validates, and sends personalized Kindle periodical EPUBs from Readwise Reader tags using bundled scripts and a host-provided Gmail tool. Use when the user asks to run Kindle Chronicles, build/send/curate a Readwise-to-Kindle edition, make a weekly Kindle issue, or mark Kindle articles processed.
---

# Kindle Chronicles

## Purpose

Create a weekly Kindle periodical from Readwise Reader articles tagged for Kindle.
The bundled scripts handle fetching, EPUB generation, cover rendering, validation
inputs, and processed-tag updates. The skill orchestrates the safe workflow.

## Preconditions

- Work from the skill/repo root.
- `.env` must exist and contain `READWISE_TOKEN`, `READWISE_QUEUE_TAG`,
  `KINDLE_EMAIL`, and `GMAIL_SENDER`.
- `READWISE_QUEUE_TAG` should usually be `tokindle`, even if Reader displays
  the tag as `toKindle`.
- A host-provided Gmail tool/connector/MCP must be available for MVP sending.
- Standalone SMTP/Gmail API sending outside the host agent is future work.

## Build and Send Workflow

1. **Config:** Run `npm run show:config`; it masks emails and confirms required config.
2. **Build:** Run `npm run build:mvp`. It prints JSON containing `runDir`, `epubPath`,
   `articleCount`, `totalMinutes`, and `sections`. Article images are included when
   Readwise returns them in `html_content`; unsupported or oversized images are skipped
   with a warning rather than failing the whole issue.
3. **Validate:** Run `npm run validate -- --run <runDir>`.
4. **Send:** If a Gmail tool is available, send `epubPath` to `KINDLE_EMAIL`. If no
   mail tool is available, stop and give the user `epubPath`.
5. **Report:** Include the output contract below. Do not mark Readwise processed yet.

Build output shape:

```json
{"runDir":"runs/...","epubPath":"runs/.../kindle-chronicles-ww19-2026.epub","articleCount":27,"totalMinutes":288,"sections":[]}
```

## Processed Marking Workflow

Only run this after the user confirms the edition landed correctly.

1. Run `npm run mark:processed -- --run <runDir>` and review the dry-run plan.
2. If the plan preserves tags correctly, run
   `npm run mark:processed -- --run <runDir> --apply`.
3. Report how many documents were updated.

## Curation Workflow

For agent-assisted categorization:

1. Run `npm run dry-run`.
2. Edit the generated `<runDir>/edition.json` sections, article order, and intro.
   Follow [docs/edition-schema.md](docs/edition-schema.md).
   Keep article `contentBlocks` intact unless correcting extraction noise.
3. Rebuild with `npm run build:mvp -- --from-edition <runDir>/edition.json`.
4. Continue with validation and sending.

## Failure Modes

- Empty queue: abort; do not send an empty issue.
- Validation failure: abort send and do not mark processed.
- Send failure: report the error and preserve `runDir` for retry.
- User says Kindle did not receive it: do not mark processed; offer to resend from the same `runDir`.

## Output Contract

Report: edition title, article count, total minutes, `runDir`, and either the
Gmail message ID if sent or the EPUB path if not sent.

## Safety Rules

- Never print `READWISE_TOKEN`.
- Read config via `npm run show:config`; never `cat .env`.
- Avoid printing full email addresses; use `npm run show:config` for masked config.
- Never commit `.env` or `runs/`.
- Never mark processed before successful delivery and user confirmation.
- `mark:processed` must be dry-run first.
