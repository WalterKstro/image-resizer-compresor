# Open Profile is removed — every Job selects only saved Profiles

Open Profile (the "One-off configuration" card) let a Job run against an
unsaved, ad-hoc config, represented on the wire as a Profile entry with an
absent `name` — a sentinel (`isOpenProfileEntry` in `jobArchive.ts`, ADR-0009)
threaded through validation (`profileValidation.ts`'s "at most one per Job"
rule), reserved names (`custom`, `open` in `profileSchema.ts`), a dedicated
selector card plus post-run "Save as…" flow, and five-plus test files across
frontend/backend/e2e. We removed it: per ADR-0002 (personal, single-user
tool), creating a throwaway named Profile costs nothing, so the sentinel-based
second configuration path bought no real convenience. Every Job now requires
selecting one or more saved Profiles; there is no ad-hoc configuration path.

## Considered Options

- **Keep Open Profile as-is** — rejected: the wire sentinel, reserved names,
  and dedicated validation/test surface outweigh the convenience for a
  single-user tool.
- **Keep ad-hoc entry but stop calling it a Profile** (e.g. a "configure and
  save" button instead of a selectable card) — rejected: still two
  configuration paths to maintain for the same marginal benefit.

## Consequences

- `CONTEXT.md`'s **Open Profile** glossary entry and the "or a one-off
  configuration entered per run" pitch clause are removed.
- Supersedes the "Open-Profile → `custom` folder rule" clause of ADR-0009:
  once implemented, `jobArchive.ts` owns only `NamedProfile`, not
  `isOpenProfileEntry`.
- `custom` and `open` stop being reserved Profile names — both free up (code
  change in `profileSchema.ts`, not yet applied).
- The wire no longer accepts a Profile entry with an absent `name`.
- `.scratch/batch-image-processing/spec.md` and
  `issues/11-profile-selection-ux.md` describe Open Profile as shipped scope;
  left untouched as the historical record of the decision this ADR reverses.
- Removing the code (`ProfileSelector.vue`'s card, `useJobSubmission.ts`,
  `isOpenProfileEntry`, the reserved-name change, and the five-plus affected
  tests) is a separate follow-up task, not done as part of this decision.
