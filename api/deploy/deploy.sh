#!/usr/bin/env bash
# Upload the backend to the server and restart it (used by GitHub Actions and by hand).
# Uses the local files, so the server needs no GitHub access.
#
#   api/deploy/deploy.sh root@<SERVER_IP>
set -euo pipefail

TARGET="${1:?Usage: deploy.sh root@<SERVER_IP>}"
BACKEND_DIR="$(cd "$(dirname "$0")/.." && pwd)"
APP_DIR=/opt/bkr/backend
ENV_FILE=/etc/bkr/backend.env

echo ">>> Uploading code and graph data"
rsync -az --delete \
  --exclude '.venv/' --exclude 'venv/' --exclude '__pycache__/' --exclude '*.pyc' \
  --exclude '.env' --exclude 'htmlcov/' --exclude '.coverage' --exclude '.pytest_cache/' \
  --exclude 'data/userdata.sqlite3*' --exclude 'data/serpapi_usage.json' --exclude 'tests/' \
  "$BACKEND_DIR/" "$TARGET:$APP_DIR/"

# Copy API keys from the local .env into the server env file (values are never printed).
if [ -f "$BACKEND_DIR/.env" ]; then
  for name in GOOGLE_ROUTES_API_KEY TOMTOM_API_KEY; do
    line=$(grep -E "^$name=" "$BACKEND_DIR/.env" | tail -1 || true)
    [ -n "$line" ] || continue
    printf '%s\n' "$line" | ssh "$TARGET" "sed -i '/^$name=/d' $ENV_FILE && cat >> $ENV_FILE"
    echo "    synced $name"
  done
fi

echo ">>> Installing Python packages and restarting"
ssh "$TARGET" bash -s <<EOF
set -euo pipefail
cd $APP_DIR
[ -d .venv ] || python3 -m venv .venv
.venv/bin/pip install -q --upgrade pip
.venv/bin/pip install -q -r requirements.txt
chown -R bkr:bkr /opt/bkr
systemctl restart bkr-backend
for i in \$(seq 1 60); do
  curl -sf http://127.0.0.1:8000/health >/dev/null && { echo "    backend is up"; exit 0; }
  sleep 2
done
echo "!!! backend did not start. Logs:"
journalctl -u bkr-backend -n 40 --no-pager
exit 1
EOF

echo ">>> Done"
