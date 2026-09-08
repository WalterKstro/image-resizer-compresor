# The Profile config schema is a single shared module owned by the server

The Profile invariants — positive-integer dimensions, the four Fit Modes, the
Pad Colour rule, reserved names, and "drop Pad Colour unless Pad" — were
re-implemented in five modules across the frontend/backend split
(`types/profile.ts`, `useProfiles`, `useJobSubmission`, `profileValidation.ts`,
`imageProcessing.ts`), four carrying a `keep in sync` comment. The next Profile
field would have cost five edits. We consolidated the config slice — type,
constants, `validateProfileConfig`, `normalizeProfileConfig` — into one
dependency-free module, `server/src/profileSchema.ts`.

## Considered Options

- **Bun/npm workspace with a `packages/profile-schema` package** — rejected:
  the server is built in Docker with build context `./server` and cannot see a
  sibling package; a workspace would mean restructuring the Docker build,
  smoke-test script, and both `tsconfig` graphs for a personal single-user tool
  (ADR-0002).
- **A root-level `shared/` directory** — rejected for the same Docker
  build-context reason.
- **Keep the duplication, add a drift-guard test** — rejected: a guard rail,
  not a seam; the invariants still live in N places.

## Consequences

- **The server owns the file.** It is the trust boundary — the client mirrors
  the contract, not the reverse. It lives under `server/src/` so the server
  build is unchanged (still `COPY src ./src`, `rootDir: src`).
- **The frontend reaches "up" into `server/src/`** via a `@shared` alias
  (`vite.config.ts` + `tsconfig.app.json` `paths` + the file added to
  `include`). vitest inherits the alias through `mergeConfig`.
- **`profileSchema.ts` stays framework- and dependency-free** — no `sharp`, no
  Vue, no Node globals — so both bundlers can consume it. `imageProcessing.ts`
  keeps only the sharp mapping; `ProcessingProfile` is gone, replaced by the
  shared `ProfileConfig`.
- **Fit Mode UI copy** (labels + hints) moved to `src/utils/fitModeCopy.ts` —
  presentation, not contract.
- **Behaviour changes at `POST /api/jobs`:**
  - Pad Colour is validated only when `fit === 'pad'` (matching the frontend),
    where the server previously validated any present `padColor`. No endpoint
    accepted a meaningful Pad Colour without Pad, so no observable effect.
  - An unknown output `format` or an out-of-range `compressionLevel` (not an
    integer 0–100) is now rejected with a 400 up front, instead of surfacing
    later as a per-image/Profile failure in `_failures.txt`. The frontend
    already constrained both through the form; this closes the gap for direct
    API callers.
- The same `@shared` alias also single-sources `filenamePrefix.ts`
  (`isValidFilenamePrefix` + `renderFilename`; renamed from `namingPattern.ts`
  by ADR-0005), which had the same `keep in sync` comment.
