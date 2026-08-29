# 02 — Core Job API: single image, single Profile, happy path

**What to build:** The minimal end-to-end Job path — submit one image against one named Profile, poll status, download a ZIP — proving the full Job API contract works before fan-out, format breadth, failure handling, or the UI are layered on.

**Blocked by:** 01 — Backend & Docker scaffold

**Status:** done

- [x] `POST /api/jobs` accepts a multipart submission: one image file, a `profiles` array with exactly one named entry (`{ name, maxWidth, maxHeight, format, compressionLevel }`), and a `namingPattern` string. Returns a generated Job id.
- [x] Rejects with a validation error if `namingPattern` is missing or lacks the literal `[sequential]` token.
- [x] Rejects with a validation error if `profiles` is empty.
- [x] `GET /api/jobs/:jobId` returns Job status (`pending` / `processing` / `completed` / `failed`) and progress as `(done, total)`.
- [x] `GET /api/jobs/:jobId/download` streams the result ZIP once the Job is complete.
- [x] The image is processed via `sharp`: resized preserving aspect ratio, never upscaled past its original dimensions if it's already smaller than the Profile's box, **never padded** — implemented as sharp's `fit: 'inside'` + `withoutEnlargement: true` rather than sharp's literal `fit: 'contain'` (which pads); see Comments.
- [x] The ZIP contains one subfolder named after the Profile's `name`.
- [x] The output filename inside that folder is rendered from `namingPattern`, substituting `[sequential]` with `1` (zero-padding is trivial at batch size 1; multi-item zero-padding is exercised in ticket 03).
- [x] A Vitest integration test submits a real Job to a running backend instance, polls to completion, unzips the result, and asserts on the actual output (dimensions, folder name, filename) — not on internal function calls.

## Comments

Resolved a spec ambiguity with the user before implementing: spec.md's implementation-decisions text says `fit: contain`, but CONTEXT.md's Contain glossary entry (no crop, no pad, no upscale) and user stories 16/17 explicitly rule out padding — sharp's own `fit: 'contain'` pads to the exact box. Implemented with sharp's `fit: 'inside'` + `withoutEnlargement: true` instead, which matches the glossary and user stories exactly. Worth carrying this note into ticket 04 (which also touches the resize/format pipeline) and into the domain docs if this comes up again.

Implementation lives in `server/src/`: `app.ts` (Express routes), `jobStore.ts` (in-memory Job state), `jobProcessor.ts` (fan-out + ZIP assembly), `namingPattern.ts` (validation + filename rendering), `imageProcessing.ts` (`processImageForProfile`). Tests in `server/src/jobsApi.test.ts` spin up a real server on an ephemeral port and exercise it over real HTTP/multipart, per the spec's testing decision.
