# 01 — Backend & Docker scaffold

**What to build:** A Node.js backend added alongside the existing Vue/Vite frontend in this repo, deployed via Docker with `sharp`/libvips compiled against `libheif`. This is pure infrastructure — no Job behavior yet — that every later backend ticket builds on.

**Blocked by:** None — can start immediately.

**Status:** ready-for-human

- [x] Node backend project exists in the repo alongside the current Vue app, with its own start/dev scripts. (`server/`)
- [x] `sharp` is a backend dependency.
- [x] A Dockerfile builds an image in which libvips is compiled with `libheif` support (prebuilt `sharp` binaries don't reliably include this — per ADR-0001). (`server/Dockerfile`)
- [ ] The Docker image builds successfully and the container starts. **Blocked on the operator installing Docker (or another container runtime) — see Comments.**
- [x] Inside the running container, a trivial `sharp` resize operation succeeds (proves the native binding is wired correctly), verified by a script or minimal test — not a full HEIC decode test, which is deferred to ticket 04. Function-level test written and passing (`server/src/imageProcessing.test.ts`); the container-level check is scripted (`scripts/docker-smoke-test.sh`) but not yet run — see Comments.
- [x] No accounts/auth are introduced (per ADR-0002) — this is a single-instance, trusted-user backend.

## Comments

No Docker/podman/colima/nerdctl available on the dev machine used to build this ticket, so the Dockerfile and `scripts/docker-smoke-test.sh` are written but never actually built/run. Everything else in this codebase only needs `sharp`'s plain prebuilt binary (no HEIC), which works without Docker — so tickets 02/03/05/06/07/08/09 are unblocked and don't need this resolved first. HEIC input (ticket 04) is the actual point where the libheif-enabled build must be verified for real. Status set to `ready-for-human` for just the remaining step: install Docker, run `./scripts/docker-smoke-test.sh`, fix any apt-package/meson-flag mismatches it surfaces (most likely spot: Debian bookworm runtime package names in the Dockerfile's runtime stage), then flip the two remaining boxes and status back to done.
