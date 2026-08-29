# 09 — Playwright golden-path E2E test

**What to build:** One end-to-end test proving the UI wiring works as a whole, using the existing Playwright `e2e/` scaffold as prior art. This covers wiring only, not domain-logic edge cases (those live at the Job API seam in tickets 02–06).

**Blocked by:** 08 — Job submission & status UI

**Status:** done

- [x] Test uploads a small batch of images through the real UI.
- [x] Test selects a saved Profile plus configures the Open Profile.
- [x] Test submits the Job and waits for completion via the UI's own polling/progress display.
- [x] Test downloads the resulting ZIP and asserts it was received (existence/non-empty), without re-asserting the domain-logic content already covered by backend integration tests.
- [x] Test lives alongside `e2e/vue.spec.ts` using the existing Playwright config.

## Comments

New `e2e/job-submission.spec.ts`: creates a saved Profile via the Profile UI, uploads two images, selects the saved Profile plus an Open Profile, submits, waits for the "Job complete" text the UI's own polling produces, then asserts the downloaded file exists and is non-empty (`statSync(...).size > 0`) — no ZIP-content assertions, per the ticket's own scope boundary.

**Playwright config needed a real fix to make this test runnable at all**: the existing `playwright.config.ts` only had a `webServer` for the Vite frontend — nothing started the backend, so `/api` calls would 404 against Vite's own dev server. Changed `webServer` to an array with a second entry (`cwd: 'server'`, port 3000, same dev/CI-build branching pattern as the frontend entry). Also added a `preview.proxy` block to `vite.config.ts` mirroring the existing `server.proxy` — Vite's dev-server proxy config doesn't carry over to `vite preview` automatically, so the CI path (`npm run preview`) would otherwise have been silently unproxied.

**Also fixed a stale regression**: `e2e/vue.spec.ts` still asserted on the scaffold's original `<h1>You did it!</h1>`, which ticket 07 replaced with `ProfilesView`/`JobSubmissionView`. It would have failed the moment anyone actually ran it. Updated to assert on the current `<h2>` headings ("New Job", "Profiles").

**Environment limitation, not fixed**: only the Chromium Playwright browser is installed on this machine (no Firefox/WebKit binaries) — pre-existing, not caused by this ticket. `bun run test:e2e` with no `--project` filter will fail on the firefox/webkit projects here; run with `--project=chromium`, or run `bunx playwright install` first if you want all three.
