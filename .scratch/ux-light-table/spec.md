# UX redesign: light table + Job bar

Status: ready-for-agent

Source: `/impeccable critique` (21/40, `.impeccable/critique/2026-12-11T18-46-33Z__src-app-vue.md`) → `/impeccable shape`, confirmed by the user on 2026-12-11. Product truth in `PRODUCT.md`.

## Job and audience

The owner, on desktop, repeat use. Typical Job: 10–50 images, 5–10 saved Profiles. Mode: Operate.

## Outcome

Pick images → pick Profiles → type Filename Prefix → get the Job Result with no surprises. The output summary (images × Profiles → files, ZIP or single image) is always visible before submitting.

## Direction

Image thumbnails own the screen. A sticky bottom **Job bar** holds everything about the Job, shows the multiplication, and transforms into progress and then into the result.

```
┌──────────────────────────────────────────────────────────┐
│ Image Resizer                         [Profiles]  [☾]    │
├──────────────────────────────────────────────────────────┤
│  ┌────┐ ┌────┐ ┌────┐ ┌────┐ ┌────┐ ┌────┐ ┌────┐        │
│  │img │ │img │ │img │ │img │ │img │ │img │ │ +  │        │
│  └────┘ └────┘ └────┘ └────┘ └────┘ └────┘ └────┘        │
│  12 images · 38 MB                          Clear all    │
├──────────────────────────────────────────────────────────┤
│ [✓ Web 1920] [✓ Thumb 400] [ Archive ] [+]               │
│ Prefix [event_____]  event_01.jpg …                      │
│ 12 images × 2 Profiles → 24 files · ZIP      [Process]   │
└──────────────────────────────────────────────────────────┘
```

## Scope and boundaries

- Rebuild: `App.vue`, `JobSubmissionView.vue`, `ProfileSelector.vue` (becomes toggle chips), placement of `ProfileForm.vue` (moves into a PrimeVue `Drawer`).
- Untouched: Aura preset and light/dark mode, system font stack, PrimeVue as component source, composables' domain logic, backend.
- Anti-goals: stepper/wizard, marketing hero, Job history.

## States and ranges

- **Empty:** large drop zone ("Drop images or click"); dropping works anywhere on the window.
- **Images loaded:** thumbnail grid (~120px cells, repacks by whole cells), × on hover to remove, count + total size, "Clear all".
- **HEIC (decided):** no browser preview; show a card with the filename and a "HEIC" tag. No backend thumbnail endpoint.
- **Limit:** inline warning past 200 images / 50 MB per image (server limits).
- **No Profiles:** the bar shows "+ Create your first Profile".
- **Processing:** the bar becomes "18 of 24 done" with progress; grid locked.
- **Completed (revised twice on 2026-12-11, after the second and third critiques):** the images stay on the light table, each marked with a check while the Job is unchanged. The Job Result sits in the bar, where the Job was started: "event.zip is ready · 18 files in 3 Profile folders · Available until …" with **Download** as the primary action; Process becomes a secondary "Process again". Once the Job changes, the bar shows the new Job and the last result moves to a quiet "Last Job: event.zip · Download" line above the light table, which is also where it comes back after a reload. Cancel during a Job says "Job cancelled. Nothing was kept."
- **Partial failures:** warning in the bar (`_failures.txt` in the ZIP).
- **Error:** message in the bar, near Process, in plain language.

## Interaction

- Profile chips toggle selection; tooltip shows dimensions, Fit Mode, format, quality (and Pad Colour when Pad).
- Header "Profiles" button opens a right `Drawer`: create, edit, duplicate, delete. Delete leaves the main screen; confirm names the Profile, Delete is the emphasized action.
- Remember Filename Prefix and selected Profiles across visits (localStorage).
- Cmd/Ctrl+Enter submits. One primary button only: Process.
- Filename preview reflects every selected Profile's extension.

## Open risks

- 10+ Profiles crowd the chip row; filter only past the existing threshold.
- Mobile only needs to work: the bar stacks.
