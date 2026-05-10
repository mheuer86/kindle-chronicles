---
shaping: true
---

# A1/A7 Spike: Readwise Reader Queue and Processed State

## Context

Shape A depends on Readwise Reader as the source of queued articles and as the place where processed articles are marked after delivery. The user has already tagged candidate articles with `toKindle`; the live API probe confirmed the corresponding API tag key is `tokindle`.

## Goal

Identify the concrete Readwise query/update pattern for v1 ingestion from `tokindle` and processed-state handling after Kindle delivery.

## Questions

| # | Question |
|---|----------|
| A1-Q1 | Does `GET /api/v3/list/` with `tag=tokindle` and `category=article` return the expected candidate articles from the user's Reader library? |
| A1-Q2 | Does `GET /api/v3/list/` with `category=article` and `tag=tokindle` return all metadata needed for the edition model? |
| A1-Q3 | Does `withHtmlContent=true` return article HTML clean enough for EPUB rendering, or do we need an additional Readability-style cleanup pass? |
| A1-Q4 | Which processed marker should v1 apply after successful Kindle delivery: add a processed tag while preserving existing tags, remove `toKindle`, move to archive, set `seen=true`, or a combination? |
| A1-Q5 | How should the manifest store Reader IDs so failed runs can retry without duplicating or prematurely marking documents? |

## Acceptance

The spike is complete when we can describe the exact Reader query parameters for `tokindle`, the document fields available for the edition, the cleanup required before EPUB generation, and the processed-state update sequence for successful and failed runs.
