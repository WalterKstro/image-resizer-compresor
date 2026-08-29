# 05 — Partial-failure handling & soft limits

**What to build:** Make a Job resilient to bad individual files and to accidental oversized uploads — one corrupt image or an oversized batch shouldn't cost the user the rest of their run, and shouldn't silently hang the server either.

**Blocked by:** 03 — Multi-Profile + Open Profile fan-out

**Status:** done

- [x] If a single `(image, profile)` pair fails to process, it's recorded with a reason and the Job continues processing every other pair — the Job doesn't abort.
- [x] On completion, if any pairs failed, a `_failures.txt` file listing each failed image/Profile combination and the reason is included in the result ZIP alongside successful outputs.
- [x] `POST /api/jobs` rejects with a clear validation error if the batch exceeds a configured file-count limit or a configured per-file size limit.
- [x] These limits are operator-configurable (not hardcoded), with a sane default (~200 files / 50MB per file) via `MAX_FILE_COUNT` / `MAX_FILE_SIZE_BYTES` env vars — framed as insurance against an accidental huge drop, not a hard product constraint (per ADR-0002).
- [x] Vitest integration tests: a batch including one corrupt/unprocessable file completes with the rest of the batch succeeding and `_failures.txt` present with the right content; a batch exceeding the configured soft limits is rejected at submission with a clear error.

## Comments

`server/src/config.ts` reads the two limits from env vars with defaults. `createApp()` now takes an optional `{ limits }` for dependency injection — tests use tiny limits (2 files / 1KB) rather than uploading a real 200-file batch. `jobProcessor.ts`'s per-pair loop now wraps each `processImageForProfile` call in try/catch; a failed pair is recorded (image filename, profile folder, error message) and processing continues. Sequence numbers are fixed to each image's upload position (not renumbered on failure), so a failed pair simply leaves a gap in its profile folder rather than shifting later files down — this seemed like the more predictable reading of "ordered by upload order" since the spec doesn't say explicitly. The whole-job `status: 'failed'` state is reserved for an unexpected failure outside the per-pair try/catch (e.g. ZIP assembly itself throwing) — partial pair failures still resolve to `completed` with `_failures.txt`. Tests in `server/src/jobFailures.test.ts`.

**Code-review follow-up (fixed):**
- The original size/count checks ran only after multer had fully buffered the request into memory (`memoryStorage()` with no `limits` option) — an oversized upload would consume memory before the app's own check could reject it, undermining the "shouldn't silently hang the server" goal. `multer()` is now also configured with `limits: { fileSize, files }` matching the operator's configured values, so oversized uploads are rejected mid-stream by multer/busboy itself; the app's own post-parse checks stay in place as a secondary, more clearly-worded error path. Added an Express error-handling middleware to convert `MulterError` into the same JSON 400 shape as the rest of the endpoint (previously would have produced a raw 500).
- Malformed JSON in the `profiles` field (`JSON.parse` unguarded) crashed the request to a generic 500. Now wrapped in try/catch, returning a normal 400.
- A non-string `profiles[].name` (e.g. a number) crashed `validateProfiles`'s `.toLowerCase()` call with an uncaught TypeError → 500. Now type-checked before use, returning a 400. Tests for both in `server/src/jobRequestRobustness.test.ts`.
