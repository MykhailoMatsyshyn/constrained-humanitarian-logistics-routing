"""Tests for anonymous per-user storage (/api/userdata)."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.routers import userdata

KEY_A = "a" * 43
KEY_B = "b" * 43


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("USERDATA_DB", str(tmp_path / "test.sqlite3"))
    monkeypatch.setattr(userdata, "_initialized", False)
    return TestClient(app)


def test_empty_user_has_no_items(client):
    r = client.get("/api/userdata", headers={"X-User-Key": KEY_A})
    assert r.status_code == 200
    assert r.json() == {"items": {}}


def test_put_then_get_and_overwrite(client):
    h = {"X-User-Key": KEY_A}
    assert client.put("/api/userdata/saved_routes", json=[{"id": 1}], headers=h).status_code == 200
    assert client.put("/api/userdata/saved_routes", json=[{"id": 2}], headers=h).status_code == 200
    assert client.get("/api/userdata", headers=h).json() == {"items": {"saved_routes": [{"id": 2}]}}


def test_users_do_not_see_each_other(client):
    client.put("/api/userdata/vrp_fleet", json=["x"], headers={"X-User-Key": KEY_A})
    r = client.get("/api/userdata", headers={"X-User-Key": KEY_B})
    assert r.json() == {"items": {}}


@pytest.mark.parametrize("key", [None, "short", "bad key with spaces" * 3])
def test_invalid_key_rejected(client, key):
    headers = {"X-User-Key": key} if key else {}
    assert client.get("/api/userdata", headers=headers).status_code == 400


def test_unknown_name_rejected(client):
    r = client.put("/api/userdata/passwords", json=1, headers={"X-User-Key": KEY_A})
    assert r.status_code == 404


def test_too_large_rejected(client, monkeypatch):
    monkeypatch.setattr(userdata, "MAX_ITEM_BYTES", 10)
    r = client.put("/api/userdata/saved_routes", json=["x" * 50], headers={"X-User-Key": KEY_A})
    assert r.status_code == 413


def test_non_json_rejected(client):
    r = client.put(
        "/api/userdata/saved_routes",
        content=b"not json",
        headers={"X-User-Key": KEY_A},
    )
    assert r.status_code == 400
