# Batch Image Processing

Status: ready-for-agent

## Problem Statement

The user regularly needs to resize, compress, and convert batches of images — for example, preparing a set of photos as thumbnails, web-sized versions, and archive copies all at once — while keeping every image's aspect ratio intact. Doing this by hand, one image at a time, in generic image-editing tools is repetitive and error-prone, and there's no way to re-apply the same settings consistently across batches or over time without redoing the configuration from scratch each time.

## Solution

A personal, self-hosted web app where the user uploads a batch of images and runs them through one or more saved **Profiles** (named presets of target width/height, a Fit Mode, compression level, and output format) and/or a one-off **Open Profile** configured on the spot. The server processes every image against every selected Profile according to that Profile's Fit Mode — **Contain** (fit inside the box, preserve aspect, never crop/pad/upscale; the default), **Cover** (fill and center-crop to exact dimensions), **Pad** (fit and pad with a background colour to exact dimensions), or **Stretch** (distort to exact dimensions) — and returns a single ZIP containing the results organized by Profile, with filenames generated from a required per-Job Filename Prefix plus an automatically appended sequential number.

## User Stories

**Profile management (client-side)**

1. As a user, I want to create a named Profile with a target width, target height, Fit Mode, compression level, and output format (plus a Pad Colour when the Fit Mode is Pad), so that I can reuse the same settings across future batches without reconfiguring them.
2. As a user, I want to edit an existing Profile's settings, so that I can adjust my presets as my needs change.
3. As a user, I want to delete a Profile I no longer need, so that my Profile list stays relevant.
4. As a user, I want my Profiles to persist across browser sessions, so that I don't lose my presets when I close the tab.
5. As a user, I want to be prevented from naming a Profile "custom" or "open", so that saved Profile output folders never collide with the Open Profile's reserved folder.

**Open Profile**

6. As a user, I want to configure a one-off resize/Fit Mode/compression/format setting at the moment I submit a batch, so that I can handle a one-time need without cluttering my saved Profiles.
7. As a user, I want to save my Open Profile configuration as a new named Profile after running it, so that I can reuse a one-off setting that turned out to be useful.
8. As a user, I want to combine the Open Profile with one or more saved Profiles in the same Job, so that I can get a custom one-off output alongside my standard presets without running two separate batches.

**Job submission**

9. As a user, I want to upload multiple images in one batch, so that I can process many files at once instead of one at a time.
10. As a user, I want to select one or more saved Profiles to run against my uploaded batch, so that I get multiple derivative sets (e.g. thumbnail + web + archive) from a single upload.
11. As a user, I want to be required to enter a non-empty filename prefix before submitting a Job, so that my output filenames follow a predictable, controlled convention.
12. As a user, I want a clear validation error if my filename prefix is empty, so that I don't submit a Job that can't generate valid filenames.
12a. As a user, I want the sequential number appended automatically after my prefix (no placeholder token to type), so that entering `banner_event_` is enough.
13. As a user, I want a clear validation error if I submit a Job with no Profiles and no Open Profile selected, so that I don't submit a Job with nothing to do.
14. As a user, I want a clear rejection if my batch exceeds the configured file-count or per-file size limits, so that I understand why a huge accidental drop didn't run rather than it silently hanging.

**Resize behavior (Fit Mode)**

15. As a user, I want each Profile to carry a Fit Mode — Contain (default), Cover, Pad, or Stretch — so that I can choose per Profile whether output must hit exact dimensions or just fit within a bound. A **Contain** Profile scales the image to fit within the width/height box preserving its exact aspect ratio, never cropping, never padding, and never enlarging a source smaller than the box — so its output dimensions vary with the source.
16. As a user, I want a **Cover** Profile to produce output at exactly the width/height, scaling to fill the box (preserving aspect ratio), center-cropping the overflow, and upscaling a smaller source as needed, so that images fit a fixed slot without distortion or bars.
17. As a user, I want a **Pad** Profile to produce output at exactly the width/height, scaling to fit within the box (preserving aspect ratio), then filling the remaining space with the Profile's Pad Colour (a hex colour or `transparent`, default `#ffffff`, rendered white on formats without alpha), upscaling a smaller source as needed.
18. As a user, I want a **Stretch** Profile to produce output at exactly the width/height by scaling each axis independently, ignoring the source aspect ratio (accepting distortion), upscaling a smaller source as needed — so that a downstream CMS (e.g. WordPress) demanding exact pixel dimensions gets them.

**Format & compression**

19. As a user, I want to upload JPEG, PNG, WebP, GIF, or HEIC images, so that I can process photos regardless of source format (including iPhone HEIC photos).
20. As a user, I want to choose JPEG, PNG, WebP, or AVIF as a Profile's output format, so that I can target the format that best fits my use case.
21. As a user, I want a single compression-level control per Profile that behaves sensibly regardless of output format, so that I don't need to understand the different meanings of "quality" (lossy) vs. "compression effort" (PNG) to use the app.
22. As a user, I want an animated GIF or animated WebP I upload to come out as a static image (first frame only), so that I get a predictable single-image result even though full animation processing isn't supported.
23. As a user, I want my images automatically rotated upright based on their embedded orientation data before resizing, so that photos taken on a rotated phone come out right-side-up.
24. As a user, I want orientation and other metadata stripped from my output images, so that my processed files are clean and don't carry unnecessary embedded data.

**Job processing & results**

25. As a user, I want to see my Job's progress while it processes (e.g. "23 of 30 done"), so that I know it's working and roughly how much longer it'll take.
26. As a user, I want a Job to keep processing the rest of my batch even if one image/Profile combination fails, so that one bad file doesn't cost me every other result.
27. As a user, I want a report of which image/Profile combinations failed and why, so that I can identify and fix problem files myself.
28. As a user, I want my finished Job's results delivered as a single ZIP file, so that I don't have to download dozens of files individually — except when the Job is exactly one image against one Profile, where I want the output image itself rather than a ZIP around it (ticket 14).
29. As a user, I want the ZIP organized into one subfolder per Profile (and one for the Open Profile), so that I can tell which output belongs to which preset at a glance.
30. As a user, I want output filenames generated from my filename prefix with a sequential number appended (e.g. `banner_event_1.jpg`, `banner_event_2.jpg`), so that my files follow a convention I control.
31. As a user, I want the sequential number zero-padded appropriately for the batch size, so that my files still sort correctly in a file browser once I pass 9, 99, etc. items.
32. As a user, I want the sequential numbering to start fresh at 1 for every Job, so that numbering stays predictable and doesn't depend on some hidden server-side counter.
33. As a user, I want my Job's results available for some time after completion in case my first download fails, so that a dropped connection doesn't force me to re-run the whole batch.
34. As a user, I want old Job results automatically cleaned up after a while, so that the server doesn't accumulate disk usage indefinitely from a personal tool with no manual cleanup step.

**Deployment & access**

35. As a user, I want to run this app on my own server without creating an account or logging in, so that it stays a simple personal tool rather than requiring identity management.
36. As the operator of my own instance, I want to configure sane default batch/file-size limits, so that an accidental huge upload can't hang my server, while still being free to raise them since it's my own machine.

## Implementation Decisions

**Architecture** (per ADR-0001, ADR-0002)

- Server-side processing using Node.js + `sharp` (libvips bindings), added to this repo alongside the existing Vue/Vite frontend.
- Deployed via Docker specifically so libvips can be compiled with `libheif` support for HEIC input — prebuilt `sharp` binaries don't reliably include this.
- No accounts, no auth, no multi-tenant concerns. Single trusted user, self-hosted.
- Profiles are **not** persisted server-side — the server is a stateless processing engine. The client (browser `localStorage`) is the source of truth for saved Profiles and sends full Profile definitions with each Job submission.
- No database. Job state (status, progress, per-pair results) can live in an in-process store for the life of the job, since this is a single-instance personal tool.

**Job API contract** (the primary test seam)

- `POST /api/jobs` — multipart submission containing: the uploaded image files; a `profiles` array where each entry is `{ name?, width, height, fit?, padColor?, format, compressionLevel }` (an entry with no `name` is the Open Profile, and is assigned the reserved `custom` output folder — at most one such entry per Job); a required non-empty `filenamePrefix` string. Returns a generated Job id.
  - `width` and `height` are both required, positive integers (they replace the former `maxWidth`/`maxHeight`).
  - `fit` is one of `contain` | `cover` | `pad` | `stretch`; when omitted it defaults to `contain`.
  - `padColor` is a hex colour string or the literal `transparent`; it is only meaningful when `fit` is `pad`, and defaults to `#ffffff`.
  - Rejects with a validation error if: `filenamePrefix` is missing or empty (after trim); `profiles` is empty; a named profile uses the reserved name `custom` or `open`; `width` or `height` is missing/non-positive; `fit` is present but not one of the four allowed values; `padColor` is present but not a valid hex colour or `transparent`; the batch exceeds configured file-count or per-file size limits.
- `GET /api/jobs/:jobId` — returns Job status (`pending` / `processing` / `completed` / `failed`), progress as `(done, total)` counted over every `(image, profile)` pair, and a download reference once complete.
- `GET /api/jobs/:jobId/download` — serves the Job Result with `Content-Disposition`: the output image itself (`<filenamePrefix>1.<ext>`, format-specific `Content-Type`) when the Job is exactly one image × one Profile, otherwise the ZIP, named after the Filename Prefix with trailing `_`/`-`/`.`/space separators dropped (`banner_event_` → `banner_event.zip`; a separators-only prefix is used as-is). If a one-image × one-Profile Job's image fails, the Job is `failed`, `GET /api/jobs/:jobId` carries the reason in `error`, and there is nothing to download (ticket 14).

**Job processing**

- Each `(image, profile)` pair is processed independently via `sharp`: decode → auto-rotate per EXIF orientation → resize per the Profile's Fit Mode → strip metadata → encode to the target format at the mapped compression setting (quality for JPEG/WebP/AVIF; compression effort for PNG) → write to temp disk.
- Fit Mode → `sharp` resize options (mind the vocabulary collision — our **Contain** is `sharp`'s `fit: 'inside'`, our **Pad** is `sharp`'s `fit: 'contain'`):
  - **Contain** → `{ fit: 'inside', withoutEnlargement: true }`. Output ≤ `width`×`height`, varies with source aspect ratio.
  - **Cover** → `{ fit: 'cover', position: 'center' }`. Output exactly `width`×`height`; upscales when needed.
  - **Pad** → `{ fit: 'contain', background: <padColor> }` (`transparent` → `{ r,g,b,alpha:0 }`, which flattens to white on formats without alpha). Output exactly `width`×`height`; upscales when needed.
  - **Stretch** → `{ fit: 'fill' }`. Output exactly `width`×`height`; upscales when needed; aspect ratio not preserved.
- Animated GIF/WebP input is processed as a single (first) frame.
- A failed pair is recorded and processing continues; the Job doesn't abort.
- On completion, outputs are assembled into a ZIP with one subfolder per Profile (named by the Profile's `name`, or `custom` for the Open Profile). Filenames are `<filenamePrefix><sequence number>.<ext>`, where the sequence number is the per-pair number (reset to 1 per Job, ordered by upload order, zero-padded to the batch's digit count). If any pairs failed, a `_failures.txt` listing the failed image/profile combinations and the reason is included alongside the successful outputs.
- Temp files and the assembled ZIP are retained for a fixed retention window after completion, then automatically deleted by a cleanup process. No persistent Job history is kept beyond that window.

**Frontend**

- A Profile management view (create/edit/delete), backed by `localStorage`. The Profile form has width, height, a Fit Mode selector (Contain default), a Pad Colour input shown only when Fit Mode is Pad, compression, and format. A one-time `localStorage` migration renames legacy `maxWidth`/`maxHeight` to `width`/`height` and adds `fit: 'contain'` to Profiles saved before this change.
- A Job submission view: batch upload, multi-select of saved Profiles, an Open Profile configuration form (same fields as the Profile form, including Fit Mode and conditional Pad Colour; combinable with saved Profile selection), and a required filename-prefix input with a live preview of the resulting filename.
- A Job status view that polls `GET /api/jobs/:jobId` on an interval and triggers the download once complete.

## Testing Decisions

- **Primary seam: the Job HTTP API.** Nearly all domain behavior — every Fit Mode (Contain fit-within + no-upscale; Cover fill + center-crop + upscale to exact dimensions; Pad fit + background fill + upscale to exact dimensions; Stretch distort to exact dimensions), EXIF auto-rotate + strip, format conversion (including HEIC input, animated-to-first-frame flattening), multi-Profile + Open Profile fan-out, filename-prefix rendering and zero-padding, partial-failure continuation and `_failures.txt` content, validation errors (including bad `fit` / `padColor` / missing `width`/`height`), and soft-limit rejection — should be tested here: submit a real Job to a running backend instance, poll to completion, unzip the result, and assert on actual output (dimensions, format, folder structure, filenames, failure manifest contents). Tests should only assert on this external behavior — request in, response/ZIP out — never on internal function calls.
  - Fit Mode assertions: Contain output is bounded by and ≤ the box with source aspect preserved; Cover/Pad/Stretch output is *exactly* `width`×`height`; a source smaller than the box comes out at exactly `width`×`height` for Cover/Pad/Stretch but at its original size for Contain; Pad with a known `padColor` shows that colour in a corner pixel; Stretch of a non-matching aspect ratio changes the aspect ratio.
- Test fixtures should include: a JPEG/PNG/WebP/GIF/HEIC source image each; an image with a non-default EXIF orientation tag; an animated GIF; a source image smaller than a Profile's box (to verify Contain no-upscale *and* Cover/Pad/Stretch upscale-to-exact); a source whose aspect ratio differs from a test Profile's box (to verify Cover crop, Pad bars, Stretch distortion); a corrupt/unprocessable file (to verify partial-failure handling); a batch exceeding the configured soft limits.
- Reuse the project's existing Vitest + TypeScript toolchain for these backend integration tests — Vitest is already configured for the current Vue component test, so this is the natural runner rather than introducing a second one.
- **Secondary: one Playwright golden-path E2E test**, using the existing `e2e/` Playwright scaffold as prior art. It should cover UI wiring only — upload a small batch, pick a saved Profile plus the Open Profile, submit, wait for completion, and download — not domain-logic edge cases, which live at the API seam.
- The existing Vue component test (`src/__tests__/App.spec.ts`) is prior art for any small, isolated frontend component tests (e.g. Profile form validation) if needed, but is not where batch/processing logic is exercised.

## Out of Scope

- HEIC as an output format (ADR-0004) — input only.
- Full animated image processing/output (ADR-0004) — animated input is flattened to a static first frame.
- Accounts, authentication, or multi-user access (ADR-0002).
- Cloud storage, cross-device sync, or any persistent job history UI beyond the short retention window.
- Server-sent events/WebSocket progress push — status is polled only.
- An `[original]` filename token or any traceability manifest mapping outputs back to source filenames (ADR-0005) — deliberately not built.
- Per-Profile crop anchor for Cover — center-crop only (ADR-0007). Configurable anchors (top/bottom/edges) are a later addition if a real need appears.
- Single-axis Profiles (constrain width or height only, leaving the other unbounded) — both `width` and `height` are always required (ADR-0007).
- WordPress-style `-WxH` dimension suffixes auto-appended to output filenames — filenames follow the Filename Prefix only; per-Profile ZIP subfolders already separate outputs by Profile.
- Automatic dimension suffixing aside, no change to filename prefix, ZIP structure, `_failures.txt`, retention, or partial-failure behavior.
- Rate limiting, storage quotas, or abuse protection — not needed for a single trusted user (ADR-0002); would need to be added before any public exposure.

## Further Notes

- Reserved Profile names (`custom`, `open`) exist purely to avoid ZIP folder-name collisions with the Open Profile's output folder — this should be enforced as a validation rule, not just a convention.
- Fit Mode, the `width`/`height` rename, Pad Colour, and upscaling-for-exact-dimensions are all covered by ADR-0007, which reverses this spec's original "Contain-only, never-upscale" stance. The `CONTEXT.md` glossary defines Fit Mode, Contain, Cover, Pad, Stretch, and Pad Colour.
- The `fit` field defaults to `contain` on the server when absent, so a stale client that still omits it keeps behaving exactly as before.
- Soft file-count/size limits (default suggestion: ~200 files / 50MB per file) should be configurable, not hardcoded — see ADR-0002's framing of this as operator-controlled insurance, not a hard product constraint.
- The Docker build's `libheif`-enabled `sharp`/libvips setup (ADR-0001) is a build/deployment concern, not something this spec's tests need to exercise directly, but the HEIC-input test fixture will fail if that build step is wrong — treat it as an implicit acceptance check.
