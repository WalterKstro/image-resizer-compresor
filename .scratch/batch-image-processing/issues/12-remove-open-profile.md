# 12 — Remove Open Profile ("One-off configuration")

**What to build:** Remove the Open Profile concept entirely — the ad-hoc,
unsaved config path surfaced as the "One-off configuration" card. Every Job
now requires selecting one or more saved Profiles; there is no ad-hoc
configuration path. Decision made in a grilling session (2026-09-04),
recorded in ADR-0010.

**Blocked by:** None.

**Status:** done

## Scope

In scope: deleting the Open Profile code path end-to-end — frontend card/UI,
wire representation, server-side classification, reserved names, and every
test that exercises it. Out of scope: any other change to Profile selection
UX from ticket 11 (cards, filter, inline create/edit dialog all stay).

## Work

- [x] `src/components/ProfileSelector.vue` — remove the "One-off
      configuration" card (`profile-card-oneoff`, `open-profile-option`),
      its checkbox/`openProfileEnabled` state, the `oneoff-fields`
      block/watcher, and the `openProfile` `defineModel`.
- [x] `src/components/JobSubmissionView.vue` — remove the "Save Open Profile
      as…" post-run button, `submittedOpenProfile`, and `openProfile`
      passthrough to `useJobSubmission`.
- [x] `src/composables/useJobSubmission.ts` — remove the `openProfile` param
      and its merge into `payloadProfiles`; update the validation message
      ("Select at least one Profile or configure the Open Profile." → "Select
      at least one Profile.").
- [x] `src/composables/useProfiles.ts` — drop the reserved-name error copy
      and `isReservedProfileName` check entirely (Open Profile's output
      folder no longer exists).
- [x] `server/src/jobArchive.ts` — remove `isOpenProfileEntry`,
      `OPEN_PROFILE_FOLDER`, and the `custom`-folder filing rule; `NamedProfile`
      now requires `name`, and every Profile files under its own name.
- [x] `server/src/profileValidation.ts` — remove the "at most one Open
      Profile (unnamed entry) per Job" rule and the reserved-name check;
      require every Profile to carry a non-empty `name`.
- [x] `server/src/profileSchema.ts` — removed `RESERVED_NAMES` and
      `isReservedProfileName` entirely — `custom` and `open` are free (per
      the grilling session; ADR-0010).
- [x] `src/types/profile.ts` / `server/src/profileSchema.ts` — dropped the
      "shared by a saved Profile and the Open Profile" comment on
      `ProfileConfig`.
- [x] Tests — removed/rewrote the Open-Profile-specific cases in:
      `src/__tests__/ProfileSelector.spec.ts` (4 cases),
      `src/__tests__/useProfiles.spec.ts` and
      `src/__tests__/JobSubmissionView.spec.ts` (reserved-name cases),
      `server/src/jobArchive.test.ts`, `server/src/jobFanout.test.ts`
      (also dropped the now-obsolete reserved-name HTTP tests),
      `server/src/jobRequestRobustness.test.ts` (replaced the Open-Profile
      case with two blank/empty-name rejection cases), `e2e/job-submission.spec.ts`.
- [x] Re-ran unit (31 frontend + 48 backend, 1 unrelated HEIC skip),
      typecheck (`vue-tsc --build` + server `tsc --build`), and lint
      (`oxlint` + `eslint`) — all clean. `grep` sweep across `src/`,
      `server/src/`, `e2e/` for Open-Profile terms returns nothing.

## Comments

Not touched: `.scratch/batch-image-processing/spec.md` and
`issues/11-profile-selection-ux.md` — left as historical record of the
original (now reversed) scope, per the grilling session.

E2E (`chromium` project) run against the dev server: fails at
`page.getByRole('button', { name: 'Create your first Profile' })` — but this
is a pre-existing gap from ticket 11 (already `done` before this session),
unrelated to Open Profile. `ProfileSelector.vue`'s empty state has never
rendered that button; `ProfileSelector.spec.ts` even asserts its absence.
Not fixed here — out of scope for this ticket. Worth its own ticket if the
empty-state golden-path e2e should actually pass.
