# 10 — Profile Fit Modes (Contain / Cover / Pad / Stretch)

**What to build:** Give every Profile (and the Open Profile) a `fit` field so a Profile can produce output at *exactly* its `width`×`height` — the WordPress-CMS case where a bounded down-scale isn't enough. Rename `maxWidth`/`maxHeight` to `width`/`height`, add `padColor` for Pad mode, allow upscaling for the exact-dimension modes, and migrate existing `localStorage` Profiles. Per ADR-0007; glossary in `CONTEXT.md` (Fit Mode, Contain, Cover, Pad, Stretch, Pad Colour).

**Blocked by:** None (04 and 07 are done — this modifies both).

**Status:** done

## Behaviour

Fit Mode → `sharp` resize options. Mind the vocabulary collision: our **Contain** is `sharp`'s `fit: 'inside'`; our **Pad** is `sharp`'s `fit: 'contain'`.

| Mode | `sharp` options | Output dims | Upscales? |
|---|---|---|---|
| `contain` (default) | `{ fit: 'inside', withoutEnlargement: true }` | ≤ box, varies with source aspect | No |
| `cover` | `{ fit: 'cover', position: 'center' }` | exactly `width`×`height` | Yes |
| `pad` | `{ fit: 'contain', background: <padColor> }` | exactly `width`×`height` | Yes |
| `stretch` | `{ fit: 'fill' }` | exactly `width`×`height` | Yes |

`padColor`: hex string or `transparent` (→ `{ r:0, g:0, b:0, alpha:0 }`, which sharp flattens to white on alpha-less output formats). Default `#ffffff`. Only meaningful for `pad`.

## Backend

- [x] `server/src/imageProcessing.ts` — `ProcessingProfile` gains `width`, `height` (renamed from `maxWidth`/`maxHeight`), `fit: 'contain' | 'cover' | 'pad' | 'stretch'`, `padColor?: string`. `processImageForProfile` builds the resize options per the table above. Update the module comment (the sharp naming collision is worth a sentence).
- [x] `server/src/profileValidation.ts` — validate each profile entry: `width`/`height` required positive integers; `fit`, if present, one of the four values (absent → `contain`); `padColor`, if present, a valid hex colour (`#rgb`/`#rrggbb`) or the literal `transparent`. Reject with the same 4xx validation-error shape as the existing checks.
- [x] `server/src/app.ts` (or wherever the multipart `profiles` array is parsed) — thread the new fields through; default `fit` to `contain` when the client omits it.
- [x] Existing tests that build profile fixtures with `maxWidth`/`maxHeight` (`jobsApi.test.ts`, `jobFanout.test.ts`, `jobFormats.test.ts`, `jobFailures.test.ts`, `jobRequestRobustness.test.ts`, `testSupport.ts`) — update to `width`/`height`.

## Frontend

- [x] `src/types/profile.ts` — `Profile` gains `width`/`height` (renamed), `fit: FitMode`, `padColor?: string`. Add `FitMode` type + a `FIT_MODES` list for the selector.
- [x] `src/composables/useProfiles.ts` — one-time migration in `loadProfiles()`: for any stored Profile with `maxWidth`/`maxHeight`, rename to `width`/`height` and set `fit: 'contain'`; drop the old keys; persist back. Keep it defensive (partial/garbage entries shouldn't throw). Validate `fit`/`padColor` in `validate()` to mirror the backend.
- [x] `src/components/ProfilesView.vue` — form adds a Fit Mode selector (default Contain) and a Pad Colour input shown only when `fit === 'pad'`. Field labels: "Width"/"Height" (no longer "Max ...").
- [x] `src/components/JobSubmissionView.vue` — the Open Profile form gets the same Fit Mode selector + conditional Pad Colour.
- [x] Update `src/__tests__/useProfiles.spec.ts` / `ProfilesView.spec.ts` for the renamed fields; add a migration test (store a legacy-shape Profile, load, assert `width`/`height`/`fit`).

## API integration tests (`server/src/`, primary seam)

- [x] New `server/src/jobFitModes.test.ts`. Submit real Jobs, unzip, assert on actual output dimensions:
  - **Contain**: landscape source + non-matching box → output ≤ box, source aspect preserved; small source → output stays at original size (no upscale).
  - **Cover**: non-matching-aspect source → output is *exactly* `width`×`height`; small source → upscaled to exactly `width`×`height`.
  - **Pad**: non-matching-aspect source → output exactly `width`×`height`; a corner pixel equals the configured `padColor`; small source → upscaled then padded.
  - **Stretch**: source whose aspect ≠ box → output exactly `width`×`height` and aspect ratio changed vs. source.
  - **Validation**: `fit: 'bogus'` → 4xx; `padColor: 'notacolor'` → 4xx; missing `width` → 4xx; `fit` omitted → treated as `contain`.
- [x] Add fixtures if missing: a source whose aspect ratio differs from the test box; reuse the existing small/undersized source for the upscale assertions.

## Notes

- `padColor: 'transparent'` on a JPEG output Profile: assert it comes out white (sharp flattens alpha to the default flatten background). PNG/WebP/AVIF keep true transparency.
- No change to ZIP folder structure, naming pattern, `_failures.txt`, retention, or partial-failure behaviour.
- Reserved-name list (`custom`/`open`) is still duplicated frontend/backend — don't try to fix that here (see ticket 03 Comments).

## Comments

Implemented. Backend done as a mechanical `maxWidth`/`maxHeight` → `width`/`height`
rename first (suite kept green), then the four Fit Modes added via the API seam
(`server/src/jobFitModes.test.ts`, 12 tests). Fit Mode → sharp options live in a
new `resizeOptions()` in `imageProcessing.ts`; `FitMode`/`FIT_MODES` exported from
there and consumed by `profileValidation.ts`.

- **`transparent` Pad Colour on JPEG** is resolved to `#ffffff` in
  `resolveBackground()` (sharp would otherwise composite alpha against black).
  No global `flatten()` — an earlier draft added one for all JPEG output, which
  changed unrelated transparent-source-PNG→JPEG behaviour; removed as out of
  scope (code-review, scope axis). Only the Pad case is handled, per the ticket.
- **Frontend migration** in `useProfiles.ts#loadProfiles`: parses defensively
  (non-array / bad JSON / non-object entries fall through), renames the keys,
  forces a valid `fit`, and writes the migrated list back to `localStorage` only
  if it actually changed. `padColor` is dropped from non-Pad Profiles on
  create/update (`normalize()`).
- **Duplication** (`isValidPadColor` / hex regex, `FIT_MODES`) is duplicated
  frontend/backend for the same reason as `RESERVED_NAMES` — separate packages,
  no shared module. Cross-referencing comments added.
- `padColor` validation duplicated in `src/types/profile.ts` and
  `server/src/profileValidation.ts`.
- **Test smell (accepted):** `ProfilesView.spec.ts`'s "Pad colour field shows
  only for Pad" drives `vm.form.fit` directly rather than through the PrimeVue
  Select DOM (jsdom makes the Select interaction impractical) — same pragmatic
  choice as existing component tests here.

All green: server 43 + 1 skipped, frontend 10, e2e 2 (chromium). Typecheck +
lint clean. ADR-0007 and the `CONTEXT.md` glossary were written in the prior
grilling session; `docs/` is gitignored so the ADR is local-only (repo choice).
