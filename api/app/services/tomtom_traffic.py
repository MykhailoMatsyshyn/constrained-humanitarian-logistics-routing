"""
TomTom traffic integration for local graph routing.

Stages:
1) Incidents API v5: discover current incidents in Lviv bbox.
2) Flow Segment API v4: enrich penalty incidents with real speed penalty.
3) Map incidents to graph edges: blocked edges + per-edge time penalties.
"""
from __future__ import annotations

import time as time_module
from collections import Counter
from typing import Any, Dict, List, Optional, Set, Tuple

import networkx as nx
import requests
from shapely.geometry import LineString, Point
from shapely.geometry.base import BaseGeometry
from shapely.ops import unary_union

EdgeKey = Tuple[Any, Any, Any]

LVIV_BBOX_STR = "23.9,49.74,24.16,49.95"

CATEGORY_NAMES = {
    0: "Unknown",
    1: "Accident",
    2: "Fog",
    3: "Dangerous conditions",
    4: "Rain",
    5: "Ice",
    6: "Jam",
    7: "Lane closed",
    8: "Road closed",
    9: "Road works",
    10: "Wind",
    11: "Flooding",
    14: "Broken down vehicle",
}

BLOCKING_CATEGORIES = {8}
PENALTY_CATEGORIES = {1, 6, 7, 9, 14}

# Verified major roads where nearby incident buffers should not fully block travel.
NEVER_BLOCK_WAY_IDS = {
    843861376,
    800480083,
    800480086,
}


def _incident_to_geometry(inc: Dict[str, Any]) -> Optional[BaseGeometry]:
    geom_data = inc.get("geometry", {}) or {}
    coords = geom_data.get("coordinates", [])
    if not coords:
        return None
    try:
        gtype = geom_data.get("type")
        if gtype == "LineString":
            return LineString(coords)
        if gtype == "Point":
            return Point(coords)
    except Exception:
        return None
    return None


def _incident_in_lviv(inc: Dict[str, Any], lviv_poly: Optional[BaseGeometry]) -> bool:
    if lviv_poly is None:
        return True
    geom = _incident_to_geometry(inc)
    if geom is None:
        return False
    try:
        return bool(lviv_poly.intersects(geom))
    except Exception:
        return False


def _incident_centroid_lat_lon(inc: Dict[str, Any]) -> Tuple[Optional[float], Optional[float]]:
    geom = _incident_to_geometry(inc)
    if geom is None:
        return None, None
    try:
        if isinstance(geom, Point):
            return float(geom.y), float(geom.x)
        c = geom.centroid
        return float(c.y), float(c.x)
    except Exception:
        return None, None


def fetch_flow_segment(lat: float, lon: float, api_key: str, zoom: int = 10) -> Optional[Dict[str, Any]]:
    """Fetch real-time Flow Segment Data and calculate penalty_sec."""
    url = f"https://api.tomtom.com/traffic/services/4/flowSegmentData/relative0/{zoom}/json"
    params = {"point": f"{lat},{lon}", "key": api_key}
    try:
        resp = requests.get(url, params=params, timeout=5)
        if resp.status_code != 200:
            return None
        flow = (resp.json() or {}).get("flowSegmentData", {}) or {}
        if not flow:
            return None
        ct = float(flow.get("currentTravelTime", 0) or 0)
        fft = float(flow.get("freeFlowTravelTime", 0) or 0)
        flow["penalty_sec"] = max(0.0, ct - fft)
        return flow
    except Exception:
        return None


def fetch_tomtom_incidents(
    bbox_str: str,
    api_key: str,
    lviv_poly: Optional[BaseGeometry] = None,
) -> List[Dict[str, Any]]:
    """
    Fetch incidents and enrich penalty incidents with Flow API data.
    """
    url = "https://api.tomtom.com/traffic/services/5/incidentDetails"
    params = {
        "bbox": bbox_str,
        "fields": "{incidents{type,geometry{type,coordinates},properties{iconCategory,delay}}}",
        "language": "en-GB",
        "categoryFilter": "0,1,2,3,4,5,6,7,8,9,10,11,14",
        "timeValidityFilter": "present",
        "key": api_key,
    }
    try:
        resp = requests.get(url, params=params, timeout=10)
    except Exception:
        return []
    if resp.status_code != 200:
        print(f"[Traffic] TomTom incidents HTTP {resp.status_code}")
        return []

    all_incidents = (resp.json() or {}).get("incidents", []) or []
    incidents = [inc for inc in all_incidents if _incident_in_lviv(inc, lviv_poly)]
    if not incidents:
        return []

    cats = Counter(inc.get("properties", {}).get("iconCategory", -1) for inc in incidents)
    top = ", ".join(
        f"{cat}:{cnt}" for cat, cnt in sorted(cats.items(), key=lambda x: -x[1])[:5]
    )
    print(f"[Traffic] Incidents: {len(incidents)} ({top})")

    penalty_incidents = [
        inc
        for inc in incidents
        if inc.get("properties", {}).get("iconCategory") in PENALTY_CATEGORIES
    ]
    if not penalty_incidents:
        return incidents

    t0 = time_module.perf_counter()
    flow_ok = 0
    for inc in penalty_incidents:
        lat, lon = _incident_centroid_lat_lon(inc)
        if lat is None or lon is None:
            inc["flow"] = None
            continue
        flow = fetch_flow_segment(lat, lon, api_key)
        inc["flow"] = flow
        if flow is not None:
            flow_ok += 1
    elapsed_ms = (time_module.perf_counter() - t0) * 1000
    print(
        f"[Traffic] Flow calls: {len(penalty_incidents)}, ok: {flow_ok}, "
        f"failed: {len(penalty_incidents) - flow_ok}, {elapsed_ms:.0f} ms"
    )
    return incidents


def incidents_to_constraints(
    G: nx.MultiDiGraph,
    incidents: List[Dict[str, Any]],
    buffer_deg: float = 0.0002,
) -> Tuple[Set[EdgeKey], Dict[EdgeKey, float], Dict[str, Any]]:
    """
    Convert incidents to:
      - blocked_edges (for road closures)
      - penalty_edges seconds (for jams/accidents/works)
    """
    blocked_edges: Set[EdgeKey] = set()
    penalty_edges: Dict[EdgeKey, float] = {}

    blocking_geoms: List[BaseGeometry] = []
    penalty_geoms: List[Tuple[BaseGeometry, float, str]] = []
    n_flow_used = 0
    n_fallback_used = 0

    for inc in incidents:
        cat = inc.get("properties", {}).get("iconCategory", -1)
        delay = float(inc.get("properties", {}).get("delay", 0) or 0)
        geom = _incident_to_geometry(inc)
        if geom is None:
            continue

        buffered = geom.buffer(buffer_deg)
        if cat in BLOCKING_CATEGORIES:
            blocking_geoms.append(buffered)
            continue

        if cat not in PENALTY_CATEGORIES:
            continue

        geom_len_m = float(geom.length) * 111_320.0
        if geom_len_m < 10:
            geom_len_m = 100.0

        flow = inc.get("flow")
        if (
            isinstance(flow, dict)
            and float(flow.get("confidence", 0) or 0) >= 0.5
            and float(flow.get("penalty_sec", 0) or 0) > 0
        ):
            delay_per_m = float(flow["penalty_sec"]) / geom_len_m
            penalty_geoms.append((buffered, delay_per_m, "flow"))
            n_flow_used += 1
        elif delay > 0:
            delay_per_m = delay / geom_len_m
            penalty_geoms.append((buffered, delay_per_m, "incidents"))
            n_fallback_used += 1

    blocking_union = unary_union(blocking_geoms) if blocking_geoms else None
    n_blocked = 0
    n_penalty = 0

    for u, v, k, data in G.edges(keys=True, data=True):
        edge_geom = data.get("geometry")
        if edge_geom is None:
            edge_geom = LineString(
                [
                    (float(G.nodes[u]["x"]), float(G.nodes[u]["y"])),
                    (float(G.nodes[v]["x"]), float(G.nodes[v]["y"])),
                ]
            )

        if blocking_union is not None and edge_geom.intersects(blocking_union):
            way_id = data.get("osmid")
            if isinstance(way_id, list):
                way_id_set = set(way_id)
            elif way_id is None:
                way_id_set = set()
            else:
                way_id_set = {way_id}

            if not (way_id_set & NEVER_BLOCK_WAY_IDS):
                blocked_edges.add((u, v, k))
                n_blocked += 1
            continue

        edge_len_m = float(data.get("length", 0) or 0)
        if edge_len_m <= 0:
            edge_len_m = float(edge_geom.length) * 111_320.0

        total_penalty = 0.0
        for pen_geom, delay_per_m, _src in penalty_geoms:
            if edge_geom.intersects(pen_geom):
                total_penalty += delay_per_m * edge_len_m

        if total_penalty > 0:
            penalty_edges[(u, v, k)] = round(total_penalty, 2)
            n_penalty += 1

    penalties = list(penalty_edges.values())
    stats = {
        "total_incidents": len(incidents),
        "flow_penalty_incidents": n_flow_used,
        "fallback_penalty_incidents": n_fallback_used,
        "blocked_edges": n_blocked,
        "penalty_edges": n_penalty,
        "min_penalty_sec": min(penalties) if penalties else 0.0,
        "max_penalty_sec": max(penalties) if penalties else 0.0,
    }
    print(
        f"[Traffic] blocked_edges={n_blocked}, penalty_edges={n_penalty}, "
        f"flow={n_flow_used}, fallback={n_fallback_used}"
    )
    return blocked_edges, penalty_edges, stats
