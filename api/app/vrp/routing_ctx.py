"""
Context-aware routing for VRP.

Uses ``dijkstra_turn_constraints`` / ``astar_turn_constraints`` on the base graph
with per-vehicle-type filter cache.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Set, Tuple

import networkx as nx

from app.algorithms.lviv_routing import (
    apply_edge_filter,
    apply_vehicle_filter,
    astar_turn_constraints,
    dijkstra_turn_constraints,
    path_to_coords_multidigraph,
)
from app.algorithms.vehicle_params import VehicleParams

EdgeKey = Tuple[Any, Any, Any]
TurnKey = Tuple[Any, Any, Any]


@dataclass
class RouteCtx:
    G: nx.MultiDiGraph
    turn_data: Dict[TurnKey, Dict[str, Any]]
    cache_dijkstra: Dict[Tuple[Any, Any, str], Tuple[float, Optional[list]]] = field(
        default_factory=dict
    )
    cache_astar: Dict[Tuple[Any, Any, str], Tuple[float, Optional[list]]] = field(
        default_factory=dict
    )
    filter_cache: Dict[str, Tuple[Set[TurnKey], Set[EdgeKey]]] = field(
        default_factory=dict
    )
    traffic_blocked_edges: Set[EdgeKey] = field(default_factory=set)
    penalty_edges: Dict[EdgeKey, float] = field(default_factory=dict)

    def cache_for(self, algorithm: str) -> Dict[Tuple[Any, Any, str], Tuple[float, Optional[list]]]:
        return self.cache_dijkstra if algorithm == "dijkstra" else self.cache_astar


def attach_tomtom_traffic(ctx: RouteCtx, *, api_key: Optional[str] = None) -> bool:
    """Load TomTom incidents once per VRP solve; mutates ``ctx`` constraints."""
    import os

    from app.services.tomtom_traffic import (
        LVIV_BBOX_STR,
        fetch_tomtom_incidents,
        incidents_to_constraints,
    )

    key = (api_key or os.environ.get("TOMTOM_API_KEY", "") or "").strip()
    if not key:
        return False

    incidents = fetch_tomtom_incidents(LVIV_BBOX_STR, key)
    blocked, penalty, _stats = incidents_to_constraints(ctx.G, incidents)
    ctx.traffic_blocked_edges = blocked
    ctx.penalty_edges = penalty
    return True


def build_filter_cache(
    G: nx.MultiDiGraph,
    turn_data: Dict[TurnKey, Dict[str, Any]],
    vehicles: List[VehicleParams],
) -> Dict[str, Tuple[Set[TurnKey], Set[EdgeKey]]]:
    """Pre-compute blocked turns/edges per unique ``vehicle_type`` (notebook)."""
    cache: Dict[str, Tuple[Set[TurnKey], Set[EdgeKey]]] = {}
    for vp in vehicles:
        vtype = vp.vehicle_type
        if vtype in cache:
            continue
        bt = apply_vehicle_filter(turn_data, vp)
        be = apply_edge_filter(G, vp)
        cache[vtype] = (bt, be)
    return cache


def _route_nodes_on_graph(
    G: nx.MultiDiGraph,
    ctx: RouteCtx,
    node_from: Any,
    node_to: Any,
    vehicle: VehicleParams,
    algorithm: str,
    *,
    use_signals: bool,
    use_priority: bool,
) -> Tuple[Optional[list], float, int]:
    vtype = vehicle.vehicle_type
    bt, be = ctx.filter_cache[vtype]
    blocked_edges = set(be) | ctx.traffic_blocked_edges
    penalty_edges = ctx.penalty_edges
    if algorithm == "astar":
        return astar_turn_constraints(
            G,
            node_from,
            node_to,
            blocked_turns=bt,
            blocked_edges=blocked_edges,
            penalty_edges=penalty_edges,
            use_signals=use_signals,
            use_priority=use_priority,
        )
    return dijkstra_turn_constraints(
        G,
        node_from,
        node_to,
        blocked_turns=bt,
        blocked_edges=blocked_edges,
        penalty_edges=penalty_edges,
        use_signals=use_signals,
        use_priority=use_priority,
    )


def _route_nodes(
    ctx: RouteCtx,
    node_from: Any,
    node_to: Any,
    vehicle: VehicleParams,
    algorithm: str,
    *,
    use_signals: bool,
    use_priority: bool,
) -> Tuple[Optional[list], float]:
    path, cost, _ = _route_nodes_on_graph(
        ctx.G,
        ctx,
        node_from,
        node_to,
        vehicle,
        algorithm,
        use_signals=use_signals,
        use_priority=use_priority,
    )
    return path, cost


def get_travel_time(
    ctx: RouteCtx,
    node_from: Any,
    node_to: Any,
    vehicle: VehicleParams,
    algorithm: str = "dijkstra",
    *,
    use_signals: bool = True,
    use_priority: bool = True,
) -> float:
    """Travel time between nodes; caches cost and path."""
    vtype = vehicle.vehicle_type
    key = (node_from, node_to, vtype)
    cache = ctx.cache_for(algorithm)

    if key in cache:
        return cache[key][0]

    path, cost = _route_nodes(
        ctx,
        node_from,
        node_to,
        vehicle,
        algorithm,
        use_signals=use_signals,
        use_priority=use_priority,
    )
    cache[key] = (cost, path)
    return cost


def get_path(
    ctx: RouteCtx,
    node_from: Any,
    node_to: Any,
    vehicle: VehicleParams,
    algorithm: str = "dijkstra",
    *,
    use_signals: bool = True,
    use_priority: bool = True,
) -> Optional[list]:
    """Cached node path; triggers routing if missing."""
    vtype = vehicle.vehicle_type
    key = (node_from, node_to, vtype)
    cache = ctx.cache_for(algorithm)

    if key not in cache or cache[key][1] is None:
        path, cost = _route_nodes(
            ctx,
            node_from,
            node_to,
            vehicle,
            algorithm,
            use_signals=use_signals,
            use_priority=use_priority,
        )
        cache[key] = (cost, path)

    return cache[key][1]


def route_leg(
    ctx: RouteCtx,
    node_from: Any,
    node_to: Any,
    vehicle: VehicleParams,
    algorithm: str = "dijkstra",
    *,
    use_signals: bool = True,
    use_priority: bool = True,
) -> Tuple[Optional[list], float]:
    """
    Route one leg with live Dijkstra/A* when the cache has no path yet.

    Matrix pre-fill stores ``(cost, None)``; those entries are re-routed here
    and the cache is updated with the real node path for map geometry.
    """
    key = (node_from, node_to, vehicle.vehicle_type)
    cache = ctx.cache_for(algorithm)
    cached = cache.get(key)
    if cached is not None and cached[1] is not None:
        return cached[1], cached[0]

    path, cost = _route_nodes(
        ctx,
        node_from,
        node_to,
        vehicle,
        algorithm,
        use_signals=use_signals,
        use_priority=use_priority,
    )
    if path is not None and cost != float("inf"):
        cache[key] = (cost, path)
    return path, cost


def _coords_close(
    a: List[float], b: List[float], *, eps: float = 1e-5
) -> bool:
    return abs(a[0] - b[0]) <= eps and abs(a[1] - b[1]) <= eps


def build_vehicle_route_coordinates(
    ctx: RouteCtx,
    G: nx.MultiDiGraph,
    hub: Dict[str, Any],
    hosp_seq: List[Dict[str, Any]],
    vehicle: VehicleParams,
    algorithm: str = "dijkstra",
    *,
    use_signals: bool = True,
    use_priority: bool = True,
) -> List[List[float]]:
    """
    Road-following LineString coords hub → h0 → h1 → …

    Routes on the graph between snapped nodes; leg endpoints are projected onto the
    nearest road edge (STRtree) so lines meet markers like ``POST /api/route``.
    """
    from app.algorithms.lviv_routing import _node_xy
    from app.vrp.snap import project_point_to_road

    if not hosp_seq:
        return []

    def _lat_lon(record: Dict[str, Any], node: Any) -> Tuple[float, float]:
        if "lat" in record:
            lon = record.get("lon", record.get("lng"))
            if lon is not None:
                return float(record["lat"]), float(lon)
        x, y = _node_xy(G, node)
        return y, x

    all_coords: List[List[float]] = []
    prev_node = hub["node"]
    prev_lat, prev_lon = _lat_lon(hub, prev_node)

    for h in hosp_seq:
        path, cost = route_leg(
            ctx,
            prev_node,
            h["node"],
            vehicle,
            algorithm,
            use_signals=use_signals,
            use_priority=use_priority,
        )
        if not path or cost == float("inf") or len(path) < 2:
            return []

        leg_coords = path_to_coords_multidigraph(G, path)
        if len(leg_coords) < 2:
            return []

        h_lat, h_lon = _lat_lon(h, h["node"])
        leg_coords[0] = project_point_to_road(G, prev_lat, prev_lon)
        leg_coords[-1] = project_point_to_road(G, h_lat, h_lon)

        if all_coords:
            if all_coords[-1] == leg_coords[0] or _coords_close(
                all_coords[-1], leg_coords[0]
            ):
                all_coords.extend(leg_coords[1:])
            else:
                return []
        else:
            all_coords.extend(leg_coords)

        prev_node = h["node"]
        prev_lat, prev_lon = h_lat, h_lon

    return all_coords


def get_route_cost(
    ctx: RouteCtx,
    hub: Dict[str, Any],
    hospital_list: List[Dict[str, Any]],
    vehicle: VehicleParams,
    algorithm: str = "dijkstra",
    *,
    use_signals: bool = True,
    use_priority: bool = True,
) -> float:
    """Total travel time hub → h0 → h1 → …"""
    if not hospital_list:
        return 0.0

    total = 0.0
    prev_node = hub["node"]
    for hosp in hospital_list:
        leg = get_travel_time(
            ctx,
            prev_node,
            hosp["node"],
            vehicle,
            algorithm,
            use_signals=use_signals,
            use_priority=use_priority,
        )
        if leg == float("inf"):
            return float("inf")
        total += leg
        prev_node = hosp["node"]
    return total


def per_vehicle_costs(
    ctx: RouteCtx,
    routes: List[List[Dict[str, Any]]],
    fleet: List[Dict[str, Any]],
    hubs: Dict[str, Dict[str, Any]],
    algorithm: str = "dijkstra",
    *,
    use_signals: bool = True,
    use_priority: bool = True,
) -> List[float]:
    out: List[float] = []
    for v_idx, f in enumerate(fleet):
        hub_id = f["hub_id"]
        cost = get_route_cost(
            ctx,
            hubs[hub_id],
            routes[v_idx],
            f["vehicle"],
            algorithm,
            use_signals=use_signals,
            use_priority=use_priority,
        )
        out.append(cost)
    return out


def get_full_route_path(
    ctx: RouteCtx,
    hub: Dict[str, Any],
    hosp_seq: List[Dict[str, Any]],
    vehicle: VehicleParams,
    algorithm: str = "dijkstra",
    *,
    use_signals: bool = True,
    use_priority: bool = True,
) -> list:
    """Concatenate per-leg node paths from cache (visualization)."""
    if not hosp_seq:
        return []

    full_path: list = []
    prev_node = hub["node"]

    for h in hosp_seq:
        path, cost = route_leg(
            ctx,
            prev_node,
            h["node"],
            vehicle,
            algorithm,
            use_signals=use_signals,
            use_priority=use_priority,
        )
        if not path or cost == float("inf") or len(path) < 2:
            return []
        if full_path:
            full_path.extend(path[1:])
        else:
            full_path.extend(path)
        prev_node = h["node"]

    return full_path
