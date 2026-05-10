---
name: kindle-chronicles
description: Builds and sends personalized Kindle periodical EPUBs from Readwise Reader tags using bundled scripts and the Gmail connector. Use when the user asks to run Kindle Chronicles, build or send a Readwise-to-Kindle edition, make a weekly Kindle issue, or mark Kindle articles processed.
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
- Gmail plugin/connector must be enabled in Codex for MVP sending.
- Standalone SMTP/Gmail API sending outside Codex is future work.

## Build And Send Workflow

1. Run `npm run show:config` and confirm the required config is present.
2. Run `npm run build:mvp` to fetch the current queue and build an EPUB.
3. Capture `runDir`, `epubPath`, `articleCount`, `totalMinutes`, and sections
   from the command output.
4. Validate the EPUB:
   - `unzip -t <epubPath>`
   - `xmllint --noout <runDir>/epub-staging/META-INF/container.xml`
   - `xmllint --noout <runDir>/epub-staging/OEBPS/content.opf`
   - `xmllint --noout <runDir>/epub-staging/OEBPS/nav.xhtml`
   - `xmllint --noout <runDir>/epub-staging/OEBPS/text/*.xhtml`
5. Send the EPUB with the Codex Gmail connector to `KINDLE_EMAIL`.
6. Report the Gmail message ID and do not mark Readwise processed yet.

## Processed Marking Workflow

Only run this after the user confirms the edition landed correctly.

1. Run `npm run mark:processed -- --run <runDir>` and review the dry-run plan.
2. If the plan preserves tags correctly, run
   `npm run mark:processed -- --run <runDir> --apply`.
3. Report how many documents were updated.

## Curation Workflow

For Codex-assisted categorization:

1. Run `npm run dry-run`.
2. Edit the generated `<runDir>/edition.json` sections, article order, and intro.
3. Rebuild with `npm run build:mvp -- --from-edition <runDir>/edition.json`.
4. Continue with validation and sending.

## Safety Rules

- Never print `READWISE_TOKEN`.
- Avoid printing full email addresses; use `npm run show:config` for masked config.
- Never commit `.env` or `runs/`.
- Never mark processed before successful delivery and user confirmation.
- `mark:processed` must be dry-run first.
