# 04 — Full format & EXIF pipeline

**What to build:** Extend the per-pair processing step to handle the full input/output format matrix, orientation correction, metadata stripping, and a single compression-level control that maps sensibly across formats — so the resizer works on real-world photos regardless of source device or target format.

**Blocked by:** 02 — Core Job API: single image, single Profile, happy path

**Status:** done (HEIC input unverified — see Comments)

- [x] Accepts JPEG, PNG, WebP, GIF, and HEIC as input formats (HEIC decode requires the libheif-enabled `sharp` build from ticket 01). Code path is generic (sharp auto-detects input format); HEIC specifically is `it.skipIf`'d locally — see Comments.
- [x] Supports JPEG, PNG, WebP, and AVIF as Profile output formats (HEIC is input-only, per ADR-0004).
- [x] A single `compressionLevel` value per Profile maps to quality for JPEG/WebP/AVIF and to compression effort for PNG — the user never chooses between "quality" and "effort" concepts directly.
- [x] Images are auto-rotated upright based on embedded EXIF orientation before resizing.
- [x] Orientation and other embedded metadata are stripped from output images (sharp's default when `.withMetadata()` is never called).
- [x] An animated GIF or animated WebP input is processed and output as a single static image using the first frame only (per ADR-0004) — this is verified behavior, not an accidental bug.
- [x] Vitest integration tests using fixtures for each input format (JPEG/PNG/WebP/GIF/HEIC), one image with a non-default EXIF orientation tag, and one animated GIF — asserting on actual output dimensions/format/orientation, not internal calls.

## Comments

**HEIC input is unverified in this environment.** This machine's prebuilt `sharp` has no `libheif` — `sharp.format.heif.input.fileSuffix` is `['.avif']` only, no `.heic` — so there's no way to produce or decode a real `.heic` fixture here (confirmed via a quick runtime check, not assumed). The HEIC test in `jobFormats.test.ts` is `it.skipIf`'d on that same capability check, with a comment pointing back to ticket 01. It will run for real once the Docker image from ticket 01 is built — no code change needed, just remove the local capability gap. Everything else (JPEG/PNG/WebP/GIF input, PNG/WebP/AVIF output, EXIF auto-rotate, animated GIF flattening) is verified with real fixtures generated via sharp.

Also note: sharp reports true AVIF files as `metadata().format === 'heif'` with `compression: 'av1'`, not `format: 'avif'` — verified by checking the actual file magic bytes (`ftypavif`). This is just how sharp's metadata reporting names the umbrella container; the AVIF output itself is a real, correct AVIF file.

Implementation change is all in `processImageForProfile` (`server/src/imageProcessing.ts`): added `.autoOrient()` before resize, and branched PNG's `compressionLevel` (0–100 → 0–9 zlib effort) vs. `quality` pass-through for JPEG/WebP/AVIF. Tests in `server/src/jobFormats.test.ts`.
