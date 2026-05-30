"""Additional unit tests for routing helpers and GA fitness."""

from __future__ import annotations

from shapely.geometry import LineString

from app.algorithms.utils import path_to_coords_geojson_with_geometry
from app.vrp.genetic import fitness
from app.vrp.routing_ctx import get_path, get_travel_time


def test_path_to_coords_geojson_with_geometry_uses_edge_shape(simple_graph):
    geom = LineString([(24.0, 49.84), (24.005, 49.841), (24.01, 49.84)])
    simple_graph[1][2][0]["geometry"] = geom
    coords = path_to_coords_geojson_with_geometry(simple_graph, [1, 2])
    assert len(coords) == 3
    assert coords[0] == [24.0, 49.84]


def test_get_travel_time_astar_algorithm(route_ctx, passenger_vehicle):
    cost = get_travel_time(
        route_ctx,
        1,
        3,
        passenger_vehicle,
        "astar",
        use_signals=False,
        use_priority=False,
    )
    assert cost == 160.0
    assert (1, 3, "P") in route_ctx.cache_astar


def test_get_path_returns_node_sequence(route_ctx, passenger_vehicle):
    path = get_path(
        route_ctx,
        1,
        3,
        passenger_vehicle,
        "dijkstra",
        use_signals=False,
        use_priority=False,
    )
    assert path == [1, 2, 3]


def test_genetic_fitness_sums_vehicle_route_costs(route_ctx, passenger_vehicle):
    hubs = {"hub-1": {"node": 1}}
    hospitals = [
        {"id": "h1", "node": 2},
        {"id": "h2", "node": 3},
    ]
    fleet = [{"hub_id": "hub-1", "vehicle": passenger_vehicle}]
    score = fitness(
        route_ctx,
        [0, 1],
        fleet,
        hubs,
        hospitals,
        "dijkstra",
        use_signals=False,
        use_priority=False,
    )
    assert score == 160.0
