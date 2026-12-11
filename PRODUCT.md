# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

One user: the owner, who also operates the instance. Uses it on a desktop browser almost always; mobile only needs to work, not to feel native. A repeat tool, not a one-off: the same handful of Profiles is reused across many Jobs.

## Product Purpose

Batch resize, compress and convert images server-side through reusable named Profiles, so that preparing a set of photos (e.g. thumbnails + web + archive copies) is one upload instead of repetitive manual work in a generic editor. Success: pick images, pick Profiles, type a Filename Prefix, get one Job Result, with no surprises about what it contains.

## Positioning

The product's core is a multiplication: **images × Profiles → one Job Result**. Every image goes through every selected Profile, outputs are grouped per Profile and named `<Filename Prefix><sequence>.<ext>`. One image × one Profile yields the image itself; anything else yields a ZIP with one folder per Profile.

## Operating Context

- Typical Job: 10–50 images, 5–10 saved Profiles, a few selected per Job.
- Limits (configurable): 200 images per Job, 50 MB per image. Inputs JPEG, PNG, WebP, GIF, HEIC; outputs JPEG, PNG, WebP, AVIF.
- Self-hosted, no accounts. Profiles live in browser localStorage; Jobs and their Job Results live in API memory for one hour.
- Before submitting, the most valuable information is the output summary (what the Job will produce) and thumbnails of the images being processed.

## Capabilities and Constraints

- Domain language is defined in `CONTEXT.md` (Profile, Job, Job Result, Filename Prefix, Fit Mode: Contain/Cover/Pad/Stretch, Pad Colour) and must be used verbatim in UI copy.
- Partial failures do not stop a Job; failures are reported in `_failures.txt` inside the ZIP.
- Job progress is reported as done/total.

## Brand Commitments

- Keep the current typography (system UI stack), colors (PrimeVue Aura preset, light and dark mode) and component origin (PrimeVue 4). Layout and structure are free to change.

## Evidence on Hand

No marketing content, testimonials or external users. Do not invent any.

## Product Principles

1. Show the multiplication: the user should always see what the Job will produce before submitting it.
2. Repeat use beats first use: remember what the owner did last time; optimize for the 50th Job, not the first.
3. The Job is the screen; Profile management is a side task.
4. Never lose a finished Job Result: the result stays reachable while it is retained.

## Accessibility & Inclusion

Secondary priority for this single-user tool: keep sane defaults (labels, keyboard reachability, contrast from Aura) but no formal standard required.
