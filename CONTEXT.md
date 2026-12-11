# Image Resizer & Compressor

A personal, self-hosted web app for batch resizing, compressing, and converting images server-side, using reusable named Profiles.

## Language

**Profile**:
A saved, named configuration of target dimensions (width/height), Fit Mode, compression level, and output format, reusable across Jobs.
_Avoid_: Preset, template.

**Job**:
A single batch run: a set of uploaded images processed against one or more selected Profiles, producing one Job Result.
_Avoid_: Batch, run, task.

**Job Result**:
The one file the user downloads when a Job finishes. When the Job is exactly one image against exactly one Profile, it is that output image itself; in every other case it is a ZIP holding all outputs in per-Profile folders. A one-image, one-Profile Job whose image fails has no Job Result.
_Avoid_: Download, output, archive.

**Filename Prefix**:
A required, Job-level literal string that every output filename starts with; a sequential number is then appended automatically. Not tied to any Profile, and does not reference the original filename.
_Avoid_: Naming Pattern, filename template, output pattern, `[sequential]` token.

**Fit Mode**:
A per-Profile choice of how an image is fitted to the Profile's width/height: one of Contain, Cover, Pad, or Stretch. Defaults to Contain.
_Avoid_: Resize mode, fit strategy, scaling mode.

**Contain**:
The default Fit Mode: the image is scaled to fit entirely within the width/height box, preserving its aspect ratio exactly, without cropping, padding, or upscaling beyond its original size. Output dimensions are usually smaller than the box and vary with the source's aspect ratio.
_Avoid_: Fit, scale-to-fit, inside.

**Cover**:
A Fit Mode that produces output exactly matching the Profile's width/height: the image is scaled to fill the box, preserving aspect ratio, and the overflow is center-cropped. Upscaled if the source is smaller than the box.
_Avoid_: Crop, fill, center-crop.

**Pad**:
A Fit Mode that produces output exactly matching the Profile's width/height: the image is scaled to fit within the box, preserving aspect ratio, then the remaining space is filled with a background colour (the Profile's Pad Colour). Upscaled if the source is smaller than the box.
_Avoid_: Letterbox, pillarbox, frame, canvas.

**Stretch**:
A Fit Mode that produces output exactly matching the Profile's width/height by scaling each axis independently, ignoring the source aspect ratio. The image is distorted. Upscaled if the source is smaller than the box.
_Avoid_: Fill, distort, exact.

**Pad Colour**:
The background colour applied by the Pad Fit Mode: a hex colour or `transparent`, defaulting to `#ffffff`. On output formats without an alpha channel (e.g. JPEG), `transparent` renders as white.
_Avoid_: Background, fill colour, matte.
