# 07 — Profile management UI

**What to build:** A frontend view where the user creates, edits, and deletes named Profiles, persisted in the browser so presets survive across sessions without any backend involvement (Profiles are client-owned per ADR-0002).

**Blocked by:** None — can start immediately (pure `localStorage`, independent of the backend track).

**Status:** done

- [x] User can create a named Profile with max width, max height, compression level, and output format.
- [x] User can edit an existing Profile's settings.
- [x] User can delete a Profile.
- [x] Profiles persist in `localStorage` and survive a browser restart/tab close.
- [x] Creating or renaming a Profile to `custom` or `open` is blocked with a clear validation message (case-insensitive; these names are reserved for the Open Profile's ZIP folder — per spec).
- [x] A small, isolated component test (Vitest, following `src/__tests__/App.spec.ts` as prior art) covers the reserved-name validation.

## Comments

`src/types/profile.ts` (Profile shape + `isReservedProfileName`), `src/composables/useProfiles.ts` (localStorage-backed CRUD, returns `{ok, error}` rather than throwing), `src/components/ProfilesView.vue` (form + list), wired into `App.vue` in place of the scaffold placeholder. Updated the pre-existing `App.spec.ts` assertion since it was literally checking for the old "You did it!" placeholder text.

Also fixed a real config gap while working on this: the root `vitest.config.ts` didn't exclude `server/**`, so `bun run test:unit` at the repo root was picking up the backend's real-HTTP integration tests and timing them out under the frontend's `jsdom` environment. Added `'server/**'` to its exclude list — this was a pre-existing gap from ticket 01, not something ticket 07 introduced, but it surfaced here.

Per the ticket's stated test scope, only the reserved-name validation is covered by an automated test; basic create/edit/delete/persist behavior is implemented but not separately test-driven (matches the ticket's single specified seam).
