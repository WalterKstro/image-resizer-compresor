#!/bin/sh
# Starts Caddy, asking for a password (HTTP basic auth) when APP_PASSWORD is
# set. Caddy only accepts a hash, so it is generated here on every start: the
# password itself is all anyone has to configure.
set -eu

auth_file=/config/auth.caddy
rm -f "$auth_file"

if [ -n "${APP_PASSWORD:-}" ]; then
  hash=$(caddy hash-password --plaintext "$APP_PASSWORD")
  # /health stays open: container and platform health checks send no password.
  cat > "$auth_file" <<AUTH
@private not path /health
basic_auth @private {
	"${APP_USER:-admin}" $hash
}
AUTH
else
  echo "WARNING: APP_PASSWORD is not set. Anyone who can reach this app can use it." >&2
fi

# Caddy only needs the hash.
unset APP_PASSWORD
exec caddy run --config /etc/caddy/Caddyfile --adapter caddyfile
