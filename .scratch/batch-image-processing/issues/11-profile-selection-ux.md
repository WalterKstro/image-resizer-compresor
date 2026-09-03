# 11 — Profile selection UX/UI redesign

**What to build:** Replace the plain PrimeVue `Listbox` in `JobSubmissionView.vue`
with a richer Profile selector so the user can see *what each Profile does* while
choosing, integrate the Open Profile into the same list, and create/edit Profiles
without leaving the Job flow. From a grilling session (2026-09-02).

**Blocked by:** None (07 and 10 are done — this modifies the frontend only).

**Status:** in-progress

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

- [ ] New `src/components/ProfileForm.vue` — the Profile field set (name, width,
      height, fit, conditional pad colour, format, compression). `v-model` or
      props for initial values; emits `submit(ProfileInput)` and `cancel`.
      Validation stays in `useProfiles`.
- [ ] Refactor `src/components/ProfilesView.vue` to consume `ProfileForm`
      (keeps its own list + Edit/Delete).
- [ ] New `src/components/ProfileSelector.vue` — the card list + filter + One-off
      card + New/Edit `Dialog`. `v-model:selectedProfileIds` and
      `v-model:openProfile` (config or null). `data-testid="profile-select"` on
      the root.
- [ ] `src/components/JobSubmissionView.vue` — swap `Listbox` + Open Profile
      checkbox/form for `<ProfileSelector>`. Keep `onSubmit` wiring and the
      post-Job "Save this Open Profile as" block.
- [ ] Tests: update `ProfilesView.spec.ts`; add `ProfileForm.spec.ts` and
      `ProfileSelector.spec.ts`; update the E2E `job-submission.spec.ts` for the
      new DOM (keep stable `data-testid`s where possible).

## Comments
