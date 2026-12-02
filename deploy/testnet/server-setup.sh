#!/usr/bin/env bash
set -euo pipefail

# One-time root setup for testnet.validex.space. Run with sudo on the VM:
#   sudo bash /opt/apps/validex-testnet/server-setup.sh
#
# Everything here needs root. It does NOT touch production: it adds one
# directory owner, one systemd unit and one Caddy site block. It is safe to
# run again.

APP_DIR=/opt/apps/validex-testnet
CADDYFILE=/etc/caddy/Caddyfile
UNIT=/etc/systemd/system/validex-testnet.service

# 1. The deploy user (the CI SSH user) owns the app directory, as for the
#    other apps. The key file stays mode 600.
chown -R deploy:deploy "$APP_DIR"
chmod 700 "$APP_DIR/secrets"
chmod 600 "$APP_DIR/.env" "$APP_DIR/secrets/anchor.export"

# 2. The shared Redis password goes into the env file, read from the infra
#    environment file. It is not printed.
if grep -q '^REDIS_URL=redis://:REPLACE_ME@' "$APP_DIR/.env"; then
  infra_env=""
  for candidate in /opt/infra/.env /opt/infra/infra.env; do
    if [ -f "$candidate" ]; then infra_env="$candidate"; break; fi
  done
  if [ -z "$infra_env" ]; then
    echo "!! No /opt/infra/.env found: put REDIS_URL in $APP_DIR/.env by hand" >&2
    exit 1
  fi
  REDIS_PW="$(grep -E '^REDIS_PASSWORD=' "$infra_env" | head -1 | cut -d= -f2-)"
  if [ -z "$REDIS_PW" ]; then echo "!! REDIS_PASSWORD not found in $infra_env" >&2; exit 1; fi
  REDIS_PW="$REDIS_PW" awk '/^REDIS_URL=/ { print "REDIS_URL=redis://:" ENVIRON["REDIS_PW"] "@redis:6379"; next } { print }' \
    "$APP_DIR/.env" > "$APP_DIR/.env.new"
  chown deploy:deploy "$APP_DIR/.env.new"
  chmod 600 "$APP_DIR/.env.new"
  mv -f "$APP_DIR/.env.new" "$APP_DIR/.env"
  echo "==> Redis password written to $APP_DIR/.env"
fi

# 3. systemd unit, modelled on sitelenz-staging.service. Enabled so the app
#    comes back after a reboot, but not started here: it needs image.env,
#    which the first CI deploy writes.
cat > "$UNIT" <<'UNITEOF'
[Unit]
Description=Validex testnet API
After=infra.service
Requires=infra.service

[Service]
Type=oneshot
RemainAfterExit=yes
WorkingDirectory=/opt/apps/validex-testnet
ExecStart=/usr/bin/docker compose --env-file image.env -f compose.yml up -d
ExecStop=/usr/bin/docker compose --env-file image.env -f compose.yml stop
TimeoutStartSec=120

[Install]
WantedBy=multi-user.target
UNITEOF
systemctl daemon-reload
systemctl enable validex-testnet.service

# 4. Caddy: append one site block, validate, and only then reload. A failed
#    validation restores the previous file and reloads nothing.
if grep -q '^testnet\.validex\.space' "$CADDYFILE"; then
  echo "==> Caddy already has testnet.validex.space"
else
  backup="$CADDYFILE.bak.$(date +%Y%m%d%H%M%S)"
  cp -p "$CADDYFILE" "$backup"
  printf '\ntestnet.validex.space {\n    reverse_proxy 127.0.0.1:3008\n}\n' >> "$CADDYFILE"
  if caddy validate --config "$CADDYFILE" --adapter caddyfile; then
    systemctl reload caddy
    echo "==> Caddy reloaded (backup: $backup)"
  else
    cp -p "$backup" "$CADDYFILE"
    echo "!! Caddy config did not validate; restored $backup, nothing reloaded" >&2
    exit 1
  fi
fi

echo "==> Done. Next: push feat/concordium to run the testnet deploy."
