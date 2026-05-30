"""Tests for lviv_routing pipeline: snap, prepare_graph, route_shortest, geometry."""

from __future__ import annotations

import os
from unittest.mock import patch

import networkx as nx
import pytest
from shapely.geometry import LineString

from app.algorithms.lviv_routing import (
    _add_virtual_split,
    _cheapest_edge_data,
    _nearest_edge_bruteforce,
    _parse_limit,
    apply_edge_filter,
    apply_vehicle_filter,
    astar_turn_constraints,
    compute_path_length_m,
    dijkstra_turn_constraints,
    nearest_edge,
    path_to_coords_multidigraph,
    prepare_graph,
    route_shortest,
)
from app.algorithms.vehicle_params import VehicleParams

# Midpoints on edges 1→2 and 2→3 of simple_graph (avoid ambiguous snap to 1→3).
START_LAT, START_LON = 49.840, 24.005
END_LAT, END_LON = 49.840, 24.015


@pytest.fixture
def snap_graph() -> nx.MultiDiGraph:
    """Graph for virtual-snap tests: only route 1→2→3 (no direct 1→3 shortcut)."""
    g = nx.MultiDiGraph()
    for nid, (x, y) in {
        1: (24.000, 49.840),
        2: (24.010, 49.840),
        3: (24.020, 49.840),
    }.items():
        g.add_node(nid, x=x, y=y)
    g.add_edge(1, 2, 0, time_sec=100.0, length=500.0, priority=3)
    g.add_edge(2, 3, 0, time_sec=60.0, length=300.0, priority=3)
    return g


@pytest.fixture(autouse=True)
def _no_loaded_graph():
    """Prevent tests from loading lviv_road_network.pkl via nearest_edge()."""
    with patch("app.graph_loader.get_graph", return_value=None):
        yield


def test_parse_limit_empty_and_invalid():
    assert _parse_limit("") is None
    assert _parse_limit("   ") is None
    assert _parse_limit("not-a-number") is None
    assert _parse_limit("m") is None


def test_nearest_edge_bruteforce_empty_graph_raises():
    with pytest.raises(nx.NetworkXNoPath, match="Empty graph"):
        _nearest_edge_bruteforce(nx.MultiDiGraph(), 24.0, 49.84)


@patch("app.graph_loader.nearest_edge_key_on_loaded_graph", return_value=(1, 2, 0))
@patch("app.graph_loader.get_graph")
def test_nearest_edge_uses_loaded_graph_strtree(mock_get_graph, _mock_key, simple_graph):
    mock_get_graph.return_value = simple_graph
    assert nearest_edge(simple_graph, 24.005, 49.840) == (1, 2, 0)


@patch(
    "app.graph_loader.nearest_edge_key_on_loaded_graph",
    side_effect=RuntimeError("no index"),
)
@patch("app.graph_loader.get_graph")
def test_nearest_edge_falls_back_when_strtree_fails(mock_get_graph, _mock_key, simple_graph):
    mock_get_graph.return_value = simple_graph
    edge = nearest_edge(simple_graph, 24.010, 49.840)
    assert edge == (1, 2, 0)


def test_apply_vehicle_filter_blocks_tight_turn_radius():
    # R_needed = available turn radius; block when vehicle needs more (R_min > R_needed).
    turn_data = {(1, 2, 3): {"R_needed": 5.0}}
    vehicle = VehicleParams(
        vehicle_type="P",
        length=5.79,
        width=2.13,
        height=1.30,
        wheelbase=3.35,
    )
    blocked = apply_vehicle_filter(turn_data, vehicle)
    assert (1, 2, 3) in blocked


def test_apply_vehicle_filter_pdr_blocked():
    turn_data = {(1, 2, 3): {"pdr_blocked": True, "R_needed": 99.0}}
    vehicle = VehicleParams(
        vehicle_type="P",
        length=5.79,
        width=2.13,
        height=1.30,
        wheelbase=3.35,
    )
    blocked = apply_vehicle_filter(turn_data, vehicle)
    assert (1, 2, 3) in blocked


def test_apply_edge_filter_blocks_excess_width(restricted_graph):
    restricted_graph[1][2][0]["maxwidth"] = 2.0
    vehicle = VehicleParams(
        vehicle_type="SU",
        length=9.14,
        width=2.44,
        height=3.0,
        weight_t=5.0,
        axle_load_t=3.0,
        wheelbase=6.10,
    )
    blocked = apply_edge_filter(restricted_graph, vehicle)
    assert (1, 2, 0) in blocked


def _graph_with_geometry() -> nx.MultiDiGraph:
    g = nx.MultiDiGraph()
    for nid, (x, y) in {
        1: (24.000, 49.840),
        2: (24.010, 49.840),
        3: (24.020, 49.840),
    }.items():
        g.add_node(nid, x=x, y=y)

    geom_12 = LineString([(24.000, 49.840), (24.010, 49.840)])
    geom_23 = LineString([(24.010, 49.840), (24.020, 49.840)])
    g.add_edge(
        1, 2, 0, time_sec=100.0, length=500.0, priority=3, geometry=geom_12
    )
    g.add_edge(
        2, 3, 0, time_sec=60.0, length=300.0, priority=3, geometry=geom_23
    )
    g.add_edge(2, 1, 0, time_sec=100.0, length=500.0, priority=3, geometry=geom_12)
    return g


def test_add_virtual_split_without_geometry_mutates_graph(simple_graph):
    _add_virtual_split(simple_graph, 49.840, 24.005, -1, (1, 2, 0))
    assert -1 in simple_graph
    assert simple_graph.nodes[-1].get("virtual") is True
    assert not simple_graph.has_edge(1, 2, 0)
    assert simple_graph.has_edge(1, -1)
    assert simple_graph.has_edge(-1, 2)


def test_add_virtual_split_with_reverse_edge():
    g = _graph_with_geometry()
    _add_virtual_split(g, 49.840, 24.005, -1, (1, 2, 0))
    assert g.has_edge(2, -1)
    assert g.has_edge(-1, 1)


def test_prepare_graph_creates_virtual_endpoints(snap_graph):
    g_work, source, target = prepare_graph(
        snap_graph,
        start_lat=START_LAT,
        start_lon=START_LON,
        end_lat=END_LAT,
        end_lon=END_LON,
    )
    assert source == -1
    assert target == -2
    assert -1 in g_work and -2 in g_work
    path, cost, _ = dijkstra_turn_constraints(g_work, source, target)
    assert path is not None
    assert cost > 0


def test_prepare_graph_same_edge_requeries_end(simple_graph):
    g_work, source, target = prepare_graph(
        simple_graph,
        start_lat=49.840,
        start_lon=24.002,
        end_lat=49.840,
        end_lon=24.008,
    )
    assert source == -1
    assert target == -2
    assert source in g_work and target in g_work
    assert source != target


def test_route_shortest_dijkstra_pipeline(snap_graph, passenger_vehicle):
    result = route_shortest(
        snap_graph,
        turn_data={},
        vehicle=passenger_vehicle,
        start_lat=START_LAT,
        start_lon=START_LON,
        end_lat=END_LAT,
        end_lon=END_LON,
        vehicle_api={},
    )
    assert result["algorithm"] == "dijkstra_lviv_turns"
    assert result["total_time_sec"] > 0
    assert result["total_dist_m"] > 0
    assert len(result["coords"]) >= 2
    assert result["traffic_info"] is None
    assert len(result["path"]) >= 2
    assert result["elapsed_ms"] >= 0


def test_route_shortest_astar_pipeline(snap_graph, passenger_vehicle):
    result = route_shortest(
        snap_graph,
        turn_data={},
        vehicle=passenger_vehicle,
        start_lat=START_LAT,
        start_lon=START_LON,
        end_lat=END_LAT,
        end_lon=END_LON,
        vehicle_api={"use_signals": True, "use_priority": True, "signal_penalty": 5.0},
        use_astar=True,
    )
    assert result["algorithm"] == "astar_lviv_turns"
    assert result["nodes_explored"] >= 1


def test_route_shortest_raises_when_no_path(snap_graph, passenger_vehicle):
    for u, v, k in list(snap_graph.edges(keys=True)):
        snap_graph.remove_edge(u, v, k)
    with pytest.raises(nx.NetworkXNoPath):
        route_shortest(
            snap_graph,
            turn_data={},
            vehicle=passenger_vehicle,
            start_lat=49.840,
            start_lon=24.002,
            end_lat=49.840,
            end_lon=24.018,
            vehicle_api={},
        )


@patch.dict(os.environ, {}, clear=True)
def test_route_shortest_traffic_without_api_key(capsys, snap_graph, passenger_vehicle):
    result = route_shortest(
        snap_graph,
        turn_data={},
        vehicle=passenger_vehicle,
        start_lat=START_LAT,
        start_lon=START_LON,
        end_lat=END_LAT,
        end_lon=END_LON,
        vehicle_api={"use_traffic": True},
    )
    assert result["traffic_info"] is None
    assert "TOMTOM_API_KEY missing" in capsys.readouterr().out


@patch.dict(os.environ, {"TOMTOM_API_KEY": "test-key"})
@patch(
    "app.algorithms.lviv_routing.incidents_to_constraints",
    return_value=({(1, 2, 0)}, {(2, 3, 0): 10.0}, {"incidents": 1}),
)
@patch("app.algorithms.lviv_routing.fetch_tomtom_incidents", return_value=[{"id": 1}])
def test_route_shortest_applies_traffic_constraints(
    _fetch, _incidents, snap_graph, passenger_vehicle
):
    boundary = [[24.0, 49.84], [24.03, 49.84], [24.03, 49.86], [24.0, 49.86]]
    result = route_shortest(
        snap_graph,
        turn_data={},
        vehicle=passenger_vehicle,
        start_lat=START_LAT,
        start_lon=START_LON,
        end_lat=END_LAT,
        end_lon=END_LON,
        vehicle_api={
            "use_traffic": True,
            "traffic_boundary_coords": boundary,
        },
    )
    assert result["traffic_info"] == {"incidents": 1}


@patch.dict(os.environ, {"TOMTOM_API_KEY": "test-key"})
@patch(
    "app.algorithms.lviv_routing.incidents_to_constraints",
    return_value=(set(), {}, {"incidents": 0}),
)
@patch("app.algorithms.lviv_routing.fetch_tomtom_incidents", return_value=[])
def test_route_shortest_invalid_traffic_polygon_is_ignored(
    _fetch, _incidents, snap_graph, passenger_vehicle
):
    result = route_shortest(
        snap_graph,
        turn_data={},
        vehicle=passenger_vehicle,
        start_lat=START_LAT,
        start_lon=START_LON,
        end_lat=END_LAT,
        end_lon=END_LON,
        vehicle_api={
            "use_traffic": True,
            "traffic_boundary_coords": [[1.0], [2.0]],
        },
    )
    assert result["traffic_info"] == {"incidents": 0}


def test_cheapest_edge_data_picks_fastest_parallel(simple_graph):
    simple_graph.add_edge(1, 2, 1, time_sec=50.0, length=100.0)
    data = _cheapest_edge_data(simple_graph, 1, 2)
    assert data is not None
    assert data["time_sec"] == 50.0


def test_cheapest_edge_data_missing_edge():
    assert _cheapest_edge_data(nx.MultiDiGraph(), 1, 2) is None


def test_compute_path_length_m_sums_segments(simple_graph):
    length = compute_path_length_m(simple_graph, [1, 2, 3])
    assert length == 800.0


def test_path_to_coords_single_node(simple_graph):
    coords = path_to_coords_multidigraph(simple_graph, [2])
    assert coords == [[24.01, 49.84]]


def test_path_to_coords_with_geometry_oriented_forward():
    g = _graph_with_geometry()
    coords = path_to_coords_multidigraph(g, [1, 2, 3])
    assert len(coords) >= 3
    assert coords[0] == [24.0, 49.84]
    assert coords[-1][0] == pytest.approx(24.02, abs=1e-4)


def test_path_to_coords_reverses_segment_when_needed(simple_graph):
    rev_geom = LineString([(24.010, 49.840), (24.000, 49.840)])
    simple_graph[1][2][0]["geometry"] = rev_geom
    coords = path_to_coords_multidigraph(simple_graph, [1, 2, 3])
    assert coords[0][0] <= coords[1][0]


def test_path_to_coords_fallback_when_edges_missing(simple_graph):
    coords = path_to_coords_multidigraph(simple_graph, [1, 99])
    assert coords == [[24.0, 49.84]]


def test_dijkstra_skips_stale_heap_entries(simple_graph):
    simple_graph.add_node(5, x=24.005, y=49.845)
    simple_graph.add_edge(1, 5, 0, time_sec=5.0, length=50.0, priority=3)
    simple_graph.add_edge(5, 2, 0, time_sec=5.0, length=50.0, priority=3)
    simple_graph[1][2][0]["time_sec"] = 200.0
    path, cost, _ = dijkstra_turn_constraints(simple_graph, 1, 2)
    assert path == [1, 5, 2]
    assert cost == 10.0


def test_astar_signal_and_priority_penalties(simple_graph):
    simple_graph[1][2][0]["has_signal_at_end"] = True
    simple_graph[1][2][0]["priority"] = 5
    _, cost, _ = astar_turn_constraints(
        simple_graph,
        1,
        3,
        use_signals=True,
        use_priority=True,
        signal_penalty=10.0,
    )
    assert cost > 160.0


def test_astar_unreachable_target(simple_graph):
    for u, v, k in list(simple_graph.edges(keys=True)):
        simple_graph.remove_edge(u, v, k)
    path, cost, _ = astar_turn_constraints(simple_graph, 1, 3)
    assert path is None
    assert cost == float("inf")
