"""Unit tests for humanitarian hub definitions."""

from __future__ import annotations

from app.vrp.hubs import HUBS_BY_ID, LVIV_HUBS


def test_lviv_hubs_count_and_ids():
    assert len(LVIV_HUBS) == 4
    ids = {h["id"] for h in LVIV_HUBS}
    assert ids == {"hub-1", "hub-2", "hub-3", "hub-4"}


def test_hubs_by_id_matches_list():
    for hub in LVIV_HUBS:
        assert HUBS_BY_ID[hub["id"]]["name"] == hub["name"]
        assert HUBS_BY_ID[hub["id"]]["lat"] == hub["lat"]
