# Image Resizer & Compressor

A personal, self-hosted web app for batch resizing, compressing, and converting images server-side, using reusable named Profiles or a one-off configuration entered per run.

## Language

**Profile**:
A saved, named configuration of resize bounds (maxWidth/maxHeight), compression level, and output format, reusable across Jobs.
_Avoid_: Preset, template.

**Open Profile**:
A one-off configuration with the same shape as a Profile, entered at Job submission time. Not saved by default, though it can be saved as a new Profile afterward.
_Avoid_: Custom profile, ad-hoc profile, one-off profile.

**Job**:
A single batch run: a set of uploaded images processed against one or more selected Profiles, optionally combined with the Open Profile, producing one downloadable ZIP.
_Avoid_: Batch, run, task.

**Naming Pattern**:
A required, Job-level template controlling output filenames, containing a `[sequential]` token (e.g. `banner_event_[sequential]`). Not tied to any Profile, and does not reference the original filename.
_Avoid_: Filename template, output pattern.

**Contain**:
The resize behavior applied to every Profile: an image is scaled to fit entirely within its maxWidth/maxHeight box, preserving its aspect ratio exactly, without cropping, padding, or upscaling beyond its original size.
_Avoid_: Fit, scale-to-fit, cover, fill.
