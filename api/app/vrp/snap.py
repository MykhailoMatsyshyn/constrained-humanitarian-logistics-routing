"""Snap WGS84 points to graph nodes."""

from __future__ import annotations

from typing import Any

import networkx as nx

from app.algorithms.utils import find_nearest_node


def snap_to_node(G: nx.MultiDiGraph, lat: float, lon: float) -> Any:
    """Return nearest graph node id for (lat, lon)."""
    return find_nearest_node(G, lat, lon)
