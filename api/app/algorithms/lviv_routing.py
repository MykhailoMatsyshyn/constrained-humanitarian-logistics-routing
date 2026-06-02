"""
Lviv road routing: virtual snap-to-edge, turn & edge filters,
and Dijkstra with (prev, u, v) turn blocking.

Expects OSMnx-style MultiDiGraph: integer node IDs, nodes with x=lon, y=lat;
edges with geometry (optional), length, time_sec, weight, OSM attributes.
"""
from __future__ import annotations

import heapq
import time as time_module
import math
import math
import os
from typing import Any, Dict, Optional, Set, Tuple

import networkx as nx
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import substring

from app.algorithms.vehicle_params import VehicleParams
from app.services.tomtom_traffic import (
    LVIV_BBOX_STR,
    fetch_tomtom_incidents,
    incidents_to_constraints,
)

EdgeKey = Tuple[Any, Any, Any]


def _parse_limit(value: Any) -> Optional[float]:
    if value is None:
        return None
    if isinstance(value, (int, float)):
        return float(value)
    s = str(value).strip().lower()
    if not s:
        return None
    s = s.replace(",", ".")
    for token in ("meters", "meter", "metres", "metre", "m", "tons", "ton", "t"):
        s = s.replace(token, "")
    s = s.strip()
    if not s:
        return None
    try:
        return float(s)
    except (TypeError, ValueError):
        return None


def _nearest_edge_bruteforce(G: nx.MultiDiGraph, lon: float, lat: float) -> EdgeKey:
    """O(E) — used for modified graphs (after first virtual split) or if STRtree missing."""
    pt = Point(lon, lat)
    best: Optional[EdgeKey] = None
    best_d = float("inf")
    for u, v, k, data in G.edges(keys=True, data=True):
        geom = data.get("geometry")
        if geom is None:
            xu, yu = _node_xy(G, u)
            xv, yv = _node_xy(G, v)
            geom = LineString([(xu, yu), (xv, yv)])
        d = geom.distance(pt)
        if d < best_d:
            best_d = d
            best = (u, v, k)
    if best is None:
        raise nx.NetworkXNoPath("Empty graph or no edges")
    return best


def nearest_edge(G: nx.MultiDiGraph, lon: float, lat: float) -> EdgeKey:
    """
    Closest edge to (lon, lat). On the singleton ``get_graph()`` uses pre-built STRtree
    (~ms); otherwise brute-force (e.g. working copy after edge splits).
    """
    from app.graph_loader import get_graph, nearest_edge_key_on_loaded_graph

    g0 = get_graph()
    if g0 is not None and G is g0:
        try:
            return nearest_edge_key_on_loaded_graph(lon, lat)
        except RuntimeError:
            pass
    return _nearest_edge_bruteforce(G, lon, lat)


def _node_xy(G: nx.MultiDiGraph, node: Any) -> Tuple[float, float]:
    d = G.nodes[node]
    return float(d["x"]), float(d["y"])


def apply_vehicle_filter(
    turn_data: Dict[Tuple[Any, Any, Any], Dict[str, Any]],
    vehicle: VehicleParams,
) -> Set[Tuple[Any, Any, Any]]:
    """
    Return blocked (u, via, v) triples: PDR always + geometric R_needed vs vehicle.R_min.
    """
    blocked: Set[Tuple[Any, Any, Any]] = set()
    for (u, via, v), td in turn_data.items():
        if td.get("pdr_blocked"):
            blocked.add((u, via, v))
            continue
        r = td.get("R_needed")
        if r is not None and r > 0 and vehicle.R_min > float(r):
            blocked.add((u, via, v))
    return blocked


def apply_edge_filter(G: nx.MultiDiGraph, vehicle: VehicleParams) -> Set[EdgeKey]:
    """
    Notebook ``apply_edge_filter``: maxheight_best_fit/maxheight,
    maxweight_best_fit, maxaxleload_best_fit, maxwidth_best_fit.
    """
    blocked: Set[EdgeKey] = set()
    for u, v, k, data in G.edges(keys=True, data=True):
        mh = data.get("maxheight_best_fit")
        if mh is None:
            mh = data.get("maxheight")
        mh_limit = _parse_limit(mh)
        if mh_limit is not None and vehicle.height > mh_limit:
            blocked.add((u, v, k))
            continue

        mw = data.get("maxweight_best_fit")
        if mw is None:
            mw = data.get("maxweight")
        mw_limit = _parse_limit(mw)
        if mw is not None and hasattr(vehicle, "weight_t"):
            if mw_limit is not None and vehicle.weight_t > mw_limit:
                blocked.add((u, v, k))
                continue

        axle = data.get("maxaxleload_best_fit")
        if axle is None:
            axle = data.get("maxaxleload")
        axle_limit = _parse_limit(axle)
        if axle is not None and hasattr(vehicle, "axle_load"):
            if axle_limit is not None and vehicle.axle_load > axle_limit:
                blocked.add((u, v, k))
                continue

        mxw = data.get("maxwidth_best_fit")
        if mxw is None:
            mxw = data.get("maxwidth")
        mxw_limit = _parse_limit(mxw)
        if mxw_limit is not None and vehicle.width > mxw_limit:
            blocked.add((u, v, k))

    return blocked


def _add_virtual_split(
    G: nx.MultiDiGraph,
    lat: float,
    lon: float,
    virtual_id: int,
    uvk: EdgeKey,
) -> None:
    """
    Mutate ``G``: split edge ``uvk`` at projection of (lat, lon) → ``virtual_id``.
    OSMnx convention: node x=lon, y=lat.
    """
    u, v, key = uvk
    edge_data = dict(G.edges[u, v, key])
    geom = edge_data.get("geometry")
    if geom is None:
        xu, yu = _node_xy(G, u)
        xv, yv = _node_xy(G, v)
        geom = LineString([(xu, yu), (xv, yv)])

    point = Point(lon, lat)
    proj_dist = geom.project(point)
    proj_pt = geom.interpolate(proj_dist)
    total_len = geom.length
    ratio = proj_dist / total_len if total_len > 0 else 0.5
    ratio = max(0.001, min(0.999, ratio))

    geom1 = substring(geom, 0, proj_dist)
    geom2 = substring(geom, proj_dist, total_len)

    G.add_node(virtual_id, x=proj_pt.x, y=proj_pt.y, virtual=True)

    orig_length = edge_data.get("length", 0) or 0
    orig_time = edge_data.get("time_sec", 0) or 0

    length1 = orig_length * ratio
    length2 = orig_length * (1 - ratio)
    time1 = orig_time * ratio
    time2 = orig_time * (1 - ratio)

    def make_attrs(base: Dict[str, Any], length: float, tsec: float, g) -> Dict[str, Any]:
        a = dict(base)
        a["length"] = length
        a["time_sec"] = tsec
        a["weight"] = tsec
        a["geometry"] = g
        return a

    G.add_edge(u, virtual_id, 0, **make_attrs(edge_data, length1, time1, geom1))
    G.add_edge(virtual_id, v, 0, **make_attrs(edge_data, length2, time2, geom2))

    if G.has_edge(v, u):
        rev_key = min(G[v][u].keys())
        rev_data = dict(G.edges[v, u, rev_key])
        rev_time = rev_data.get("time_sec", 0) or 0
        G.add_edge(
            v,
            virtual_id,
            0,
            **make_attrs(rev_data, length2, rev_time * (1 - ratio), geom2),
        )
        G.add_edge(
            virtual_id,
            u,
            0,
            **make_attrs(rev_data, length1, rev_time * ratio, geom1),
        )

    G.remove_edge(u, v, key)
    if G.has_edge(v, u, key):
        try:
            G.remove_edge(v, u, key)
        except Exception:
            pass


def prepare_graph(
    G: nx.MultiDiGraph,
    start_lat: float,
    start_lon: float,
    end_lat: float,
    end_lon: float,
) -> Tuple[nx.MultiDiGraph, int, int]:
    """
    One ``G.copy()`` + two in-place splits (previously two full copies — very slow).

    If start/end snap to the same directed edge, re-query nearest edge after the first split.
    """
    e_start = nearest_edge(G, start_lon, start_lat)
    e_end = nearest_edge(G, end_lon, end_lat)
    G_work = G.copy()
    _add_virtual_split(G_work, start_lat, start_lon, -1, e_start)
    if e_start == e_end:
        e_end = nearest_edge(G_work, end_lon, end_lat)
    _add_virtual_split(G_work, end_lat, end_lon, -2, e_end)
    return G_work, -1, -2


def dijkstra_turn_constraints(
    G: nx.MultiDiGraph,
    source: Any,
    target: Any,
    *,
    blocked_turns: Optional[Set[Tuple[Any, Any, Any]]] = None,
    blocked_edges: Optional[Set[EdgeKey]] = None,
    penalty_edges: Optional[Dict[EdgeKey, float]] = None,
    use_signals: bool = False,
    use_priority: bool = False,
    signal_penalty: float = 15.0,
) -> Tuple[Optional[list], float, int]:
    """
    Notebook Dijkstra: pop (cost, u, came_from), relax outgoing with best parallel edge,
    skip blocked_edges and blocked turns (came_from, u, v).
    """
    blocked_turns = blocked_turns or set()
    blocked_edges = blocked_edges or set()
    penalty_edges = penalty_edges or {}

    priority_factor = {1: 1.0, 2: 1.1, 3: 1.3, 4: 1.5, 5: 1.8}

    dist: Dict[Any, float] = {source: 0.0}
    prev: Dict[Any, Any] = {source: None}
    visited: Set[Any] = set()
    heap: list = [(0.0, source, None)]

    while heap:
        cost, u, came_from = heapq.heappop(heap)

        if u in visited:
            continue
        visited.add(u)

        if u == target:
            break

        for v in G.successors(u):
            best_edge_cost: Optional[float] = None
            if v not in G[u]:
                continue
            for k, edata in G[u][v].items():
                if (u, v, k) in blocked_edges:
                    continue

                base = float(edata.get("time_sec", 0) or 0)

                if use_priority:
                    pr = int(edata.get("priority", 1))
                    base *= priority_factor.get(pr, 1.0)

                if use_signals and edata.get("has_signal_at_end", False):
                    base += signal_penalty
                base += float(penalty_edges.get((u, v, k), 0.0) or 0.0)

                if best_edge_cost is None or base < best_edge_cost:
                    best_edge_cost = base

            if best_edge_cost is None:
                continue

            if came_from is not None:
                if (came_from, u, v) in blocked_turns:
                    continue

            new_cost = cost + best_edge_cost

            if new_cost < dist.get(v, float("inf")):
                dist[v] = new_cost
                prev[v] = u
                heapq.heappush(heap, (new_cost, v, u))

    if target not in dist:
        return None, float("inf"), len(visited)

    path = []
    node: Any = target
    while node is not None:
        path.append(node)
        node = prev[node]
    path.reverse()

    return path, float(dist[target]), len(visited)


# Notebook A*: admissible h = dist_m / MAX_SPEED_MS (130 km/h upper bound).
ASTAR_MAX_SPEED_MS = 130.0 / 3.6


def _astar_heuristic(G: nx.MultiDiGraph, u: Any, target: Any) -> float:
    """
    Admissible heuristic: straight-line distance (m) / max speed (m/s).
    Euclidean in (lon, lat) with scale from notebook (111_320 m/°, cos(lat)).
    """
    if u == target:
        return 0.0
    ux = float(G.nodes[u].get("x", 0))
    uy = float(G.nodes[u].get("y", 0))
    tx = float(G.nodes[target].get("x", 0))
    ty = float(G.nodes[target].get("y", 0))
    lat_rad = math.radians((uy + ty) / 2)
    dy = (uy - ty) * 111_320.0
    dx = (ux - tx) * 111_320.0 * math.cos(lat_rad)
    dist_m = math.hypot(dx, dy)
    return dist_m / ASTAR_MAX_SPEED_MS


def astar_turn_constraints(
    G: nx.MultiDiGraph,
    source: Any,
    target: Any,
    *,
    blocked_turns: Optional[Set[Tuple[Any, Any, Any]]] = None,
    blocked_edges: Optional[Set[EdgeKey]] = None,
    penalty_edges: Optional[Dict[EdgeKey, float]] = None,
    use_signals: bool = False,
    use_priority: bool = False,
    signal_penalty: float = 15.0,
) -> Tuple[Optional[list], float, int]:
    """
    A* with same turn/edge rules as ``dijkstra_turn_constraints``.
    Uses g_score / f_score, heap (f, g, u, came_from), ``visited`` on pop.
    """
    blocked_turns = blocked_turns or set()
    blocked_edges = blocked_edges or set()
    penalty_edges = penalty_edges or {}
    priority_factor = {1: 1.0, 2: 1.1, 3: 1.3, 4: 1.5, 5: 1.8}

    g_score: Dict[Any, float] = {source: 0.0}
    f_score: Dict[Any, float] = {source: _astar_heuristic(G, source, target)}
    prev: Dict[Any, Any] = {source: None}
    visited: Set[Any] = set()
    heap: list = [(f_score[source], 0.0, source, None)]

    while heap:
        f, g, u, came_from = heapq.heappop(heap)

        if u in visited:
            continue
        visited.add(u)

        if u == target:
            break

        for v in G.successors(u):
            best_edge_cost: Optional[float] = None
            if v not in G[u]:
                continue
            for k, edata in G[u][v].items():
                if (u, v, k) in blocked_edges:
                    continue
                base = float(edata.get("time_sec", 0) or 0)
                if use_priority:
                    pr = int(edata.get("priority", 1))
                    base *= priority_factor.get(pr, 1.0)
                if use_signals and edata.get("has_signal_at_end", False):
                    base += signal_penalty
                base += float(penalty_edges.get((u, v, k), 0.0) or 0.0)
                if best_edge_cost is None or base < best_edge_cost:
                    best_edge_cost = base

            if best_edge_cost is None:
                continue

            if came_from is not None:
                if (came_from, u, v) in blocked_turns:
                    continue

            new_g = g + best_edge_cost

            if new_g < g_score.get(v, float("inf")):
                g_score[v] = new_g
                f_score[v] = new_g + _astar_heuristic(G, v, target)
                prev[v] = u
                heapq.heappush(heap, (f_score[v], new_g, v, u))

    if target not in g_score:
        return None, float("inf"), len(visited)

    path: list = []
    node: Any = target
    while node is not None:
        path.append(node)
        node = prev[node]
    path.reverse()
    return path, float(g_score[target]), len(visited)


def route_shortest(
    G: nx.MultiDiGraph,
    turn_data: Dict[Tuple[Any, Any, Any], Dict[str, Any]],
    vehicle: VehicleParams,
    start_lat: float,
    start_lon: float,
    end_lat: float,
    end_lon: float,
    vehicle_api: Dict[str, Any],
    *,
    use_astar: bool = False,
) -> Dict[str, Any]:
    """
    Virtual snap → edge filter on expanded graph → turn filter → shortest path.
    Edge filter runs on ``G_r`` so split segments inherit OSM limits.
    """
    t0 = time_module.perf_counter()
    G_r, source, target = prepare_graph(G, start_lat, start_lon, end_lat, end_lon)
    blocked_turns = apply_vehicle_filter(turn_data, vehicle)
    blocked_edges = apply_edge_filter(G_r, vehicle)
    penalty_edges: Dict[EdgeKey, float] = {}

    use_signals = bool(vehicle_api.get("use_signals", False))
    use_priority = bool(vehicle_api.get("use_priority", False))
    sig_pen = float(vehicle_api.get("signal_penalty", 15.0) or 15.0)
    use_traffic = bool(vehicle_api.get("use_traffic", False))

    traffic_info: Optional[Dict[str, Any]] = None
    if use_traffic:
        api_key = os.environ.get("TOMTOM_API_KEY", "").strip()
        if api_key:
            bbox = str(vehicle_api.get("traffic_bbox", LVIV_BBOX_STR) or LVIV_BBOX_STR)
            lviv_poly = None
            raw_boundary = vehicle_api.get("traffic_boundary_coords")
            if isinstance(raw_boundary, list) and len(raw_boundary) >= 3:
                try:
                    lviv_poly = Polygon(raw_boundary)
                except Exception:
                    lviv_poly = None

            incidents = fetch_tomtom_incidents(bbox, api_key, lviv_poly=lviv_poly)
            tt_blocked, tt_penalty, tt_stats = incidents_to_constraints(G_r, incidents)
            blocked_edges |= tt_blocked
            penalty_edges = tt_penalty
            traffic_info = tt_stats
        else:
            print("[Traffic] TOMTOM_API_KEY missing; traffic penalties disabled")

    if use_astar:
        path, cost, n_vis = astar_turn_constraints(
            G_r,
            source,
            target,
            blocked_turns=blocked_turns,
            blocked_edges=blocked_edges,
            penalty_edges=penalty_edges,
            use_signals=use_signals,
            use_priority=use_priority,
            signal_penalty=sig_pen,
        )
        algo_label = "astar_lviv_turns"
    else:
        path, cost, n_vis = dijkstra_turn_constraints(
            G_r,
            source,
            target,
            blocked_turns=blocked_turns,
            blocked_edges=blocked_edges,
            penalty_edges=penalty_edges,
            use_signals=use_signals,
            use_priority=use_priority,
            signal_penalty=sig_pen,
        )
        algo_label = "dijkstra_lviv_turns"

    if path is None:
        raise nx.NetworkXNoPath("No path")

    coords = path_to_coords_multidigraph(G_r, path)
    total_dist = compute_path_length_m(G_r, path)
    elapsed_ms = (time_module.perf_counter() - t0) * 1000

    sx, sy = _node_xy(G_r, source)
    ex, ey = _node_xy(G_r, target)

    return {
        "path": path,
        "coords": coords,
        "total_time_sec": cost,
        "total_dist_m": total_dist,
        "nodes_explored": n_vis,
        "elapsed_ms": elapsed_ms,
        "algorithm": algo_label,
        "start_node": [sx, sy],
        "end_node": [ex, ey],
        "traffic_info": traffic_info,
    }


def _cheapest_edge_data(G: nx.MultiDiGraph, u: Any, v: Any) -> Optional[Dict[str, Any]]:
    ed = G.get_edge_data(u, v)
    if not ed:
        return None
    best_k = None
    best_t = float("inf")
    for k, data in ed.items():
        t = float(data.get("time_sec", 0) or 0)
        if t < best_t:
            best_t = t
            best_k = k
    return ed[best_k] if best_k is not None else None


def compute_path_length_m(G: nx.MultiDiGraph, path: list) -> float:
    total = 0.0
    for i in range(len(path) - 1):
        u, v = path[i], path[i + 1]
        data = _cheapest_edge_data(G, u, v)
        if data:
            total += float(data.get("length", 0) or 0)
    return total


def _densify_polyline_xy(
    pts: list,
    *,
    max_step_m: float = 30.0,
) -> list:
    """Insert points along straight segments so map lines do not look like long chords."""
    if len(pts) < 2 or max_step_m <= 0:
        return pts

    from app.algorithms.utils import haversine_m

    out = [pts[0]]
    for i in range(len(pts) - 1):
        x0, y0 = float(pts[i][0]), float(pts[i][1])
        x1, y1 = float(pts[i + 1][0]), float(pts[i + 1][1])
        dist_m = haversine_m(x0, y0, x1, y1)
        if dist_m <= max_step_m:
            out.append((x1, y1))
            continue
        steps = max(1, int(math.ceil(dist_m / max_step_m)))
        for s in range(1, steps + 1):
            t = s / steps
            out.append((x0 + t * (x1 - x0), y0 + t * (y1 - y0)))
    return out


def path_to_coords_multidigraph(G: nx.MultiDiGraph, path: list) -> list:
    """
    Build LineString from edge geometries. Parallel edges: same as routing (min ``time_sec``).
    Orients each segment in travel direction u→v (avoids backtracking loops when OSM
    geometry is stored reversed). Dedupes consecutive identical points; rounds to 7 decimals.
    """
    if len(path) < 2:
        u = path[0]
        x, y = _node_xy(G, u)
        return [[round(float(x), 7), round(float(y), 7)]]

    coords: list = []
    last_point: Optional[Tuple[float, float]] = None

    for i in range(len(path) - 1):
        u, v = path[i], path[i + 1]
        if not G.has_edge(u, v):
            continue

        ed = G.get_edge_data(u, v)
        if not ed:
            continue

        best_k = min(ed.keys(), key=lambda k: float(ed[k].get("time_sec", 1e18)))
        data = ed[best_k]
        geom = data.get("geometry")
        xu, yu = _node_xy(G, u)
        xv, yv = _node_xy(G, v)

        if geom is not None:
            pts = list(geom.coords)
            if len(pts) >= 2:
                if last_point is not None:
                    dist_start = (pts[0][0] - last_point[0]) ** 2 + (
                        pts[0][1] - last_point[1]
                    ) ** 2
                    dist_end = (pts[-1][0] - last_point[0]) ** 2 + (
                        pts[-1][1] - last_point[1]
                    ) ** 2
                    if dist_end < dist_start:
                        pts = pts[::-1]
                else:
                    d_fwd = (pts[0][0] - xu) ** 2 + (pts[0][1] - yu) ** 2 + (
                        pts[-1][0] - xv
                    ) ** 2 + (pts[-1][1] - yv) ** 2
                    d_bwd = (pts[-1][0] - xu) ** 2 + (pts[-1][1] - yu) ** 2 + (
                        pts[0][0] - xv
                    ) ** 2 + (pts[0][1] - yv) ** 2
                    if d_bwd < d_fwd:
                        pts = pts[::-1]
        else:
            pts = [(xu, yu), (xv, yv)]
            pts = _densify_polyline_xy(pts, max_step_m=30.0)
            if last_point is not None:
                dist_start = (pts[0][0] - last_point[0]) ** 2 + (
                    pts[0][1] - last_point[1]
                ) ** 2
                dist_end = (pts[-1][0] - last_point[0]) ** 2 + (
                    pts[-1][1] - last_point[1]
                ) ** 2
                if dist_end < dist_start:
                    pts = pts[::-1]

        new_pts = pts if i == 0 else pts[1:]
        for p in new_pts:
            point = [round(float(p[0]), 7), round(float(p[1]), 7)]
            if coords and coords[-1] == point:
                continue
            coords.append(point)
            last_point = (float(p[0]), float(p[1]))

    if coords:
        return coords
    x0, y0 = _node_xy(G, path[0])
    return [[round(float(x0), 7), round(float(y0), 7)]]
