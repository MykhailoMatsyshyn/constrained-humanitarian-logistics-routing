"""VRP matrix point index — map lat/lon to precomputed dist-matrix row/column."""

from __future__ import annotations

import json
import math
import pickle
from pathlib import Path
from typing import Any, Dict, List, Optional

from app.vrp.hubs import LVIV_HUBS
from app.vrp.snap import snap_to_node

MATRIX_DIR = Path(__file__).resolve().parents[2] / "data" / "graphs"
POINTS_JSON = MATRIX_DIR / "vrp_matrix_points.json"
ENV_META_PKL = MATRIX_DIR / "env_meta.pkl"

# Centroid vs snapped node tolerance (m)
MATCH_MAX_METERS = 250.0


def _haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6_371_000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = (
        math.sin(dlat / 2) ** 2
        + math.cos(p1) * math.cos(p2) * math.sin(dlon / 2) ** 2
    )
    return 2 * r * math.asin(math.sqrt(a))


def _load_points_from_env_meta(path: Path) -> Optional[List[Dict[str, Any]]]:
    if not path.exists():
        return None
    try:
        with path.open("rb") as f:
            meta = pickle.load(f)
    except Exception:
        return None
    all_points = meta.get("ALL_POINTS")
    if not isinstance(all_points, list) or len(all_points) < 5:
        return None
    out: List[Dict[str, Any]] = []
    for i, pt in enumerate(all_points):
        lat = pt.get("lat")
        lon = pt.get("lon")
        if lat is None or lon is None:
            return None
        out.append(
            {
                "index": i,
                "kind": "hub" if i < 4 else "hospital",
                "lat": float(lat),
                "lon": float(lon),
                "name": pt.get("name"),
            }
        )
    return out


def _load_points_from_json(path: Path) -> Optional[List[Dict[str, Any]]]:
    if not path.exists():
        return None
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return None
    points = raw.get("points") if isinstance(raw, dict) else raw
    if not isinstance(points, list) or len(points) < 5:
        return None
    out: List[Dict[str, Any]] = []
    for pt in points:
        if not isinstance(pt, dict):
            return None
        idx = pt.get("index")
        lat = pt.get("lat")
        lon = pt.get("lon")
        if idx is None or lat is None or lon is None:
            return None
        out.append(
            {
                "index": int(idx),
                "kind": pt.get("kind") or ("hub" if int(idx) < 4 else "hospital"),
                "lat": float(lat),
                "lon": float(lon),
                "name": pt.get("name"),
            }
        )
    return out


def load_matrix_points() -> Optional[List[Dict[str, Any]]]:
    """Canonical ALL_POINTS (same order as dist_matrix_*.pkl)."""
    return _load_points_from_env_meta(ENV_META_PKL) or _load_points_from_json(POINTS_JSON)


def match_hospitals_to_matrix_indices(
    hospitals: List[Dict[str, Any]],
    points: List[Dict[str, Any]],
) -> Optional[Dict[str, int]]:
    """Map hospital id → matrix index (unique, nearest lat/lon)."""
    hosp_points = [p for p in points if int(p["index"]) >= 4]
    if not hosp_points:
        return None

    used: set[int] = set()
    mapping: Dict[str, int] = {}

    for h in sorted(hospitals, key=lambda x: x["id"]):
        best_idx: Optional[int] = None
        best_dist = float("inf")
        for p in hosp_points:
            idx = int(p["index"])
            if idx in used:
                continue
            d = _haversine_m(h["lat"], h["lon"], p["lat"], p["lon"])
            if d < best_dist:
                best_dist = d
                best_idx = idx
        if best_idx is None or best_dist > MATCH_MAX_METERS:
            return None
        used.add(best_idx)
        mapping[h["id"]] = best_idx

    return mapping


def build_node_index_map(
    G: Any,
    fleet: List[Dict[str, Any]],
    hospitals: List[Dict[str, Any]],
    points: List[Dict[str, Any]],
) -> Optional[Dict[Any, int]]:
    """Graph node → matrix index for hubs + matched hospitals."""
    node_to_idx: Dict[Any, int] = {}

    for i, hub in enumerate(LVIV_HUBS):
        node_to_idx[snap_to_node(G, hub["lat"], hub["lon"])] = i

    hosp_map = match_hospitals_to_matrix_indices(hospitals, points)
    if hosp_map is None:
        return None

    for h in hospitals:
        idx = hosp_map.get(h["id"])
        if idx is None:
            return None
        node = h.get("node") or snap_to_node(G, h["lat"], h["lon"])
        node_to_idx[node] = idx

    for f in fleet:
        if f.get("hub_id") not in {h["id"] for h in LVIV_HUBS}:
            return None

    return node_to_idx
