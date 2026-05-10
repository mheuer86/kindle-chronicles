---
shaping: true
---

# Personalized Kindle Periodicals — Frame

## Source

> Then honestly, this becomes a *very* achievable and very elegant project.
>
> The scope is suddenly pretty contained:
>
> ## v1 Architecture
>
> ### Input
>
> * Readwise Reader queue/tag
> * or iOS Share Sheet later
>
> ### Weekly pipeline
>
> Every Sunday:
>
> 1. Fetch queued articles
> 2. Extract clean content
> 3. Classify into topics
> 4. Generate:
>
>    * cover
>    * TOC
>    * section pages
>    * formatted articles
> 5. Build EPUB
> 6. Email to Kindle
> 7. Mark processed articles
>
> That’s it.
>
> ---
>
> # The interesting part:
>
> ## You’re not building “another read-it-later app”
>
> You’re building:
>
> > “personalized Kindle periodicals”
>
> That framing is much stronger.
>
> It fits Kindle behavior perfectly:
>
> * weekly editions
> * intentional reading
> * finite scope
> * magazine/newspaper feel
>
> Instead of fighting the device by trying to turn it into Notion/Obsidian/Reader.
>
> ---
>
> # I actually think the UX could feel premium very quickly
>
> Even simple touches:
>
> ## Cover
>
> ```text id="7tn7w3"
> THIS WEEK IN
> AI · PRODUCT · POLITICS
>
> WW19 / 2026
>
> 12 Articles
> 94 Minutes
> ```
>
> ## Intro page
>
> ```text id="55zfxo"
> This week focused heavily on:
> - AI agents entering enterprise workflows
> - European defense policy shifts
> - Product organizations restructuring around AI
> ```
>
> ## Topic dividers
>
> ```text id="7lxr4n"
> PART I
> ARTIFICIAL INTELLIGENCE
> ```
>
> Suddenly it feels less like a dump of links and more like:
>
> * a curated magazine
> * a Sunday reading ritual
>
> Which aligns really well with how you seem to think about reading already — deeper, calmer, intentional rather than endless feed-scrolling.
>
> ---
>
> # Technical difficulty estimate
>
> Given your background:
>
> * APIs
> * data products
> * architecture thinking
>
> I genuinely think you could get a functional prototype surprisingly fast.
>
> ## Probably:
>
> * 1–2 evenings:
>
>   * fetch Reader articles
>   * generate EPUB
>   * email to Kindle
>
> ## Another few days:
>
> * proper formatting
> * topic grouping
> * covers
> * metadata
> * deduplication
> * polished TOC
>
> The hardest part honestly isn’t backend engineering.
> It’s:
>
> * typography
> * EPUB formatting quirks
> * Kindle rendering edge cases
>
> Lets use the shaping skill to create an actual approach out of this.

> okay, nice, so v1 would be a cli script that pulls the articles from readwise, formats them into an epub, and sends them to my kindle right?
>
> I have tagged a few articles in my readwise with a toKindle tag. So that is good to to.
> What else is needed? my kindle email?

---

## Problem

Interesting long-form articles accumulate in read-it-later systems, but the default reading experience keeps them in a feed-shaped context: endless, interruptible, visually inconsistent, and easy to keep deferring.

Kindle is good at finite, intentional reading, but not at preserving the context and curation that made the links interesting in the first place. Sending individual articles to Kindle creates a pile of disconnected documents; reading them in Reader keeps the user near the feed.

The product problem is to turn a weekly article queue into a bounded, calm, Kindle-native reading object that feels closer to a personal magazine than a dump of saved links.

## Outcome

Every Sunday, the system produces one Kindle-ready weekly edition from queued articles. The edition has a cover, table of contents, topic sections, article formatting, and enough editorial context to feel intentionally assembled. Delivery succeeds without manual fuss, and processed articles are tracked so the queue remains clean.

The v1 should stay small: one reliable weekly pipeline first, with room to add iOS Share Sheet input and richer editorial design later.
