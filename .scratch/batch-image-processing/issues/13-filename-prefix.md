# 13 — Filename Prefix replaces the `[sequential]` token

**What to build:** Drop the `[sequential]` placeholder token. The Job-level
naming field becomes a plain **Filename Prefix**; the sequential number is
appended automatically at the end, before the extension. Typing
`semilleros_saber_` is enough — output is `semilleros_saber_1.jpg`,
`semilleros_saber_2.jpg`, … From a grilling session (2026-09-07).

**Blocked by:** None (frontend + Job API + shared module only).

**Status:** done

## Decisions (from grilling)

- **Position:** the number is always a trailing suffix, immediately before
  `.ext`. It can no longer be placed mid-filename.
- **Separator:** the prefix is a literal string. Output = `prefix + number` with
  nothing inserted. `semilleros_saber_` → `semilleros_saber_1.jpg`;
  `semilleros_saber` → `semilleros_saber1.jpg`. The user owns the trailing `_`.
- **Padding:** unchanged — zero-padded to the batch's digit count, reset to 1
  per Job, ordered by upload order.
- **Validation:** required, non-empty after `trim()`. No character-set
  validation (out of scope, as today).
- **`trim`:** `renderFilename` receives the already-trimmed prefix, so no
  accidental trailing spaces in output filenames.
- **No back-compat:** `[sequential]` support is removed entirely (single-user
  tool, no persisted Jobs).
- **Domain term:** `Naming Pattern` → **Filename Prefix** in `CONTEXT.md` and
  the UI label. Identifiers renamed to match.
- **Docs:** `ADR-0005` updated in place (same filename). `spec.md` user stories
  11 / 12 / 30, the API section, and the two "Out of Scope" mentions updated.

## UI (JobSubmissionView.vue)

- Label: **Filename prefix**. Placeholder: `banner_event_`.
- Help `<small>` under the input: "A sequential number is appended
  automatically."
- **Live preview** below the input: `→ {prefix}{seq}.{ext}`, plain grey text,
  no highlighting. Shown whenever the prefix is non-empty.
  - `seq` padding: from the uploaded file count if any files are selected
    (state B — `banner_event_01.jpg` once 25 files are in), else 1 digit.
  - `ext`: from the first selected Profile's format, else `jpg`.
- Error on empty submit: "Filename prefix is required."

## Work

- [x] `server/src/namingPattern.ts` → `server/src/filenamePrefix.ts` (git mv).
      Removed `SEQUENTIAL_TOKEN`. `isValidNamingPattern` → `isValidFilenamePrefix`
      (`typeof === 'string' && value.trim().length > 0`). `renderFilename` →
      `` `${prefix.trim()}${padded}.${extension}` ``.
- [x] `server/src/app.ts` — `req.body.namingPattern` → `filenamePrefix`; import
      + error message `"filenamePrefix is required"`.
- [x] `server/src/jobArchive.ts`, `jobProcessor.ts` — param rename.
- [x] `server/src/testSupport.ts` — form field + default `'banner_event_'`.
- [x] `src/composables/useJobSubmission.ts` — import, `SubmitParams.filenamePrefix`,
      non-empty validation, FormData key, error copy.
- [x] `src/components/JobSubmissionView.vue` — ref rename, label, placeholder,
      `.field-help` line, `filenamePreview` computed + `data-testid` span,
      submit wiring.
- [x] `CONTEXT.md`, `docs/adr/0005-*.md` (title + body), `0008` / `0009` pointer
      refs, `.scratch/.../spec.md`.
- [x] Tests: no standalone `namingPattern.test.ts` existed (seam = HTTP API).
      Updated `jobsApi` (blank-prefix reject + bare-prefix accept),
      `jobRequestRobustness`, `jobArchive`, `jobFanout`, `jobFailures`,
      `jobProgress`, `jobFormats`, `jobFitModes`, `testSupport`. Added 2
      `JobSubmissionView.spec.ts` preview tests. Updated `e2e/job-submission`
      (field name + preview assertion).

## Comments

Implemented after the grilling session (2026-09-07). All green:
server unit 49 (+1 skipped), frontend unit 34, `e2e/job-submission` 3/3
(chromium/firefox/webkit), type-check + lint clean.

While fixing the e2e I also repaired two **pre-existing** breakages in
`e2e/job-submission.spec.ts` unrelated to this ticket (stale since the
"Remove Open Profile" / selector-redesign commits): the empty-state button is
`New Profile` not `Create your first Profile`, and the select checkbox now
shares the card with a "Mark … for deletion" checkbox so it needs an exact
`getByRole('checkbox', { name, exact: true })`.

Still red and **out of scope**: `e2e/vue.spec.ts` ("visits the app root url")
asserts `.p-panel-title` reads `['New Job', 'Profiles']` — the app shell no
longer uses those panels. Needs its own cleanup.
