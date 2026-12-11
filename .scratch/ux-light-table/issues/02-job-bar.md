# 02 — Job bar: summary, progress and result

**What to build:** The sticky bottom Job bar from `../spec.md`: Profile chips, Filename Prefix with preview, the output summary, Process, and the bar's transformation into progress and result.

**Blocked by:** 01.

**Status:** done

## Acceptance criteria

- [ ] Profile chips toggle selection; tooltip shows dimensions, Fit Mode, format, quality, and Pad Colour when Pad. With no Profiles, the bar shows "+ Create your first Profile".
- [ ] Summary line: `12 images × 2 Profiles → 24 files · ZIP`; one image × one Profile reads `→ 1 file · JPEG` (the image itself, per `CONTEXT.md` Job Result).
- [ ] Filename preview reflects every selected Profile's extension.
- [ ] Process is disabled with the reason visible when there are no images, no selected Profiles, or an invalid prefix.
- [ ] Processing: bar shows `18 of 24 done` with progress; grid and bar inputs locked.
- [ ] Completed: loaded images clear; bar keeps `24 files · ZIP · 12 MB` with **Download again** (`GET /api/jobs/:jobId/download`) and a dismiss action. Partial failures show a warning mentioning `_failures.txt`.
- [ ] Errors show in the bar next to Process, in plain language; stale errors/results clear when inputs change.

## Comments

2026-12-11: done. The result shows file count and kind (`24 files · ZIP`) but
not the size: GET /api/jobs/:id does not report it and the spec keeps the
backend untouched. Editing a Profile is unavailable until ticket 03's drawer.
