# 03 — Multi-Profile + Open Profile fan-out

**What to build:** A Job that runs a batch of images against several selected Profiles at once, optionally combined with a one-off Open Profile, with results organized per-Profile in the output ZIP — the core reason Profiles exist (per ADR-0003).

**Blocked by:** 02 — Core Job API: single image, single Profile, happy path

**Status:** done

- [x] `POST /api/jobs` accepts multiple images and multiple `profiles` entries; every image is processed against every selected Profile. (Already generic in ticket 02's `jobProcessor.ts`.)
- [x] A `profiles` entry with no `name` is treated as the Open Profile and assigned the reserved `custom` output folder; at most one such entry is allowed per Job (reject with a validation error if more than one is submitted).
- [x] Rejects with a validation error if a named Profile uses the reserved name `custom` or `open` (case-insensitive).
- [x] The Open Profile can be combined with one or more saved Profiles in the same Job (not mutually exclusive).
- [x] The result ZIP contains one subfolder per selected Profile (named by the Profile's `name`), plus a `custom` subfolder if an Open Profile was included.
- [x] Filenames are rendered from `namingPattern` with `[sequential]` substituted per Profile-folder, ordered by upload order, reset to `1` for each Job, and zero-padded to the batch's digit count (e.g. `_1`..`_12` all pad to two digits when the batch has 10+ items).
- [x] Vitest integration test: submit a Job with 2+ saved Profiles and an Open Profile against a small batch, unzip, and assert on folder structure, per-folder file counts, and zero-padded filenames.

## Comments

New file `server/src/profileValidation.ts` holds reserved-name and Open Profile-count validation, used from `app.ts`. Tests in `server/src/jobFanout.test.ts`. Extracted shared test scaffolding (server bootstrap, form builder, poll/unzip helper) into `server/src/testSupport.ts` so tickets 04–06 can reuse it without duplicating boilerplate.

**Code-review follow-up (fixed):** a review after tickets 03–07 landed found three real bugs here, all fixed with new tests in `server/src/jobRequestRobustness.test.ts`:
- Two named Profiles sharing the same name silently overwrote each other in the ZIP (no error). `validateProfiles` now rejects duplicate names among named (non-Open) profiles.
- A Profile submitted with `name: ''` passed the "no name" Open-Profile check in `validateProfiles` (which used a falsy check) but `jobProcessor.ts`'s folder assignment used `??` (nullish-only), so it landed at the ZIP root instead of `custom/`. Both now share one `isOpenProfileEntry()` helper (exported from `profileValidation.ts`) so there's a single source of truth.
- The reserved-name check didn't trim whitespace (backend accepted `"custom "` where the frontend's equivalent check trims) — now trims before comparing.

**Accepted, not fixed:** the reserved-names list (`custom`/`open`) is duplicated between `server/src/profileValidation.ts` and `src/types/profile.ts` with no shared module, since frontend and backend are separate packages with no workspace tooling linking them. Cross-referencing comments added in both files as a guardrail; a real fix would mean introducing monorepo/workspace infra, which is out of scope here.
