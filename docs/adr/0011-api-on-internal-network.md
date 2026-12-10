# The API runs on an internal-only Docker network

In `docker-compose.yml` the API sits only on the `backend` network, which is `internal: true`. That gives it no published host port and no outbound internet access. Only the web container (Caddy) joins both `backend` and the public-facing `edge` network, so every request to the API goes through Caddy's `/api/*` proxy. This matches how Railway runs the app: the API is reachable only over private networking. We did this because the API never calls anything external: it processes uploaded images locally with sharp. A single shared network would have worked too, but it would leave a memory-hungry, unauthenticated service (ADR-0002) reachable directly and able to make outbound calls it never needs.

## Consequences

- If the API ever needs an outbound call (a webhook, object storage, a remote font), it must also join `edge` (or another non-internal network). Otherwise the call fails with a network error, not a clear config error.
- The `dev` profile breaks the rule on purpose: an internal network can't publish ports, so `api-dev` also joins `edge` to expose `:3000` for debugging.
