"""Shared fixtures for BKR backend unit tests."""

from __future__ import annotations

import networkx as nx
import pytest

from app.algorithms.vehicle_params import VehicleParams
from app.vrp.routing_ctx import RouteCtx, build_filter_cache


@pytest.fixture
def simple_graph() -> nx.MultiDiGraph:
    """
    Small MultiDiGraph (OSMnx-style: x=lon, y=lat).
    Two paths 1→2→3 (160 s) vs 1→3 (250 s).
    """
    g = nx.MultiDiGraph()
    coords = {
        1: (24.000, 49.840),
        2: (24.010, 49.840),
        3: (24.020, 49.840),
        4: (24.010, 49.845),
    }
    for nid, (x, y) in coords.items():
        g.add_node(nid, x=x, y=y)

    g.add_edge(1, 2, 0, time_sec=100.0, length=500.0, priority=3)
    g.add_edge(2, 3, 0, time_sec=60.0, length=300.0, priority=3)
    g.add_edge(1, 3, 0, time_sec=250.0, length=900.0, priority=3)
    g.add_edge(2, 4, 0, time_sec=40.0, length=200.0, priority=3)
    g.add_edge(4, 3, 0, time_sec=40.0, length=200.0, priority=3)
    return g


@pytest.fixture
def two_opt_graph() -> nx.MultiDiGraph:
    """Four-node graph: 2-opt improves visit order of three hospitals."""
    g = nx.MultiDiGraph()
    for nid, (x, y) in {
        1: (24.0, 49.84),
        2: (24.01, 49.84),
        3: (24.02, 49.84),
        4: (24.015, 49.845),
    }.items():
        g.add_node(nid, x=x, y=y)

    g.add_edge(1, 2, 0, time_sec=10.0, length=100.0, priority=3)
    g.add_edge(1, 4, 0, time_sec=10.0, length=100.0, priority=3)
    g.add_edge(2, 3, 0, time_sec=200.0, length=800.0, priority=3)
    g.add_edge(2, 4, 0, time_sec=5.0, length=50.0, priority=3)
    g.add_edge(4, 3, 0, time_sec=5.0, length=50.0, priority=3)
    return g


@pytest.fixture
def restricted_graph() -> nx.MultiDiGraph:
    """One edge blocked by maxheight for tall vehicles."""
    g = nx.MultiDiGraph()
    g.add_node(1, x=24.0, y=49.84)
    g.add_node(2, x=24.01, y=49.84)
    g.add_node(3, x=24.02, y=49.84)
    g.add_edge(1, 2, 0, time_sec=10.0, length=100.0, maxheight=2.5, priority=3)
    g.add_edge(2, 3, 0, time_sec=10.0, length=100.0, priority=3)
    g.add_edge(1, 3, 0, time_sec=100.0, length=500.0, priority=3)
    return g


@pytest.fixture
def passenger_vehicle() -> VehicleParams:
    return VehicleParams(
        vehicle_type="P",
        length=5.79,
        width=2.13,
        height=1.30,
        weight_t=2.0,
        axle_load_t=1.0,
        wheelbase=3.35,
    )


@pytest.fixture
def tall_vehicle() -> VehicleParams:
    return VehicleParams(
        vehicle_type="SU",
        length=9.14,
        width=2.44,
        height=4.11,
        weight_t=12.0,
        axle_load_t=6.0,
        wheelbase=6.10,
    )


@pytest.fixture
def route_ctx(simple_graph: nx.MultiDiGraph, passenger_vehicle: VehicleParams) -> RouteCtx:
    fc = build_filter_cache(simple_graph, {}, [passenger_vehicle])
    return RouteCtx(G=simple_graph, turn_data={}, filter_cache=fc)


@pytest.fixture
def two_opt_ctx(two_opt_graph: nx.MultiDiGraph, passenger_vehicle: VehicleParams) -> RouteCtx:
    fc = build_filter_cache(two_opt_graph, {}, [passenger_vehicle])
    return RouteCtx(G=two_opt_graph, turn_data={}, filter_cache=fc)
