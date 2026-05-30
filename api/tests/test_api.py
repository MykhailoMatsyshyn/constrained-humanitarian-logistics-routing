"""Smoke tests for FastAPI application layer."""

from __future__ import annotations

from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture
def client():
    return TestClient(app)


def test_health_endpoint(client):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "healthy"


def test_root_endpoint(client):
    response = client.get("/")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_post_route_invalid_coordinates(client):
    response = client.post(
        "/api/route",
        json={"start": [24.0], "end": [24.01, 49.84], "algorithm": "dijkstra"},
    )
    assert response.status_code == 400
    assert "start and end must be" in response.json()["detail"]


def test_post_route_mock_rl_without_graph(client):
    with patch("app.routers.routes.get_graph", return_value=None):
        response = client.post(
            "/api/route",
            json={
                "start": [24.0, 49.84],
                "end": [24.01, 49.84],
                "algorithm": "rl",
            },
        )
    assert response.status_code == 200
    body = response.json()
    assert body["geometry"]["type"] == "LineString"
    assert body["source"] == "rl"
    assert len(body["geometry"]["coordinates"]) >= 2


def test_post_route_dijkstra_without_graph_returns_503(client):
    with patch("app.routers.routes.get_graph", return_value=None):
        response = client.post(
            "/api/route",
            json={
                "start": [24.0, 49.84],
                "end": [24.01, 49.84],
                "algorithm": "dijkstra",
            },
        )
    assert response.status_code == 503


def test_vrp_solve_empty_input_returns_400(client):
    response = client.post("/api/vrp/solve", json={"hospitals": [], "fleet": []})
    assert response.status_code == 400
