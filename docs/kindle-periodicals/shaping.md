---
shaping: true
---

# Personalized Kindle Periodicals — Shaping

## Requirements (R)

| ID | Requirement | Status |
|----|-------------|--------|
| R0 | Produce a weekly personalized Kindle periodical from queued long-form web articles. | Core goal |
| R1 | Ingest articles from the Readwise Reader `toKindle` display tag / `tokindle` API tag key with reliable unprocessed/processed state. | Must-have |
| R2 | Extract clean readable article content with title, author, source URL, source name, reading time, and publication metadata when available. | Must-have |
| R3 | Build a Kindle-compatible EPUB edition that renders legibly with cover, table of contents, linked topic section pages, and formatted articles. | Must-have |
| R4 | Make the output feel like a finite magazine issue rather than a link dump by grouping articles into topics and adding lightweight editorial framing. | Must-have |
| R5 | Deliver the finished edition to Kindle automatically and make build or delivery failures visible. | Must-have |
| R6 | Mark only successfully included articles as processed, preserving retry behavior for failed runs. | Must-have |
| R7 | Keep v1 small enough for a fast prototype using a local config, CLI, and scheduled job rather than a full application. | Must-have |
| R8 | Leave an upgrade path for iOS Share Sheet/manual input and richer edition design without changing the weekly pipeline shape. | Nice-to-have |

---

## A: Minimal Weekly EPUB Conveyor

| Part | Mechanism | Flag |
|------|-----------|:----:|
| A1 | Readwise fetcher calls Reader API document list with `tag=tokindle`, `category=article`, pagination, and HTML content fields; writes a candidate article set. | |
| A2 | Content normalizer converts each candidate into a canonical article object: title, author, source URL, site name, published date, reading time, image URL, summary, sanitized HTML, and source document ID. | |
| A3 | Topic classifier groups canonical articles into 3-6 edition sections. MVP path: Codex reads the fetched article manifest and writes the section/order/intro metadata. Standalone path: CLI uses either deterministic tag/source grouping or an OpenAI/API categorization call. | |
| A4 | Edition composer creates a single edition model containing issue title, ISO week, article count, total reading time, intro bullets, ordered sections, and ordered articles. | |
| A5 | EPUB builder renders the edition model into XHTML/CSS assets, `nav.xhtml`, package metadata, generated title-image cover, intro page, linked topic section TOC pages, article pages, and validates the EPUB before delivery. | |
| A6 | Delivery sender emails the EPUB as an attachment to the configured Kindle address via SMTP/API credentials and records send status in the run log. | |
| A7 | Post-run processor writes a local manifest for the edition and updates the original Reader documents with a processed tag or archive move only after build and delivery succeed. | |
| A8 | Local runner provides config, dry-run mode, output directory, logs, and a Sunday schedule through cron/GitHub Actions/local launch agent. | |

## B: Curated Edition Desk

| Part | Mechanism | Flag |
|------|-----------|:----:|
| B1 | Web dashboard imports the weekly Readwise candidates and shows editable article cards before building the edition. | |
| B2 | Manual curation controls let the user include/exclude articles, rename sections, reorder items, and edit issue intro text. | |
| B3 | Edition preview renders the cover, TOC, section pages, and representative article pages before EPUB generation. | |
| B4 | EPUB builder and Kindle sender reuse the same build/delivery mechanics as A5 and A6. | |
| B5 | Processed-state handler updates Reader only after the user approves and sends the edition. | |
| B6 | Later iOS Share Sheet posts URLs into the same candidate pool used by the dashboard. | |

## C: Readwise-to-Kindle Batch

| Part | Mechanism | Flag |
|------|-----------|:----:|
| C1 | User tags Reader articles for the week and relies on Reader/Kindle sending behavior to move individual documents to Kindle. | |
| C2 | A small script or checklist finds tagged documents and optionally marks them as processed after manual send. | |
| C3 | No custom EPUB is built; Reader/Amazon formatting defines the reading surface. | |

---

## Fit Check

| Req | Requirement | Status | A | B | C |
|-----|-------------|--------|---|---|---|
| R0 | Produce a weekly personalized Kindle periodical from queued long-form web articles. | Core goal | ✅ | ✅ | ❌ |
| R1 | Ingest articles from the Readwise Reader `toKindle` display tag / `tokindle` API tag key with reliable unprocessed/processed state. | Must-have | ✅ | ✅ | ❌ |
| R2 | Extract clean readable article content with title, author, source URL, source name, reading time, and publication metadata when available. | Must-have | ✅ | ✅ | ✅ |
| R3 | Build a Kindle-compatible EPUB edition that renders legibly with cover, table of contents, linked topic section pages, and formatted articles. | Must-have | ✅ | ✅ | ❌ |
| R4 | Make the output feel like a finite magazine issue rather than a link dump by grouping articles into topics and adding lightweight editorial framing. | Must-have | ✅ | ✅ | ❌ |
| R5 | Deliver the finished edition to Kindle automatically and make build or delivery failures visible. | Must-have | ✅ | ✅ | ❌ |
| R6 | Mark only successfully included articles as processed, preserving retry behavior for failed runs. | Must-have | ✅ | ✅ | ❌ |
| R7 | Keep v1 small enough for a fast prototype using a local config, CLI, and scheduled job rather than a full application. | Must-have | ✅ | ❌ | ✅ |
| R8 | Leave an upgrade path for iOS Share Sheet/manual input and richer edition design without changing the weekly pipeline shape. | Nice-to-have | ✅ | ✅ | ❌ |

**Notes:**
- C fails R0, R3, and R4: it sends individual documents, not a composed periodical.
- C fails R1 and R6: it does not provide reliable custom processed-state handling around successful edition delivery.
- C fails R5: delivery is manual or delegated to Reader behavior instead of a controlled weekly send.
- C fails R8: it does not establish a reusable weekly pipeline for later inputs.
- B fails R7: the dashboard/preview/editor is larger than a fast v1 prototype.

---

## Decision

Shape A is the selected v1 shape.

It is the narrowest version that preserves the real product idea: not "send articles to Kindle," but "make a weekly personal periodical." Shape B is attractive later, but too much surface area before the pipeline has proven itself. Shape C is useful as a fallback behavior but loses the core magazine issue experience.

---

## V1 Setup Inputs

| Input | Needed For | Source |
|-------|------------|--------|
| Readwise access token | Fetch Reader documents tagged `toKindle` and mark successfully delivered documents as processed. | [Readwise access token page](https://readwise.io/access_token) |
| Reader queue tag | Select v1 candidates. Display name is `toKindle`; API key is `tokindle`. | Readwise Reader tag already applied by user; API key confirmed by live probe. |
| Kindle delivery email | Destination for the generated weekly EPUB. Provided by user; store in local ignored config rather than docs/source. | Amazon Manage Your Content and Devices → Personal Document Settings. |
| Approved sender email | Lets Amazon accept emails from the automation. Confirmed by user for the connected Gmail account. | Amazon Manage Your Content and Devices → Approved Personal Document E-mail List. |
| MVP delivery sender | Lets Codex send the generated EPUB through the configured Gmail connector without setting up SMTP first. Confirmed sender: connected personal Gmail account. | Gmail connector in Codex. |
| Standalone delivery sender | Lets the future unattended CLI send the EPUB attachment automatically without relying on Codex's Gmail connector. | Gmail app password, SMTP credentials, Gmail API OAuth, or a transactional email service. |
| MVP categorization worker | Lets Codex classify fetched articles into sections, decide reading order, and draft the issue intro without requiring a separate OpenAI API key in the prototype. | Codex reads/writes local manifest files during the run. |
| Standalone categorization worker | Lets the future unattended CLI classify articles without a human/agent in the loop. | Deterministic tag/source grouping, OpenAI API, or another LLM provider. |
| Processed marker convention | Prevents duplicates after successful delivery. Recommended v1: add `kindleProcessed` and remove `toKindle` only after fetching and preserving the document's existing tag list, because Reader API tag updates replace the full list. | Confirm during A1/A7 spike. |
| Local config path | Stores non-secret settings such as tag names, edition title, output directory, and Kindle destination. | Project config file. |
| Secret storage convention | Stores tokens/passwords outside git. | Environment variables or local ignored `.env`. |

---

## Detail A: Breadboard

### Places

| # | Place | Description |
|---|-------|-------------|
| P1 | Readwise Reader | External article queue and processed-state source. |
| P2 | Weekly Runner | Local or scheduled execution context for one edition build. |
| P3 | Edition Artifact | Generated EPUB and sidecar manifest. |
| P4 | Kindle Delivery | SMTP/API boundary that sends the EPUB to Kindle. |
| P5 | Operator Surface | Logs, dry-run output, and failure information visible to the user. |

### UI Affordances

| # | Place | Component | Affordance | Control | Wires Out | Returns To |
|---|-------|-----------|------------|---------|-----------|------------|
| U1 | P1 | Reader queue/tag | queued article list | render | — | → N2 |
| U2 | P3 | EPUB issue | cover page | render | — | → N7 |
| U3 | P3 | EPUB issue | table of contents | render | — | → N7 |
| U4 | P3 | EPUB issue | topic divider page | render | — | → N7 |
| U5 | P3 | EPUB issue | formatted article page | render | — | → N7 |
| U6 | P4 | Kindle library | delivered weekly edition | render | — | → N9 |
| U7 | P5 | run log | success summary | render | — | → N11 |
| U8 | P5 | run log | failure summary | render | — | → N11 |
| U9 | P5 | dry-run report | candidate/section preview | render | — | → N6 |

### Code Affordances

| # | Place | Component | Affordance | Control | Wires Out | Returns To |
|---|-------|-----------|------------|---------|-----------|------------|
| N1 | P2 | runner | `runWeeklyEdition()` | call | → N2, → N3, → N4, → N5, → N6, → N7, → N8, → N9, → N10, → N11 | — |
| N2 | P2 | readwise client | `fetchQueuedArticles()` | call | → S1 | → N1 |
| N3 | P2 | content normalizer | `normalizeArticle()` | call | → S2 | → N1 |
| N4 | P2 | classifier | `classifyTopics()` | call | → S3 | → N1 |
| N5 | P2 | composer | `composeEditionModel()` | call | → S4 | → N1 |
| N6 | P2 | dry-run reporter | `renderDryRunReport()` | call | — | → U9 |
| N7 | P3 | epub builder | `buildEpub()` | call | → S5 | → U2, → U3, → U4, → U5, → N1 |
| N8 | P3 | epub validator | `validateEpub()` | call | — | → N1 |
| N9 | P4 | kindle sender | `sendToKindle()` | call | — | → U6, → N1 |
| N10 | P2 | readwise client | `markProcessed()` | call | → S6 | → N1 |
| N11 | P5 | logger | `writeRunLog()` | call | → S7 | → U7, → U8 |

### Data Stores

| # | Place | Store | Description |
|---|-------|-------|-------------|
| S1 | P2 | `candidateArticles` | Raw Reader documents selected for this run. |
| S2 | P2 | `canonicalArticles` | Clean article objects with metadata and sanitized content. |
| S3 | P2 | `topicGroups` | Topic labels and article assignments for the edition. |
| S4 | P2 | `editionModel` | Complete issue structure used by the EPUB builder. |
| S5 | P3 | `edition.epub` | Generated EPUB file. |
| S6 | P1 | Reader processed marker | Tag/archive/seen update applied after successful delivery. |
| S7 | P5 | `runs/*.json` | Run manifest containing inputs, outputs, failures, and processed document IDs. |

### Wiring Diagram

```mermaid
flowchart TB
    subgraph P1["P1: Readwise Reader"]
        U1["U1: queued article list"]
        S6["S6: Reader processed marker"]
    end

    subgraph P2["P2: Weekly Runner"]
        N1["N1: runWeeklyEdition()"]
        N2["N2: fetchQueuedArticles()"]
        N3["N3: normalizeArticle()"]
        N4["N4: classifyTopics()"]
        N5["N5: composeEditionModel()"]
        N6["N6: renderDryRunReport()"]
        N10["N10: markProcessed()"]
        S1["S1: candidateArticles"]
        S2["S2: canonicalArticles"]
        S3["S3: topicGroups"]
        S4["S4: editionModel"]
    end

    subgraph P3["P3: Edition Artifact"]
        N7["N7: buildEpub()"]
        N8["N8: validateEpub()"]
        S5["S5: edition.epub"]
        U2["U2: cover page"]
        U3["U3: table of contents"]
        U4["U4: topic divider page"]
        U5["U5: formatted article page"]
    end

    subgraph P4["P4: Kindle Delivery"]
        N9["N9: sendToKindle()"]
        U6["U6: delivered weekly edition"]
    end

    subgraph P5["P5: Operator Surface"]
        N11["N11: writeRunLog()"]
        S7["S7: runs/*.json"]
        U7["U7: success summary"]
        U8["U8: failure summary"]
        U9["U9: candidate/section preview"]
    end

    N1 --> N2 --> S1 --> N3 --> S2 --> N4 --> S3 --> N5 --> S4 --> N7
    N6 --> U9
    N7 --> S5
    N7 --> U2
    N7 --> U3
    N7 --> U4
    N7 --> U5
    N1 --> N8 --> N9 --> U6
    N1 --> N10 --> S6
    N1 --> N11 --> S7
    N11 --> U7
    N11 --> U8
    U1 --> N2
```

---

## Implementation Slices

Slicing should happen after the two validation spikes are answered. The likely vertical slices are:

| Slice | Demo-able Outcome | Main Parts |
|-------|-------------------|------------|
| V1 | Run a CLI against a tiny fixed article set and generate a readable local EPUB with cover, global TOC, linked section TOCs, and article pages. | A2, A3, A4, A5 |
| V2 | Fetch real queued/tagged Reader articles and build the same EPUB from live data without marking anything processed. | A1, A2, A3, A4, A5, A8 |
| V3 | Email the EPUB to Kindle, log success/failure, and keep a run manifest. | A6, A8 |
| V4 | Mark successfully delivered Reader documents as processed and make retries safe. | A7, A8 |
| V5 | Add polish: better cover/intro generation, typography tuning, deduplication, and config presets. | A3, A4, A5, A8 |

---

## Sources Checked

| Source | What it informs |
|--------|-----------------|
| [Readwise Reader API](https://readwise.io/reader_api) | Reader authentication, document list filters, HTML content retrieval, document update, and bulk update mechanics. |
