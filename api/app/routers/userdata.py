"""
Anonymous per-user storage (no login).

The browser creates a long random key and sends it in the `X-User-Key` header.
Whoever has the key can read and write that user's data, so the key works like
a password and must never be logged or shown to other users.

Data lives in one SQLite file (USERDATA_DB, default api/data/userdata.sqlite3).
"""
import json
import os
import re
import sqlite3
import threading
import time
from pathlib import Path

from fastapi import APIRouter, Header, HTTPException, Request

router = APIRouter()

# Names the frontend may store. Anything else is rejected.
ALLOWED_NAMES = {
    "saved_routes",
    "vrp_fleet",
    "saved_vrp_fleets",
    "saved_vehicle_configs",
}
MAX_ITEM_BYTES = 2 * 1024 * 1024  # 2 MB per item
_KEY_RE = re.compile(r"^[A-Za-z0-9_-]{32,64}$")

_DEFAULT_DB = Path(__file__).resolve().parents[2] / "data" / "userdata.sqlite3"
_lock = threading.Lock()
_initialized = False


def _db_path() -> Path:
    raw = os.environ.get("USERDATA_DB", "").strip()
    return Path(raw) if raw else _DEFAULT_DB


def _connect() -> sqlite3.Connection:
    global _initialized
    path = _db_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(path, timeout=10)
    if not _initialized:
        with _lock:
            conn.execute("PRAGMA journal_mode=WAL")
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS user_data (
                    user_key   TEXT NOT NULL,
                    name       TEXT NOT NULL,
                    value      TEXT NOT NULL,
                    updated_at INTEGER NOT NULL,
                    PRIMARY KEY (user_key, name)
                )
                """
            )
            conn.commit()
            _initialized = True
    return conn


def _check_key(key: str | None) -> str:
    if not key or not _KEY_RE.match(key):
        raise HTTPException(status_code=400, detail="Missing or invalid X-User-Key")
    return key


@router.get("/userdata")
def get_all(x_user_key: str | None = Header(default=None)):
    """Return every stored item for this key: {"items": {name: value}}."""
    key = _check_key(x_user_key)
    conn = _connect()
    try:
        rows = conn.execute(
            "SELECT name, value FROM user_data WHERE user_key = ?", (key,)
        ).fetchall()
    finally:
        conn.close()
    return {"items": {name: json.loads(value) for name, value in rows}}


@router.put("/userdata/{name}")
async def put_item(name: str, request: Request, x_user_key: str | None = Header(default=None)):
    """Replace one item. Body is any JSON value."""
    key = _check_key(x_user_key)
    if name not in ALLOWED_NAMES:
        raise HTTPException(status_code=404, detail="Unknown item")
    body = await request.body()
    if len(body) > MAX_ITEM_BYTES:
        raise HTTPException(status_code=413, detail="Item too large")
    try:
        value = json.loads(body)
    except ValueError:
        raise HTTPException(status_code=400, detail="Body must be JSON")
    conn = _connect()
    try:
        conn.execute(
            """
            INSERT INTO user_data (user_key, name, value, updated_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT (user_key, name)
            DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
            """,
            (key, name, json.dumps(value, separators=(",", ":")), int(time.time())),
        )
        conn.commit()
    finally:
        conn.close()
    return {"ok": True}
