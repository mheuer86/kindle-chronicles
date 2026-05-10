---
shaping: true
---

# A5/A6 Spike: Kindle EPUB Rendering and Delivery

## Context

The core pipeline is straightforward, but Kindle compatibility is the highest-risk surface. The system needs to build an EPUB that Amazon accepts and that renders cleanly enough on Kindle to preserve the calm periodical feeling.

## Goal

Identify the EPUB constraints, validation steps, and delivery behavior needed for reliable v1 Kindle editions.

## Questions

| # | Question |
|---|----------|
| A5-Q1 | What EPUB profile, metadata, navigation file, cover image handling, and CSS subset render reliably after Send to Kindle conversion? |
| A5-Q2 | Which typography choices survive Kindle conversion without creating awkward spacing, broken headings, or unreadable article pages? |
| A5-Q3 | What file size and image handling limits should the builder enforce before delivery? |
| A6-Q1 | Can the first MVP use a host-provided Gmail tool/connector/MCP as the sender, with SMTP/Gmail API OAuth deferred until the pipeline runs outside an agent session? |
| A6-Q2 | What observable signal counts as delivery success for the automation: SMTP acceptance, Amazon confirmation email, manual Kindle appearance, or run-log-only status? |
| A6-Q3 | How should the pipeline behave when delivery appears accepted but the edition does not show up on Kindle? |

## Acceptance

The spike is complete when we can describe the EPUB build constraints, the validation command/checklist, the delivery mechanism, and the failure states the weekly runner must log before marking Reader articles as processed.
