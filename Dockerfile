# Web service image: the Vue/Vite SPA, served by Caddy (see Caddyfile).
# The API has its own image (server/Dockerfile).
#
# Build context is the repo root, not just the frontend: the SPA imports the
# Profile schema from server/src through the @shared alias (vite.config.ts),
# and the root postinstall hook installs server/ dependencies.
#
# Keep `runtime` as the LAST stage: builders that don't pick a target
# (Railway) build the final stage.

FROM node:22-bookworm-slim AS deps
RUN npm install -g bun
WORKDIR /app
COPY package.json bun.lock ./
COPY server/package.json server/bun.lock ./server/
RUN bun install --frozen-lockfile

# Dev target (docker compose `dev` profile): Vite dev server with HMR. The repo
# is bind-mounted by compose; node_modules stay the image's (Linux) ones.
FROM deps AS dev
ENV NODE_ENV=development
EXPOSE 5173
CMD ["bun", "run", "dev:web"]

# Type-checking is a CI concern, not a packaging one: only `vite build` here.
FROM deps AS build
COPY . .
RUN bun run build-only

FROM caddy:2.10-alpine AS runtime
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /app/dist
EXPOSE 8080
