# 08 — Job submission & status UI

**What to build:** The full user-facing Job flow — upload a batch, choose saved Profiles and/or configure an Open Profile, enter a naming pattern, submit, watch progress, and get the ZIP automatically — wired to the complete backend built in tickets 03–06.

**Blocked by:** 03, 04, 05, 06, 07

**Status:** done

- [x] User can upload multiple images in one batch.
- [x] User can multi-select saved Profiles (from ticket 07's Profile management) to run against the batch.
- [x] User can configure an Open Profile at submission time, combinable with saved Profile selection.
- [x] User can save their Open Profile configuration as a new named Profile after a run.
- [x] A naming-pattern input is required before submission; a clear validation error shows if it's missing or lacks `[sequential]`.
- [x] A clear validation error shows if the user submits with no Profiles and no Open Profile selected.
- [x] A clear rejection message is shown if the batch exceeds the configured soft limits (surfacing the backend's validation error from ticket 05).
- [x] After submission, the UI polls `GET /api/jobs/:jobId` on an interval and shows progress (e.g. "23 of 30 done").
- [x] On completion, the UI triggers the ZIP download automatically.
- [x] If the Job completed with failures, the UI surfaces that a `_failures.txt` is included in the download.

## Comments

`src/composables/useJobSubmission.ts` (submit/validate/poll/auto-download logic) + `src/components/JobSubmissionView.vue` (form/progress/completion UI), wired into `App.vue` alongside `ProfilesView`. Added a Vite dev-server proxy (`/api` → `http://localhost:3000`) in `vite.config.ts` so the frontend dev server can reach the backend locally.

**Small backend extension needed for this ticket**, TDD'd at the same Job HTTP API seam: `GET /api/jobs/:jobId` now also returns `failureCount` on a completed Job (`server/src/jobStore.ts`, `jobProcessor.ts`, `app.ts`), since the UI needs to know whether to mention `_failures.txt` without downloading and unzipping the result first. Tests added to `server/src/jobFailures.test.ts`.

Per the ticket's own scope, there's no Vitest component test for this view — the spec's Testing Decisions explicitly reserve UI-wiring coverage for ticket 09's Playwright E2E test, with component tests reserved for isolated cases like ticket 07's Profile-name validation. Instead, verified manually against a real running backend + frontend dev server with a throwaway Playwright script (written, run, and deleted — not part of this commit): golden path with an Open Profile end-to-end (real upload → real submit → real progress polling → real auto-triggered ZIP download), both validation-error messages (missing `[sequential]`, no Profiles/no Open Profile selected), and a saved-Profile selection producing the correctly-named folder in the downloaded ZIP (confirmed via `unzip -l`).

**Bug caught and fixed during that manual verification**: `useProfiles()` created independent local state per call (`ref([])` inside the function body), so a Profile created in `ProfilesView` never appeared in `JobSubmissionView`'s checkbox list without a full page reload — they weren't sharing state. Fixed by hoisting the `profiles` ref to module scope as a singleton, shared by every caller. This also affects ticket 07's already-shipped `ProfilesView`, though it wasn't visible there since that ticket only ever mounted one instance of the composable at a time.

**Code-review follow-up (fixed):** a review after this ticket landed found six real issues, all fixed:
- The module-singleton fix above broke test isolation: `beforeEach(() => localStorage.clear())` in `ProfilesView.spec.ts` didn't reset the in-memory singleton (only loaded once at import). Added `__resetProfilesForTests()` (exported test-only from `useProfiles.ts`) and call it from both `ProfilesView.spec.ts`'s and a new `useProfiles.spec.ts`'s `beforeEach`. The new file also adds a regression test asserting two `useProfiles()` calls share state, and a test for the next finding.
- `useProfiles().createProfile`/`updateProfile` didn't reject a blank name — `saveOpenProfile()` in `JobSubmissionView` could create a nameless Profile (colliding with real Open Profile handling downstream). Now rejected in the composable itself (`Profile name is required.`), not just via the `required` HTML attribute on `ProfilesView`'s form (which the Save-as-Profile button, being `type="button"` outside form submission, never benefited from).
- `useJobSubmission`'s `submit()` and `poll()` had no error handling around `fetch`/`.json()` — a network blip during either would throw inside a fire-and-forget call, silently freezing the UI in `'submitting'`/`'processing'` with the button disabled forever, with no way to recover short of a reload. Both now wrapped in try/catch: `submit()` surfaces a clear error and resets to `idle`; `poll()` keeps retrying rather than dying (a transient blip shouldn't be fatal).
- `poll()`'s `setTimeout` recursion had no cancellation, so it would keep firing for a stale `jobId` if the component were ever unmounted mid-poll. Added an `onUnmounted` guard (a real risk with ticket 09's future routing, not observed today since `JobSubmissionView` is always mounted).
- The Open Profile config fields stayed editable while a Job was submitting/processing, so a user editing them mid-flight and then clicking "Save as Profile" would save the *edited* values, not the ones actually submitted. Fixed two ways: the whole form is now wrapped in a `<fieldset :disabled="isBusy">`, and — as the real correctness fix, not just UX — `useJobSubmission` now captures `submittedOpenProfile` at submit time, and `saveOpenProfile()` reads that snapshot instead of the live form.
