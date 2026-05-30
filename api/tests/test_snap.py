"""Unit tests for graph snap helpers."""

from __future__ import annotations

from app.algorithms.utils import find_nearest_node
from app.vrp.snap import snap_to_node


def test_snap_to_node_delegates_to_nearest(simple_graph):
    node = snap_to_node(simple_graph, lat=49.840, lon=24.000)
    assert node == 1


def test_find_nearest_node_osmnx_style(simple_graph):
    node = find_nearest_node(simple_graph, lat=49.840, lon=24.020)
    assert node == 3
