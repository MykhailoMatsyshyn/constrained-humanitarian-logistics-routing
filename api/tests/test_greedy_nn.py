"""Unit tests for Greedy Nearest Neighbour VRP."""

from __future__ import annotations

from app.algorithms.vehicle_params import VehicleParams
from app.vrp.greedy_nn import greedy_nn


def test_greedy_nn_assigns_all_hospitals(route_ctx, passenger_vehicle):
    hubs = {"hub-1": {"node": 1, "lat": 49.84, "lon": 24.0}}
    hospitals = [
        {"id": "h1", "node": 2, "lat": 49.84, "lon": 24.01},
        {"id": "h2", "node": 3, "lat": 49.84, "lon": 24.02},
    ]
    fleet = [
        {
            "id": "v1",
            "hub_id": "hub-1",
            "vehicle": passenger_vehicle,
        }
    ]

    routes, total, per_v = greedy_nn(
        route_ctx,
        hubs,
        hospitals,
        fleet,
        algorithm="dijkstra",
        use_signals=False,
        use_priority=False,
    )

    assert len(routes) == 1
    assert len(routes[0]) == 2
    assert {h["id"] for h in routes[0]} == {"h1", "h2"}
    assert total == per_v[0]
    assert total > 0


def test_greedy_nn_two_vehicles_split_work(route_ctx, passenger_vehicle):
    hubs = {"hub-1": {"node": 1}}
    hospitals = [
        {"id": "h1", "node": 2},
        {"id": "h2", "node": 3},
    ]
    fleet = [
        {"id": "v1", "hub_id": "hub-1", "vehicle": passenger_vehicle},
        {"id": "v2", "hub_id": "hub-1", "vehicle": passenger_vehicle},
    ]

    routes, total, per_v = greedy_nn(
        route_ctx,
        hubs,
        hospitals,
        fleet,
        use_signals=False,
        use_priority=False,
    )

    assigned = [h["id"] for r in routes for h in r]
    assert sorted(assigned) == ["h1", "h2"]
    assert len(per_v) == 2
