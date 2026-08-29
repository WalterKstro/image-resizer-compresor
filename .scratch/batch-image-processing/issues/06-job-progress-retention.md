# 06 — Job progress reporting & result retention

**What to build:** Accurate in-flight progress reporting across a multi-Profile batch, plus a retention window so completed results survive a dropped first download, with automatic cleanup afterward so disk usage doesn't grow unbounded on this unattended personal tool.

**Blocked by:** 03 — Multi-Profile + Open Profile fan-out

**Status:** done

- [x] `GET /api/jobs/:jobId` reports progress as `(done, total)` counted over every `(image, profile)` pair in the Job, updating as processing proceeds (not just at completion). Already implemented in ticket 02; confirmed with a dedicated mid-flight test.
- [x] Completed Job results (temp files and the assembled ZIP) remain downloadable for a fixed retention window after completion.
- [x] A cleanup process automatically deletes Job results once the retention window has elapsed, with no manual cleanup step required.
- [x] No persistent Job history is kept beyond the retention window (per spec's Out of Scope) — Job state lives in an in-process store, not a database. Cleanup fully removes the job from the store (not just the ZIP), so `GET /api/jobs/:jobId` 404s after the window too.
- [x] Vitest integration test: poll a multi-pair Job mid-flight and assert `done` increases monotonically toward `total`; a test (using a shortened/injectable retention window, or direct exercise of the cleanup routine) verifies results become unavailable after cleanup runs.

## Comments

Default retention is 1 hour (`JOB_RETENTION_MS` env var, operator-configurable — the spec only said "some time," no exact number given). `createApp()` now also accepts `{ retentionMs }` for test injection, alongside the existing `{ limits }`. `jobStore.ts` gained `deleteJob`; new `jobCleanup.ts` schedules an `unref()`'d `setTimeout` after a job finishes (success or failure) that removes it from the store. Progress-monotonicity is tested by tight-loop polling a real 24-pair job (8 images × 3 profiles at 400×400) — verified stable across repeated runs locally, but it's a timing-based test at the HTTP seam (per the spec's own testing approach), so if it ever flakes in CI, that's the known trade-off, not a design flaw. Tests in `server/src/jobProgress.test.ts`.
