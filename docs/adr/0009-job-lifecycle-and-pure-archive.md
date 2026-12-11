# The Job lifecycle is one module; the archive build is a pure function

The Job run was spread over four modules: `jobStore.ts` exposed
`updateJob(Partial<Job>)` (any field, any order, no enforced state machine),
`jobCleanup.ts` was a six-line `setTimeout` wrapper, `app.ts` and
`jobProcessor.ts` each computed the fan-out cardinality
(`images.length * profiles.length`), and every Job test drove the work through
`POST /api/jobs` plus a live polling loop because the ZIP-building logic was
welded to `updateJob` and `scheduleCleanup`.

We split it two ways:

- **`job.ts`** owns the lifecycle: `startJob(cardinality, retentionMs)` →
  `beginProcessing` → `reportProgress` → `completeJob` | `failJob` →
  `getJob`. One verb per legal transition instead of an open `Partial`. The
  retention timer is scheduled inside `completeJob` / `failJob`; retention
  rides on the Job record from `startJob`. Absorbs `jobStore.ts` and
  `jobCleanup.ts`, both deleted.
- **`jobArchive.ts`** is the pure core: `buildJobArchive(images, profiles,
  filenamePrefix, onProgress?) → { zip, failures }`. No store, no HTTP, no
  timers. Owns `NamedProfile`, `isOpenProfileEntry`, and the Open-Profile →
  `custom` folder rule.
- **`jobProcessor.ts`** shrinks to glue: call `buildJobArchive`, thread its
  result and progress into `job.ts`.

## Consequences

- Cardinality is computed once, in `app.ts`, and passed to `startJob`;
  `jobProcessor` reads `job.progress.total`.
- `buildJobArchive` is tested directly (`jobArchive.test.ts`) — fan-out,
  folder naming, `_failures.txt`, progress callback — with no server boot.
- HTTP behaviour and the `GET /api/jobs/:id` response shape are unchanged;
  the existing HTTP-level tests all still pass untouched.
- `runJob` no longer takes `retentionMs`.

## Update (ticket 14)

`jobArchive.ts` / `buildJobArchive` became `jobResult.ts` / `buildJobResult`,
returning `{ result: JobResult | null, failures }` instead of `{ zip, failures }`:
a one-image × one-Profile Job's Job Result is the output image itself, not a
ZIP. `job.ts` stores that `JobResult` (buffer, filename, content type) in place
of `zipBuffer`, and `failJob` takes an optional reason. The pure-core split
described above is unchanged.

## Update (cancelling a Job, 2026-12-11)

A Job still `pending` or `processing` can be cancelled: `DELETE /api/jobs/:id`
→ `cancelJob` → status `cancelled` (terminal, retained like the others; 409
once the Job finished, 404 if unknown). Each Job record owns an
`AbortController`; `runJob` passes its signal to `buildJobResult`, which
checks it before every image/Profile pair and rejects with
`JobCancelledError`. A pair already under way finishes first (sharp is not
interrupted). The lifecycle verbs ignore a Job that is no longer running, so
a late `reportProgress` / `completeJob` / `failJob` can't revive it.
