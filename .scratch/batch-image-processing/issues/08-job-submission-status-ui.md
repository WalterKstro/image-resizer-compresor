# 08 — Job submission & status UI

**What to build:** The full user-facing Job flow — upload a batch, choose saved Profiles and/or configure an Open Profile, enter a naming pattern, submit, watch progress, and get the ZIP automatically — wired to the complete backend built in tickets 03–06.

**Blocked by:** 03, 04, 05, 06, 07

**Status:** ready-for-agent

- [ ] User can upload multiple images in one batch.
- [ ] User can multi-select saved Profiles (from ticket 07's Profile management) to run against the batch.
- [ ] User can configure an Open Profile at submission time, combinable with saved Profile selection.
- [ ] User can save their Open Profile configuration as a new named Profile after a run.
- [ ] A naming-pattern input is required before submission; a clear validation error shows if it's missing or lacks `[sequential]`.
- [ ] A clear validation error shows if the user submits with no Profiles and no Open Profile selected.
- [ ] A clear rejection message is shown if the batch exceeds the configured soft limits (surfacing the backend's validation error from ticket 05).
- [ ] After submission, the UI polls `GET /api/jobs/:jobId` on an interval and shows progress (e.g. "23 of 30 done").
- [ ] On completion, the UI triggers the ZIP download automatically.
- [ ] If the Job completed with failures, the UI surfaces that a `_failures.txt` is included in the download.
