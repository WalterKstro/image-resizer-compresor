# Filename Prefix is mandatory and discards original filenames

Output filenames could have preserved the original basename (with disambiguation on collision) or followed a user-defined convention. We chose the latter: every Job requires a **Filename Prefix** — a literal string (e.g. `banner_event_`) that every output filename starts with. A sequential number is appended automatically (`banner_event_1.jpg`, `banner_event_2.jpg`, …), zero-padded to the batch's digit count and reset per Job. The prefix fully replaces the original filename; there is no `[original]` token and no manifest mapping outputs back to source files. The user wants controlled, predictable output names — e.g. for downstream systems expecting a specific naming convention — over traceability back to source files.

An earlier version of this decision used an explicit `[sequential]` placeholder token inside a free-form "Naming Pattern" (`banner_event_[sequential]`). That was dropped: the token only ever sat at the end in practice, it forced the user to type boilerplate, and validating "does the string contain the token" added a failure mode with no upside. The number is now always appended as a suffix, immediately before the extension.

## Consequences

Once a Job runs, there is no way to recover which output file corresponds to which original upload. This is an accepted, deliberate loss, not an oversight.

The sequential number can only be a trailing suffix — it cannot be placed in the middle of a filename. No real use case needed that.
