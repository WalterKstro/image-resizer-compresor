# 14 — Single-image Job downloads the image, not a ZIP

**What to build:** When a Job is exactly one image against exactly one Profile,
its **Job Result** is the output image itself (e.g. `banner_event_1.webp`),
downloaded directly — no ZIP. Every other Job keeps downloading a ZIP as today.
From a grilling session (2026-12-11).

**Blocked by:** None.

**Status:** done

## Decisions (from grilling)

- **Criterion:** planned cardinality `images × profiles === 1`, not the count of
  successful outputs. 1 image × 2 Profiles → ZIP, even if one pair fails (ZIP
  keeps per-Profile folders + `_failures.txt`).
- **Single-file name:** unchanged ADR-0005 rule → `<prefix>1.<ext>`
  (`banner_event_` → `banner_event_1.jpg`). No exception to ADR-0005.
- **Single-file failure (1×1 pair fails):** no Job Result. Job ends `failed`
  (not `completed`). `GET /api/jobs/:id` gains an `error` field with the
  reason. UI shows "The image could not be processed: <reason>" and does not
  trigger a download.
- **ZIP name (scope add):** download now sends `Content-Disposition`. ZIP
  filename = Filename Prefix trimmed, trailing separators (`_`, `-`, `.`,
  space) stripped, + `.zip` (`banner_event_` → `banner_event.zip`). If
  stripping leaves nothing (`___`), use the trimmed prefix as-is (`___.zip`).
- **Single-file headers:** `Content-Type` per output format
  (`image/jpeg`, `image/png`, `image/webp`, `image/avif`) and
  `Content-Disposition: attachment; filename="<prefix>1.<ext>"`.
- **Domain term:** **Job Result** added to `CONTEXT.md`; **Job** definition now
  says "producing one Job Result". Done during grilling.
- **No ADR:** easy to reverse, no hard trade-off.

## Acceptance criteria

- [x] 1 image × 1 Profile, success → download is the image, correct
      `Content-Type` and filename `<prefix>1.<ext>`.
- [x] 1 image × 1 Profile, failure → Job `failed`, `GET /api/jobs/:id` returns
      `error` with the reason, `/download` → 404, UI shows the reason, no
      download triggered.
- [x] 1 image × N Profiles (N ≥ 2) → ZIP, as today.
- [x] N images (N ≥ 2) × any Profiles → ZIP, as today.
- [x] ZIP download has `Content-Disposition` filename per the rule above,
      including the all-separators fallback.
- [x] Existing ZIP behaviour (folders, `_failures.txt`, progress) unchanged.

## Work (expected touch points)

- `server/src/jobArchive.ts` — build result as either a single file
  (buffer + filename + content type) or a ZIP; 1×1 failure surfaces the reason.
- `server/src/job.ts` — store result (buffer, filename, content type) instead
  of `zipBuffer`; `failJob` takes a reason.
- `server/src/jobProcessor.ts` — glue for the above.
- `server/src/app.ts` — `GET /api/jobs/:id` adds `error`; `/download` sends
  stored content type + `Content-Disposition`.
- ZIP filename helper next to `renderFilename` (`filenamePrefix.ts`).
- `src/composables/useJobSubmission.ts` + `JobSubmissionView.vue` — show
  server `error` reason on failure.
- Tests: `jobArchive.test.ts`, `jobsApi.test.ts` / `jobFailures.test.ts`,
  `JobSubmissionView.spec.ts`, `e2e/job-submission.spec.ts`.
- Docs: `.scratch/batch-image-processing/spec.md` API section; ADR-0009 mention
  of `zipBuffer` / `{ zip, failures }` if it no longer matches.

## Comments

Implemented test-first (2026-12-11), seams agreed up front: `buildJobResult`
(pure), the Job HTTP API, `JobSubmissionView`, and one e2e.

- `jobArchive.ts` → `jobResult.ts`, `buildJobArchive` → `buildJobResult`
  (git mv), matching the **Job Result** glossary term. Returns
  `{ result: JobResult | null, failures }`; `JobResult` = buffer + filename +
  content type, for both the single image and the ZIP. ZIP name via
  `renderZipFilename` in `filenamePrefix.ts`.
- `job.ts` stores `result` instead of `zipBuffer`; `failJob(id, reason?)`.
  `GET /api/jobs/:id` adds `error`. `/download` uses `res.attachment()` +
  the stored content type.
- UI: on `failed` with `error`, shows "The image could not be processed:
  <reason>"; otherwise the old generic message.
- Tests: 8 new in `jobResult.test.ts` (incl. 5 ZIP-name cases), 3 new in
  `jobsApi.test.ts`, 1 new UI test, 1 new e2e + ZIP-name assertion on the
  golden path. Existing one-image × one-Profile tests (`jobsApi`,
  `jobFormats`, `jobFitModes`) now read the single file through the new
  `submitAndAwaitResult` helper; `submitAndAwaitJob` stays for ZIP Jobs and
  asserts the content type.
- Docs: `spec.md` user story 28 + download API line; update note appended to
  ADR-0009. ADR-0010's `jobArchive.ts` mentions left as historical record.

Results: server unit 62 (+1 skipped), frontend unit 35,
`e2e/job-submission` 6/6 (chromium/firefox/webkit), `vue-tsc`, server `tsc`,
oxlint, eslint clean.

Environment notes (pre-existing, not fixed here):
- Frontend unit tests fail wholesale under Node 26 (`localStorage` is
  undefined: Node's own web storage shadows jsdom's). Ran them with
  `NODE_OPTIONS=--no-experimental-webstorage`.
- Ports 3000/5173 were held by another dev server, so e2e ran against
  isolated servers on 5174/3001 via a throwaway Playwright config (deleted).

