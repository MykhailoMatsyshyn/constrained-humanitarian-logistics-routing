"""
Helpers for graph-based routing (Dijkstra, A*).
Graph nodes are (lon, lat) tuples; edges have time_sec, length, optionally geometry (LineString).
"""
import math
import re
from typing import Any, Dict, Optional


_NUM_RE = re.compile(r"-?\d+(?:[.,]\d+)?")


def haversine_m(lon1: float, lat1: float, lon2: float, lat2: float) -> float:
    r = 6_371_000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(min(1.0, math.sqrt(a)))


def pick_edge_dict(G: Any, u: Any, v: Any) -> Optional[Dict[str, Any]]:
    """Single-edge attrs, or cheapest parallel edge by ``time_sec`` on MultiGraphs."""
    ed = G.get_edge_data(u, v)
    if not ed:
        return None
    sample = next(iter(ed.values()))
    if isinstance(sample, dict):
        return min(
            ed.values(),
            key=lambda d: float(d.get("time_sec", 1e18)),
        )
    return ed  # type: ignore[return-value]


def find_nearest_node(G, lat: float, lon: float):
    """
    Returns the graph node closest to (lat, lon).
    Supports tuple nodes (lon, lat) or OSM-style nodes with x=lon, y=lat.
    """
    best_node = None
    best_dist = float("inf")
    for node in G.nodes():
        if isinstance(node, tuple) and len(node) >= 2:
            nx_, ny_ = float(node[0]), float(node[1])
        else:
            d = G.nodes[node]
            nx_, ny_ = float(d["x"]), float(d["y"])
        dist = (nx_ - lon) ** 2 + (ny_ - lat) ** 2
        if dist < best_dist:
            best_dist = dist
            best_node = node
    return best_node


def path_to_coords_geojson(path):
    """Converts list of graph nodes to list of [lon, lat] for GeoJSON LineString."""
    return [[node[0], node[1]] for node in path]


def path_to_coords_geojson_with_geometry(G, path):
    """
    Builds the route polyline from edge geometry when available; otherwise uses node segments.
    Returns a list of [lon, lat] coordinates suitable for a GeoJSON LineString.
    """
    if not path or len(path) < 2:
        return path_to_coords_geojson(path)

    coords = []
    for i in range(len(path) - 1):
        u, v = path[i], path[i + 1]
        data = pick_edge_dict(G, u, v)
        if data and "geometry" in data:
            geom = data["geometry"]
            try:
                pts = list(geom.coords)
            except (AttributeError, TypeError):
                pts = []
            if pts:
                if i == 0:
                    coords.extend([[float(p[0]), float(p[1])] for p in pts])
                else:
                    coords.extend([[float(p[0]), float(p[1])] for p in pts[1:]])
                continue
        # No geometry: use segment u -> v
        if i == 0:
            coords.append([float(u[0]), float(u[1])])
        coords.append([float(v[0]), float(v[1])])

    return coords if coords else path_to_coords_geojson(path)


def compute_path_metrics(G, path):
    """Computes total time (sec) and distance (m) for a path through the graph."""
    total_time = 0.0
    total_dist = 0.0
    for i in range(len(path) - 1):
        u, v = path[i], path[i + 1]
        best = pick_edge_dict(G, u, v)
        if best:
            total_time += float(best.get("time_sec", 0) or 0)
            total_dist += float(best.get("length", 0) or 0)
    return total_time, total_dist


def as_float(value: Any, default: Optional[float] = None) -> Optional[float]:
    if value is None:
        return default
    if isinstance(value, (int, float)):
        return float(value)
    if isinstance(value, list) and value:
        return as_float(value[0], default=default)
    if isinstance(value, str):
        m = _NUM_RE.search(value.strip())
        if m:
            try:
                return float(m.group(0).replace(",", "."))
            except ValueError:
                return default
    return default


def vehicle_total_weight_t(vehicle_params: Dict[str, Any]) -> float:
    # Either explicit split or a single total mass.
    vehicle_weight = as_float(vehicle_params.get("vehicle_weight_t"), default=0.0) or 0.0
    cargo_weight = as_float(vehicle_params.get("cargo_weight_t"), default=0.0) or 0.0
    if vehicle_weight > 0.0 or cargo_weight > 0.0:
        return vehicle_weight + cargo_weight
    return as_float(vehicle_params.get("weight", vehicle_params.get("mass")), default=0.0) or 0.0


def edge_passable(data: Dict[str, Any], vehicle_params: Dict[str, Any]) -> bool:
    if not vehicle_params:
        return True

    total_weight_t = vehicle_total_weight_t(vehicle_params)
    max_weight = as_float(data.get("maxweight_best_fit"))
    if max_weight is None:
        max_weight = as_float(data.get("maxweight"))
    if max_weight is not None and total_weight_t > 0 and total_weight_t > max_weight:
        return False

    vehicle_h = as_float(vehicle_params.get("height", vehicle_params.get("height_m")), default=0.0) or 0.0
    max_h = as_float(data.get("maxheight_best_fit"))
    if max_h is None:
        max_h = as_float(data.get("maxheight"))
    if max_h is not None and vehicle_h > 0 and vehicle_h > max_h:
        return False

    vehicle_w = as_float(vehicle_params.get("width", vehicle_params.get("width_m")), default=0.0) or 0.0
    max_w = as_float(data.get("maxwidth_best_fit"))
    if max_w is None:
        max_w = as_float(data.get("maxwidth"))
    if max_w is not None and vehicle_w > 0 and vehicle_w > max_w:
        return False

    max_axle = as_float(data.get("maxaxleload_best_fit"))
    if max_axle is None:
        max_axle = as_float(data.get("maxaxleload"))
    axle_t = as_float(vehicle_params.get("axle_load_t"))
    if max_axle is not None and axle_t is not None and axle_t > 0 and axle_t > max_axle:
        return False

    return True


def custom_weight_fn(_u: Any, _v: Any, data: Dict[str, Any], vehicle_params: Dict[str, Any]) -> float:
    """
    Dynamic edge weight with vehicle constraints and optional signal/priority penalties.
    """
    if not edge_passable(data, vehicle_params):
        return float("inf")

    use_signals = bool(vehicle_params.get("use_signals", False))
    use_priority = bool(vehicle_params.get("use_priority", False))

    t = as_float(data.get("time_sec"), default=1.0) or 1.0
    if use_signals and data.get("has_signal_at_end"):
        t += 30.0

    if use_priority:
        # priority 5 best -> lower multiplier, priority 1 worst -> higher multiplier
        p = as_float(data.get("priority"), default=3.0) or 3.0
        t *= 1.0 + (3.0 - p) * 0.1

    return max(t, 0.001)
