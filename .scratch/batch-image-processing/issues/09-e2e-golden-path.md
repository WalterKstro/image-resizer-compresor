# 09 — Playwright golden-path E2E test

**What to build:** One end-to-end test proving the UI wiring works as a whole, using the existing Playwright `e2e/` scaffold as prior art. This covers wiring only, not domain-logic edge cases (those live at the Job API seam in tickets 02–06).

**Blocked by:** 08 — Job submission & status UI

**Status:** ready-for-agent

- [ ] Test uploads a small batch of images through the real UI.
- [ ] Test selects a saved Profile plus configures the Open Profile.
- [ ] Test submits the Job and waits for completion via the UI's own polling/progress display.
- [ ] Test downloads the resulting ZIP and asserts it was received (existence/non-empty), without re-asserting the domain-logic content already covered by backend integration tests.
- [ ] Test lives alongside `e2e/vue.spec.ts` using the existing Playwright config.
