"""Snap WGS84 points to graph nodes and road edges."""

from __future__ import annotations

from typing import Any, List, Tuple

import networkx as nx

from app.algorithms.utils import find_nearest_node


def snap_to_node(G: nx.MultiDiGraph, lat: float, lon: float) -> Any:
    """Return nearest graph node id for (lat, lon)."""
    return find_nearest_node(G, lat, lon)


def _node_lon_lat(G: nx.MultiDiGraph, node: Any) -> Tuple[float, float]:
    if isinstance(node, tuple) and len(node) >= 2:
        return float(node[0]), float(node[1])
    d = G.nodes[node]
    return float(d["x"]), float(d["y"])


def project_point_to_road(
    G: nx.MultiDiGraph,
    lat: float,
    lon: float,
) -> List[float]:
    """
    Project (lat, lon) onto the nearest road edge (STRtree on the loaded graph).

    Returns ``[lon, lat]`` on the edge — same convention as map GeoJSON.
    Falls back to nearest node when the spatial index is unavailable.
    """
    from app.graph_loader import get_graph, nearest_edge_key_on_loaded_graph

    g0 = get_graph()
    if g0 is None or G is not g0:
        node = snap_to_node(G, lat, lon)
        x, y = _node_lon_lat(G, node)
        return [round(x, 7), round(y, 7)]

    try:
        u, v, _k = nearest_edge_key_on_loaded_graph(lon, lat)
    except Exception:
        node = snap_to_node(G, lat, lon)
        x, y = _node_lon_lat(G, node)
        return [round(x, 7), round(y, 7)]

    xu, yu = _node_lon_lat(G, u)
    xv, yv = _node_lon_lat(G, v)
    dx, dy = xv - xu, yv - yu
    len_sq = dx * dx + dy * dy
    if len_sq <= 1e-18:
        return [round(xu, 7), round(yu, 7)]

    t = ((lon - xu) * dx + (lat - yu) * dy) / len_sq
    t = max(0.0, min(1.0, t))
    return [round(xu + t * dx, 7), round(yu + t * dy, 7)]
