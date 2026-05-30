"""Extra coverage for lviv_routing filters and geometry helpers."""

from __future__ import annotations

import networkx as nx

from app.algorithms.lviv_routing import (
    _nearest_edge_bruteforce,
    _node_xy,
    apply_edge_filter,
)
from app.algorithms.vehicle_params import VehicleParams


def test_nearest_edge_bruteforce_picks_closest(simple_graph):
    edge = _nearest_edge_bruteforce(simple_graph, lon=24.010, lat=49.840)
    assert edge == (1, 2, 0)


def test_node_xy_reads_osmnx_attributes(simple_graph):
    assert _node_xy(simple_graph, 1) == (24.0, 49.84)


def test_apply_edge_filter_blocks_excess_weight(restricted_graph):
    restricted_graph[1][2][0]["maxweight"] = 5.0
    vehicle = VehicleParams(
        vehicle_type="SU",
        length=9.14,
        width=2.44,
        height=3.0,
        weight_t=10.0,
        axle_load_t=5.0,
        wheelbase=6.10,
    )
    blocked = apply_edge_filter(restricted_graph, vehicle)
    assert (1, 2, 0) in blocked


def test_apply_edge_filter_blocks_excess_axle_load(restricted_graph):
    restricted_graph[1][2][0]["maxaxleload"] = 2.0
    vehicle = VehicleParams(
        vehicle_type="SU",
        length=9.14,
        width=2.44,
        height=3.0,
        weight_t=5.0,
        axle_load_t=4.0,
        wheelbase=6.10,
    )
    blocked = apply_edge_filter(restricted_graph, vehicle)
    assert (1, 2, 0) in blocked
