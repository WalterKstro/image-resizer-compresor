# Image Resizer & Compressor

A personal, self-hosted web app for batch resizing, compressing and converting images server-side, with or without saved Profiles. See `CONTEXT.md` for the domain language and `docs/adr/` for the decisions behind it.

Choose **Convert & compress** to keep each image’s original dimensions. Select JPEG, WebP, AVIF or PNG. Leave the adjustment unchecked to use the encoder defaults, or enable it to set quality (lossless compression effort for PNG). Lossy formats may change image quality even at default settings. Choose **Use profiles** for resizing or multiple outputs per image.

## Architecture

| Service | What it is | Development | Production |
|---|---|---|---|
| **web** | Vue 3 SPA (Vite). In production, Caddy serves the built `dist/` and proxies `/api/*` to the API (`Caddyfile`) | Vite dev server on `:5173`, proxies `/api/*` to the API | Caddy on `:8080` |
| **api** | Express API in `server/`. Processes images with sharp/libvips | `tsx watch` on `:3000` | Node on `:3000`, internal only |

There is no database. Profiles live in the browser's `localStorage`, and Jobs and their ZIPs live in API memory for one hour (ADR-0002, ADR-0009). That's why the API gets a memory cap.

Image build files:

- `Dockerfile` (repo root): **web** image. Stages: `deps` → `dev` · `build` → `runtime` (Caddy).
- `server/Dockerfile`: **api** image. Stages: `builder` → `dev` · `runtime`.
- `docker-compose.yml`: one file with two profiles, **`dev`** and **`prod`**.

`runtime` is always the last stage in both Dockerfiles. A build that doesn't pick a target (Railway) produces the production image.

## Prerequisites

| For | You need |
|---|---|
| Docker (recommended) | Docker with **Compose v2.24+**. Use the `docker compose` plugin, not the legacy `docker-compose` binary |
| Running without Docker | [Bun](https://bun.sh) 1.x and Node `^22.18.0` or `>=24.12.0` |

## Configuration

Create your `.env` from the template. It is gitignored:

```sh
cp .env.example .env
```

| Variable | Default | Used by | Purpose |
|---|---|---|---|
| `COMPOSE_PROFILES` | `dev` | docker compose | Which profile `docker compose up` starts: `dev` or `prod` |
| `API_MEM_LIMIT` | `2g` | docker compose | Memory cap for the API container |
| `MAX_FILE_COUNT` | `200` | api | Max images per Job |
| `MAX_FILE_SIZE_BYTES` | `52428800` (50 MB) | api | Max size per image |
| `JOB_RETENTION_MS` | `3600000` (1 h) | api | How long a finished Job's ZIP stays downloadable |

The API reads `MAX_*` and `JOB_RETENTION_MS` from `.env`. Leave them commented out to use the defaults in `server/src/config.ts`. Compose sets these automatically, so don't put them in `.env`:

- `API_PROXY_TARGET`: where Vite proxies `/api`. Default `http://localhost:3000`.
- `API_UPSTREAM`: where Caddy proxies `/api`.
- `PORT`: listen port for each service.

## Development

### Option A: Docker (recommended)

Docker gives you the same Linux image (libvips and system libraries) as production, plus hot reload.

**1. Configure**

```sh
cp .env.example .env    # COMPOSE_PROFILES=dev
```

**2. Build and start**

```sh
docker compose up --build
```

> **The first build takes several minutes** because it compiles libvips from source. Nothing listens on `:5173` until it finishes. `web-dev` also waits until the API passes its healthcheck. The app is ready when the logs show `image-resizer server listening on port 3000` and `VITE vX.Y.Z ready`. Later builds use the cache.

**3. Open the app**

- App: http://localhost:5173
- API directly: http://localhost:3000/api/health

Check the whole chain (browser → Vite → API):

```sh
curl http://localhost:5173/api/health    # {"status":"ok"}
```

**Daily commands**

```sh
docker compose up -d                     # start in the background (no rebuild)
docker compose ps                        # status and health of each container
docker compose logs -f                   # follow logs (add api-dev or web-dev for one service)
docker compose restart api-dev           # restart one service
docker compose down                      # stop and remove the containers
```

**What reloads by itself and what needs a rebuild**

| You changed… | What to do |
|---|---|
| Frontend code (`src/`, `index.html`, `vite.config.ts`) | Nothing. Vite hot-reloads (the whole repo is mounted) |
| API code (`server/src/`) | Nothing. `tsx watch` restarts the API |
| `package.json` / `bun.lock` (root or `server/`) | `docker compose up --build --renew-anon-volumes` |
| A `Dockerfile` | `docker compose up --build` |
| `.env` | `docker compose up -d` (recreates the containers that use it) |

`--renew-anon-volumes` is needed after dependency changes because `node_modules` live in anonymous volumes. They keep the container's Linux binaries from being replaced by your machine's, and they aren't refreshed automatically.

### Option B: Without Docker

```sh
bun install    # also installs server/ dependencies (postinstall hook)
bun dev        # starts web (:5173) and api (:3000) together
```

To run just one:

```sh
bun run dev:web       # frontend only
bun run dev:server    # backend only
```

Both must be running. If the API is down, `/api` calls fail with a `502` proxy error (`ECONNREFUSED`). This mode uses the sharp binary for your OS, not the production Linux image.

## Production

### Production build locally (`prod` profile)

This mirrors how Railway runs the app. Caddy serves the built SPA and proxies `/api/*` to the API. The API is on an internal network only, with no host port and no internet access (ADR-0011).

**1. Stop the dev profile if it is running.** The two profiles share the `api` hostname:

```sh
docker compose down
```

**2. Build and start in the background**

```sh
COMPOSE_PROFILES=prod docker compose up --build -d
```

(Or set `COMPOSE_PROFILES=prod` in `.env` and run `docker compose up --build -d`.)

**3. Check**

```sh
COMPOSE_PROFILES=prod docker compose ps    # api and web should be "healthy"
curl http://localhost:8080/health          # Caddy
curl http://localhost:8080/api/health      # Caddy → API: {"status":"ok"}
```

Open http://localhost:8080.

**4. Operate**

```sh
COMPOSE_PROFILES=prod docker compose logs -f
COMPOSE_PROFILES=prod docker compose down
```

The containers restart automatically (`restart: unless-stopped`). The API only accepts traffic through Caddy. `localhost:3000` is **not** reachable in this profile.

### Deploying to Railway

The app runs as **two Railway services** from this repository, linked by Railway private networking.

**web service**

| Setting | Value |
|---|---|
| Root directory | repo root (uses `/Dockerfile`, which builds the `runtime` stage) |
| Healthcheck path | `/health` |
| Networking | Generate a public domain |
| Variables | Usually none. Railway sets `PORT` and Caddy listens on it. Set `API_UPSTREAM` only if the API service isn't named `image-resizer-api` (default upstream: `image-resizer-api.railway.internal:3000`) |

**api service**

| Setting | Value |
|---|---|
| Service name | `image-resizer-api` (or set `API_UPSTREAM` on web to match) |
| Root directory | `server` (uses `server/Dockerfile`, which builds the `runtime` stage) |
| Healthcheck path | `/api/health` |
| Networking | **No** public domain. Only web talks to it |
| Variables | `PORT=3000` (must match the port in web's upstream). Optional: `MAX_FILE_COUNT`, `MAX_FILE_SIZE_BYTES`, `JOB_RETENTION_MS` |

The root directory must be `server`, not the repo root with a custom Dockerfile path. `server/Dockerfile` copies `package.json`, `src/` and so on relative to `server/`. Railway doesn't read `.env`, so set variables in each service's settings.

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `localhost:5173` (or `:8080`) doesn't load right after `up --build` | The first build is still running (it compiles libvips). Watch the terminal or run `docker compose ps`. The app is ready once `VITE … ready` shows |
| `docker-compose: command not found` | Use `docker compose` (with a space) |
| `no service selected` | No profile is active. Create `.env` from `.env.example` or prefix `COMPOSE_PROFILES=dev` |
| `port is already allocated` | Something else uses `5173`, `3000` or `8080`: `bun dev` running outside Docker, or the other profile. Stop it or run `docker compose down` |
| `Cannot find module …` or sharp errors after changing dependencies | Stale `node_modules` volumes: `docker compose up --build --renew-anon-volumes` |
| `/api/...` returns `502` | The API is down or still starting: `docker compose logs api-dev` (or `api` in prod) |

**Known limitation:** inside the image, sharp currently loads its bundled libvips (8.17.x) instead of the libvips compiled in `server/Dockerfile`. HEIC files encoded with HEVC (iPhone photos) are not yet confirmed to work. Tracked in tickets 01/04 under `.scratch/batch-image-processing/`.

## Testing and linting

```sh
bun test:unit                 # frontend unit tests (Vitest)
(cd server && bun run test)   # API tests (Vitest)
bun run build                 # type-check + production build of the SPA
bun lint                      # oxlint + ESLint
./scripts/docker-smoke-test.sh  # builds the API image and runs sharp inside it
```

End-to-end tests ([Playwright](https://playwright.dev)):

```sh
npx playwright install        # first run only: installs browsers
bun test:e2e                  # all e2e tests
bun test:e2e --project=chromium
bun test:e2e --debug
```

## Editor setup

- [VS Code](https://code.visualstudio.com/) + [Vue (Official)](https://marketplace.visualstudio.com/items?itemName=Vue.volar) (disable Vetur). Type-checking of `.vue` files uses `vue-tsc` instead of `tsc`.
- Browser: [Vue.js devtools](https://chromewebstore.google.com/detail/vuejs-devtools/nhdogjmejiglipccpnnnanhbledajbpd) for Chromium or [Firefox](https://addons.mozilla.org/en-US/firefox/addon/vue-js-devtools/). In dev, the devtools are also at http://localhost:5173/__devtools__/.
