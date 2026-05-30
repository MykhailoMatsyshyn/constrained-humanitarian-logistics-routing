"""Unit tests for app.algorithms.utils."""

from __future__ import annotations

import networkx as nx

from app.algorithms.utils import (
    as_float,
    compute_path_metrics,
    custom_weight_fn,
    edge_passable,
    find_nearest_node,
    path_to_coords_geojson,
    pick_edge_dict,
    vehicle_total_weight_t,
)


def test_as_float_parses_comma_decimal():
    assert as_float("3,5") == 3.5
    assert as_float("12.5 m") == 12.5
    assert as_float(None, default=0.0) == 0.0


def test_vehicle_total_weight_t_sums_parts():
    payload = {"vehicle_weight_t": 5.0, "cargo_weight_t": 3.5}
    assert vehicle_total_weight_t(payload) == 8.5


def test_edge_passable_blocks_overweight():
    edge = {"maxweight": 10.0}
    vehicle = {"vehicle_weight_t": 8.0, "cargo_weight_t": 5.0}
    assert edge_passable(edge, vehicle) is False


def test_edge_passable_blocks_excess_height():
    edge = {"maxheight": 3.0}
    vehicle = {"height": 4.0}
    assert edge_passable(edge, vehicle) is False


def test_custom_weight_fn_signal_penalty():
    data = {"time_sec": 100.0, "has_signal_at_end": True}
    vehicle = {"use_signals": True}
    assert custom_weight_fn(0, 1, data, vehicle) == 130.0


def test_custom_weight_fn_priority_multiplier():
    data = {"time_sec": 100.0, "priority": 1}
    vehicle = {"use_priority": True}
    assert custom_weight_fn(0, 1, data, vehicle) == 120.0


def test_pick_edge_dict_chooses_cheapest_parallel_edge():
    g = nx.MultiGraph()
    g.add_edge(1, 2, key=0, time_sec=50.0)
    g.add_edge(1, 2, key=1, time_sec=10.0)
    best = pick_edge_dict(g, 1, 2)
    assert best is not None
    assert best["time_sec"] == 10.0


def test_find_nearest_node_tuple_coords():
    g = nx.Graph()
    g.add_node((24.0, 49.84))
    g.add_node((24.1, 49.90))
    nearest = find_nearest_node(g, 49.841, 24.001)
    assert nearest == (24.0, 49.84)


def test_path_to_coords_geojson():
    path = [(24.0, 49.84), (24.01, 49.84)]
    assert path_to_coords_geojson(path) == [[24.0, 49.84], [24.01, 49.84]]


def test_edge_passable_blocks_excess_width():
    edge = {"maxwidth": 2.0}
    vehicle = {"width": 2.5}
    assert edge_passable(edge, vehicle) is False


def test_edge_passable_blocks_excess_axle_load():
    edge = {"maxaxleload": 3.0}
    vehicle = {"axle_load_t": 4.0}
    assert edge_passable(edge, vehicle) is False


def test_custom_weight_fn_returns_inf_for_blocked_edge():
    data = {"time_sec": 10.0, "maxheight": 2.0}
    vehicle = {"height": 3.0}
    assert custom_weight_fn(0, 1, data, vehicle) == float("inf")


def test_compute_path_metrics_sums_edges():
    g = nx.MultiDiGraph()
    g.add_edge(1, 2, 0, time_sec=10.0, length=100.0)
    g.add_edge(2, 3, 0, time_sec=5.0, length=50.0)
    t, d = compute_path_metrics(g, [1, 2, 3])
    assert t == 15.0
    assert d == 150.0
