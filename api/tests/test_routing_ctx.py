"""Unit tests for VRP routing context and cost functions."""

from __future__ import annotations

from app.algorithms.vehicle_params import VehicleParams
from app.vrp.routing_ctx import (
    RouteCtx,
    build_filter_cache,
    build_vehicle_route_coordinates,
    get_route_cost,
    get_travel_time,
    per_vehicle_costs,
    route_leg,
)


def test_get_travel_time_caches_result(route_ctx):
    vp = VehicleParams(
        vehicle_type="P",
        length=5.79,
        width=2.13,
        height=1.30,
        wheelbase=3.35,
    )
    first = get_travel_time(
        route_ctx, 1, 3, vp, "dijkstra", use_signals=False, use_priority=False
    )
    second = get_travel_time(
        route_ctx, 1, 3, vp, "dijkstra", use_signals=False, use_priority=False
    )
    assert first == second == 160.0
    assert (1, 3, "P") in route_ctx.cache_dijkstra


def test_get_route_cost_sums_legs(route_ctx, passenger_vehicle):
    hub = {"node": 1}
    hospitals = [{"node": 2}, {"node": 3}]
    cost = get_route_cost(
        route_ctx,
        hub,
        hospitals,
        passenger_vehicle,
        "dijkstra",
        use_signals=False,
        use_priority=False,
    )
    assert cost == 160.0


def test_get_route_cost_empty_sequence_is_zero(route_ctx, passenger_vehicle):
    assert get_route_cost(route_ctx, {"node": 1}, [], passenger_vehicle) == 0.0


def test_build_filter_cache_deduplicates_vehicle_types(simple_graph, passenger_vehicle):
    fc = build_filter_cache(simple_graph, {}, [passenger_vehicle, passenger_vehicle])
    assert list(fc.keys()) == ["P"]


def test_per_vehicle_costs_for_fleet(route_ctx, passenger_vehicle):
    hubs = {"hub-1": {"node": 1}}
    fleet = [
        {
            "id": "v1",
            "hub_id": "hub-1",
            "vehicle": passenger_vehicle,
        }
    ]
    routes = [[{"node": 2}, {"node": 3}]]
    costs = per_vehicle_costs(
        route_ctx,
        routes,
        fleet,
        hubs,
        "dijkstra",
        use_signals=False,
        use_priority=False,
    )
    assert costs == [160.0]


def test_build_vehicle_route_coordinates_stitches_legs(route_ctx, simple_graph, passenger_vehicle):
    hub = {"node": 1}
    hospitals = [{"node": 2}, {"node": 3}]
    coords = build_vehicle_route_coordinates(
        route_ctx,
        simple_graph,
        hub,
        hospitals,
        passenger_vehicle,
        "dijkstra",
        use_signals=False,
        use_priority=False,
    )
    assert len(coords) >= 2
    assert coords[0] == [24.0, 49.84]
    assert coords[-1] == [24.02, 49.84]


def test_build_vehicle_route_coordinates_empty_when_leg_unreachable(
    route_ctx, simple_graph, passenger_vehicle
):
    hub = {"node": 1}
    hospitals = [{"node": 99}]
    coords = build_vehicle_route_coordinates(
        route_ctx,
        simple_graph,
        hub,
        hospitals,
        passenger_vehicle,
        "dijkstra",
        use_signals=False,
        use_priority=False,
    )
    assert coords == []


def test_route_leg_fills_matrix_only_cache(route_ctx, passenger_vehicle):
    key = (1, 3, "P")
    route_ctx.cache_dijkstra[key] = (160.0, None)
    path, cost = route_leg(
        route_ctx,
        1,
        3,
        passenger_vehicle,
        "dijkstra",
        use_signals=False,
        use_priority=False,
    )
    assert path is not None
    assert len(path) >= 2
    assert cost == 160.0
    assert route_ctx.cache_dijkstra[key][1] is not None
