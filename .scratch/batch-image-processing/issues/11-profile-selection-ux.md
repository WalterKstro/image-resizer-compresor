# 11 — Profile selection UX/UI redesign

**What to build:** Replace the plain PrimeVue `Listbox` in `JobSubmissionView.vue`
with a richer Profile selector so the user can see *what each Profile does* while
choosing, integrate the Open Profile into the same list, and create/edit Profiles
without leaving the Job flow. From a grilling session (2026-09-02).

**Blocked by:** None (07 and 10 are done — this modifies the frontend only).

**Status:** done

## Pain points addressed

- (a) Can't tell what a Profile does from the `Listbox` — only the name shows.
- (b) The multi-select mechanic of `Listbox` is unclear.
- (c) The Open Profile feels disconnected — a separate checkbox + inline form.

Not in scope: combined-output feedback (N images × M profiles), server-side
Profiles, changes to the domain model. ADR-0003 (a Job may combine multiple
Profiles) stays valid.

## Design

- **Selector**: vertical list of compact **selectable cards** (~48px). Each card:
  visible `Checkbox` + Profile name + spec badges
  `1920×1080 · JPEG · q80` + a Fit Mode badge. Contain shows `≤1920×1080`
  (Contain has no exact output size — see `CONTEXT.md`). Whole card toggles
  selection. No Pad Colour badge.
- **Selection**: single is the common case, multi still allowed (checkboxes).
  No "clear selection" control — the user unchecks.
- **Open Profile**: the last card in the same list ("One-off configuration").
  Selecting it reveals its config form inline below. `v-model` for the config.
- **Filter**: a name filter `InputText` appears only when there are > 8 Profiles.
  List gets `max-height` + internal scroll.
- **Create / edit inline**: a "+ New Profile" button + a pencil icon per card
  open a PrimeVue `Dialog` hosting a shared `ProfileForm.vue`. Editing preserves
  the Profile `id` and its selection state. No delete from here (stays in
  `ProfilesView`).
- **Empty state** (0 Profiles): message + a prominent "+ Create your first
  Profile" button. The One-off card stays available.
- **Styling**: PrimeVue (`Checkbox`, `Dialog`, `Button`, `Message`) + existing
  `--p-*` tokens. Card is a plain container with token `border`/`background`.
  No thumbnails, animations, or new libraries.
- **Field order in New Job** unchanged: Images → Profile selector → Naming
  pattern → Submit. No default pre-selection.

## Work

- [x] New `src/components/ProfileFields.vue` — the shared config field set
      (width, height, fit, conditional pad colour, format, compression), `v-model`
      of a `ProfileConfig`. Per-field computed proxies so writes go through one
      `update:modelValue` (no prop mutation).
- [x] New `src/components/ProfileForm.vue` — name + `ProfileFields` + error +
      actions. Emits `submit(ProfileInput)` / `cancel`. Validation stays in
      `useProfiles`.
- [x] Refactor `src/components/ProfilesView.vue` to consume `ProfileForm` via a
      keyed instance (remount-clean on create / edit); keeps its own list +
      Edit/Delete.
- [x] New `src/components/ProfileSelector.vue` — card list + filter (>8) + One-off
      card + inline fields + New/Edit `Dialog`. `v-model:selectedProfileIds` and
      `v-model:openProfile`. `data-testid="profile-select"` on the root.
- [x] `src/components/JobSubmissionView.vue` — swapped `Listbox` + Open Profile
      checkbox/form for `<ProfileSelector>`. `onSubmit` wiring and post-Job
      "Save this Open Profile as" block kept (now gated on `submittedOpenProfile`).
- [x] `src/utils/profileBadges.ts` — spec-summary helper, shared with
      `ProfilesView`'s list rows.
- [x] Tests: rewrote `ProfilesView.spec.ts`; added `ProfileForm.spec.ts`,
      `ProfileFields.spec.ts`, `ProfileSelector.spec.ts`, `profileBadges.spec.ts`;
      rewrote E2E `job-submission.spec.ts` (creates the Profile through the new
      inline dialog). Stable `data-testid`s: `profile-select`, `job-file-input`,
      new `profile-option` / `open-profile-option` / `open-profile-fields` /
      `profile-filter`.

## Comments

Implemented after the grilling session. Decomposition: `ProfileFields`
(config-only, reused by the dialog form and the inline One-off form) →
`ProfileForm` (name + fields + actions) → `ProfileSelector` (the whole
selection surface). `useProfiles.createProfile` now returns the created
`Profile` so the selector auto-selects it without a name lookup.

Two-axis code review (`main`...HEAD). Fixes applied:
- `profileBadges` takes `ProfileConfig` (was a hand-rolled twin type).
- `profileConfigFrom()` in `types/profile.ts` removes a third field-by-field
  copy of the `ProfileConfig` shape.
- `createProfile` widened to `{ ok: true; profile }`; auto-select uses that
  instead of `profiles.find(p => p.name === input.name)` (names aren't
  unique-validated).
- Whole card toggles selection (`@click` on `.profile-card`, `@click.stop`
  on the checkbox and pencil); card body is a fixed 2-line column (was
  `flex-wrap` → unbounded height).
- `v-model:openProfile` is now two-way — a watcher syncs the card state when
  the parent drives the model.
- `CONTEXT.md` Open Profile entry notes the **One-off configuration** UI label.

**Scope note (needs sign-off):** a Profile created through the selector's
dialog is auto-selected for the current Job. Not in the agreed design
("no default pre-selection"); kept because it matches the "single is the
common case" framing. Easy to drop if unwanted.

Not done (out of scope, per grilling): combined-output feedback, server-side
Profiles, Fit Mode diagrams, delete-from-selector.

All green: unit 30, e2e 6 (chromium/firefox/webkit), typecheck + lint clean.
