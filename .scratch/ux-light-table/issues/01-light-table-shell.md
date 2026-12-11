# 01 — Light table shell and thumbnail grid

**What to build:** Replace the single `Panel` form with the light-table layout from `../spec.md`: a slim header (title, "Profiles" button, theme toggle), a thumbnail grid that owns the screen, and a sticky bottom Job bar slot. The current Job controls move into the bar unchanged for now (ticket 02 rebuilds them).

**Blocked by:** None.

**Status:** ready-for-agent

## Acceptance criteria

- [ ] Header with the app title, a "Profiles" button (opens nothing yet or the existing dialog) and the theme toggle, which sits top-right.
- [ ] Empty state: large drop zone ("Drop images or click"); drag & drop works anywhere on the window; clicking opens the file picker.
- [ ] Loaded state: thumbnail grid (~120px cells, object URLs revoked on removal), × on hover to remove, count + total size (human readable, e.g. `38 MB`), "Clear all", and a "+" cell to add more.
- [ ] HEIC (and any type the browser can't preview) shows a card with filename and format tag instead of a broken image.
- [ ] Only one primary button on screen (Process); PrimeVue `FileUpload`'s Pending badges and empty progress line are gone.
- [ ] Mobile: layout works at 390px; Job bar stacks.

## Comments
