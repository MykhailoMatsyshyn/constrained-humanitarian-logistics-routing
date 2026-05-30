"""
Dijkstra on Lviv MultiDiGraph: virtual snap, turn/edge filters (notebook-aligned).
"""
from typing import Any, Dict, Optional

import networkx as nx

from app.graph_loader import get_graph, get_turn_data, use_lviv_router
from app.algorithms.lviv_routing import route_shortest
from app.algorithms.vehicle_params import vehicle_params_from_api


def dijkstra_with_turn_restrictions(
    G: nx.Graph,
    start_lat: float,
    start_lon: float,
    end_lat: float,
    end_lon: float,
    vehicle_params: Optional[Dict[str, Any]] = None,
):
    """
    ``G`` is kept for API compatibility with ``routes.get_route``; routing uses ``get_graph()``.

    Flow: ``prepare_graph`` (virtual -1 / -2) → ``apply_edge_filter`` / ``apply_vehicle_filter``
    → ``dijkstra_turn_constraints``.
    """
    _ = G  # noqa: F841
    vehicle = vehicle_params or {}

    if not use_lviv_router():
        raise nx.NetworkXNoPath(
            "lviv_road_network.pkl required (MultiDiGraph, nodes with x/y). "
            "Default: api/data/graphs/lviv_road_network.pkl or set GRAPH_PATH.",
        )

    Gl = get_graph()
    td = get_turn_data() or {}
    vp = vehicle_params_from_api(vehicle)
    return route_shortest(
        Gl,
        td,
        vp,
        start_lat,
        start_lon,
        end_lat,
        end_lon,
        vehicle,
        use_astar=False,
    )
