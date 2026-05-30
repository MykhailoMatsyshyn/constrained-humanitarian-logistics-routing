"""Unit tests for Lviv routing core (Dijkstra, A*, filters)."""

from __future__ import annotations

import networkx as nx

from app.algorithms.lviv_routing import (
    _parse_limit,
    apply_edge_filter,
    apply_vehicle_filter,
    astar_turn_constraints,
    dijkstra_turn_constraints,
)
from app.algorithms.vehicle_params import VehicleParams


def test_parse_limit_handles_meters_suffix():
    assert _parse_limit("3.5 m") == 3.5
    assert _parse_limit("10 tons") == 10.0
    assert _parse_limit(None) is None


def test_dijkstra_finds_cheaper_path(simple_graph):
    path, cost, explored = dijkstra_turn_constraints(simple_graph, 1, 3)
    assert path == [1, 2, 3]
    assert cost == 160.0
    assert explored >= 3


def test_astar_matches_dijkstra_cost(simple_graph):
    d_path, d_cost, _ = dijkstra_turn_constraints(simple_graph, 1, 3)
    a_path, a_cost, _ = astar_turn_constraints(simple_graph, 1, 3)
    assert d_cost == a_cost
    assert d_path == a_path


def test_dijkstra_blocked_turn_forces_detour(simple_graph):
    blocked = {(1, 2, 3)}
    path, cost, _ = dijkstra_turn_constraints(
        simple_graph, 1, 3, blocked_turns=blocked
    )
    assert path == [1, 2, 4, 3]
    assert cost == 180.0


def test_dijkstra_blocked_edge_removes_direct_route(simple_graph):
    blocked = {(1, 3, 0)}
    path, cost, _ = dijkstra_turn_constraints(
        simple_graph, 1, 3, blocked_edges=blocked
    )
    assert path == [1, 2, 3]
    assert cost == 160.0


def test_dijkstra_signal_penalty_increases_cost(simple_graph):
    simple_graph[2][3][0]["has_signal_at_end"] = True
    _, cost_no_sig, _ = dijkstra_turn_constraints(simple_graph, 1, 3, use_signals=False)
    _, cost_sig, _ = dijkstra_turn_constraints(
        simple_graph, 1, 3, use_signals=True, signal_penalty=15.0
    )
    assert cost_sig == cost_no_sig + 15.0


def test_apply_edge_filter_blocks_tall_vehicle(restricted_graph, tall_vehicle):
    blocked = apply_edge_filter(restricted_graph, tall_vehicle)
    assert (1, 2, 0) in blocked


def test_apply_edge_filter_allows_passenger(restricted_graph, passenger_vehicle):
    blocked = apply_edge_filter(restricted_graph, passenger_vehicle)
    assert (1, 2, 0) not in blocked


def test_apply_vehicle_filter_pdr_and_geometry():
    turn_data = {
        (1, 2, 3): {"pdr_blocked": True},
        (2, 3, 4): {"R_needed": 20.0},
    }
    vehicle = VehicleParams(
        vehicle_type="P",
        length=5.79,
        width=2.13,
        height=1.30,
        wheelbase=3.35,
    )
    blocked = apply_vehicle_filter(turn_data, vehicle)
    assert (1, 2, 3) in blocked
    assert (2, 3, 4) not in blocked


def test_dijkstra_penalty_edge_adds_cost(simple_graph):
    penalties = {(1, 2, 0): 50.0}
    _, cost, _ = dijkstra_turn_constraints(
        simple_graph, 1, 3, penalty_edges=penalties
    )
    assert cost == 210.0


def test_dijkstra_priority_multiplier_changes_cost(simple_graph):
    simple_graph[1][2][0]["priority"] = 1
    simple_graph[2][3][0]["priority"] = 1
    _, cost, _ = dijkstra_turn_constraints(
        simple_graph, 1, 3, use_priority=True
    )
    assert cost == 160.0


def test_dijkstra_unreachable_returns_inf(simple_graph):
    simple_graph.remove_edge(1, 3)
    simple_graph.remove_edge(2, 3)
    simple_graph.remove_edge(2, 4)
    simple_graph.remove_edge(4, 3)
    path, cost, _ = dijkstra_turn_constraints(simple_graph, 1, 3)
    assert path is None
    assert cost == float("inf")
