# Backend deploy

The API runs on one small Linux VM (Azure, Ubuntu 24.04 ARM, 1 GB RAM + 2 GB swap).
The frontend (`web/`) runs on Vercel.

```
browser ──► Vercel (web/)
   │
   └──► https://<ip>.sslip.io ──► Caddy (HTTPS) ──► uvicorn :8000 (FastAPI, api/)
```

## Auto-deploy

| Part | Trigger | How |
|---|---|---|
| `api/` | push to `main` that changes `api/**` | GitHub Actions [`deploy-backend.yml`](../../.github/workflows/deploy-backend.yml) → `deploy.sh` over SSH → `/health` check |
| `web/` | push to `main` | Vercel Git integration (root directory `web`) |

The workflow needs three repository secrets:

| Secret | Value |
|---|---|
| `DEPLOY_SSH_KEY` | private part of a deploy-only SSH key (its public part is in `/root/.ssh/authorized_keys` on the VM) |
| `DEPLOY_HOST` | server IP |
| `DEPLOY_KNOWN_HOSTS` | output of `ssh-keyscan -t ed25519 <ip>` |

You can also run it by hand: **Actions → Deploy backend → Run workflow**.

## First setup of a new server (once)

```bash
ssh root@<SERVER_IP> 'bash -s' < api/deploy/server-setup.sh
api/deploy/deploy.sh root@<SERVER_IP>
```

`server-setup.sh` installs Python, Caddy (free Let's Encrypt HTTPS), ufw, 2 GB swap,
the `bkr-backend` systemd service and a daily backup of user data.
`cloud-init.yaml` lets the scripts log in as root with the VM's SSH key.

Server env file: `/etc/bkr/backend.env` (`CORS_ORIGINS`, `USERDATA_DB`, `GRAPH_WARMUP`,
`TOMTOM_API_KEY`, `GOOGLE_ROUTES_API_KEY`). Keys live only there, never in git.

## Useful commands

| What | Command |
|---|---|
| Logs | `ssh root@<ip> journalctl -u bkr-backend -f` |
| Restart | `ssh root@<ip> systemctl restart bkr-backend` |
| Health | `curl https://<ip>.sslip.io/health` |

## Notes

- 1 uvicorn worker uses about 330 MB with the Lviv graph loaded. Use `WORKERS=2` only with 4 GB RAM.
- User data (`/api/userdata`, anonymous key in the `X-User-Key` header) is one SQLite file in
  `/var/lib/bkr/`. Deploys never touch it.
