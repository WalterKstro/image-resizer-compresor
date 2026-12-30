# Web service image: the Vue/Vite SPA, served by Caddy (see Caddyfile).
# The API has its own image (server/Dockerfile).
#
# Build context is the repo root, not just the frontend: the SPA imports the
# Profile schema from server/src through the @shared alias (vite.config.ts),
# and the root postinstall hook installs server/ dependencies.
#
# Keep `runtime` as the LAST stage: builders that don't pick a target
# (Railway) build the final stage.

FROM oven/bun:1.4.2 AS deps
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
# Run Caddy unprivileged. It listens on 8080, so the binary's
# cap_net_bind_service file capability is dropped: on platforms that remove
# that capability from containers, exec would otherwise fail with EPERM.
RUN apk add --no-cache --virtual .setcap libcap-setcap \
  && setcap -r /usr/bin/caddy \
  && apk del .setcap \
  && addgroup -S caddy && adduser -S -G caddy -H -s /sbin/nologin caddy \
  && chown -R caddy:caddy /data /config
COPY Caddyfile /etc/caddy/Caddyfile
COPY docker/web-start.sh /usr/local/bin/web-start.sh
COPY --from=build /app/dist /app/dist
USER caddy
EXPOSE 8080
CMD ["sh", "/usr/local/bin/web-start.sh"]
