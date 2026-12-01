#!/usr/bin/env bash
# One-time setup of a fresh Ubuntu 24.04 server (Azure, Hetzner or any VPS) for the BKR backend.
#
# Run from your Mac:
#   ssh root@<SERVER_IP> 'bash -s' < api/deploy/server-setup.sh
# Optional: your own domain instead of <ip>.sslip.io
#   ssh root@<SERVER_IP> 'DOMAIN=api.example.com bash -s' < api/deploy/server-setup.sh
#
# Safe to run again: every step checks what already exists.
set -euo pipefail

FRONTEND_ORIGIN="${FRONTEND_ORIGIN:-https://constrained-humanitarian-logistics.vercel.app}"
APP_DIR=/opt/bkr/backend
DATA_DIR=/var/lib/bkr
ENV_FILE=/etc/bkr/backend.env
# 1 worker fits a 1 GB server (about 330 MB with the graph loaded). Use WORKERS=2 on 4 GB.
WORKERS="${WORKERS:-1}"


if [ -z "${DOMAIN:-}" ]; then
  IP=$(curl -4 -s https://ifconfig.me)
  DOMAIN="$(echo "$IP" | tr . -).sslip.io"
fi
echo ">>> Domain: $DOMAIN"

echo ">>> Packages"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -y -q python3 python3-venv python3-dev build-essential sqlite3 caddy ufw rsync

echo ">>> Firewall (ssh, http, https)"
ufw allow OpenSSH >/dev/null
ufw allow 80/tcp >/dev/null
ufw allow 443/tcp >/dev/null
ufw --force enable >/dev/null

echo ">>> 2 GB swap (safety net for big VRP runs)"
if ! swapon --show | grep -q /swapfile; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile >/dev/null
  swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo ">>> App user and folders"
id bkr >/dev/null 2>&1 || useradd --system --home /opt/bkr --shell /usr/sbin/nologin bkr
mkdir -p "$APP_DIR" "$DATA_DIR" /etc/bkr /var/backups/bkr
chown -R bkr:bkr /opt/bkr "$DATA_DIR"

if [ ! -f "$ENV_FILE" ]; then
  cat > "$ENV_FILE" <<EOF
CORS_ORIGINS=$FRONTEND_ORIGIN
USERDATA_DB=$DATA_DIR/userdata.sqlite3
GRAPH_WARMUP=1
EOF
fi
chmod 600 "$ENV_FILE"
chown root:root "$ENV_FILE"

echo ">>> systemd service"
cat > /etc/systemd/system/bkr-backend.service <<EOF
[Unit]
Description=BKR backend (FastAPI)
After=network.target

[Service]
User=bkr
Group=bkr
WorkingDirectory=$APP_DIR
EnvironmentFile=$ENV_FILE
ExecStart=$APP_DIR/.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000 --workers $WORKERS --proxy-headers
Restart=always
RestartSec=3
MemoryMax=90%

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable bkr-backend >/dev/null

echo ">>> Caddy (HTTPS reverse proxy, free Let's Encrypt certificate)"
cat > /etc/caddy/Caddyfile <<EOF
$DOMAIN {
    encode gzip
    reverse_proxy 127.0.0.1:8000 {
        flush_interval -1
    }
}
EOF
systemctl enable caddy >/dev/null
systemctl reload caddy || systemctl restart caddy

echo ">>> Daily backup of user data (keeps 14 days)"
cat > /etc/cron.daily/bkr-backup <<EOF
#!/bin/sh
[ -f $DATA_DIR/userdata.sqlite3 ] || exit 0
sqlite3 $DATA_DIR/userdata.sqlite3 ".backup /var/backups/bkr/userdata-\$(date +%F).sqlite3"
find /var/backups/bkr -name 'userdata-*.sqlite3' -mtime +14 -delete
EOF
chmod +x /etc/cron.daily/bkr-backup

echo
echo "Done. Server is ready."
echo "Next, on your Mac:  api/deploy/deploy.sh root@$(curl -4 -s https://ifconfig.me)"
echo "API URL for Vercel: https://$DOMAIN"
