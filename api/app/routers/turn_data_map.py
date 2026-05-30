"""
Map GeoJSON for turn restrictions sourced from ``turn_data.pkl`` and ``via`` node coordinates.

- ``GET /turn-data/pdr`` — regulatory blocks only (``pdr_blocked``).
- ``POST /turn-data/geometry`` — geometric blocks for the requested vehicle
  (``vehicle.R_min > R_needed``), excluding entries already marked ``pdr_blocked``.
"""
from __future__ import annotations

from typing import Any, Dict, List, Optional, Tuple

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.graph_loader import get_graph, get_turn_data
from app.algorithms.vehicle_params import vehicle_params_from_api

router = APIRouter()

# Default viewport bounds; matches frontend ``LVIV_BOUNDS``: [minLon, minLat, maxLon, maxLat].
DEFAULT_BBOX = [23.9, 49.74, 24.16, 49.95]


def _node_lonlat(G: Any, node: Any) -> Tuple[float, float]:
    d = G.nodes[node]
    return float(d["x"]), float(d["y"])


def _in_bbox(lon: float, lat: float, bbox: List[float]) -> bool:
    min_lon, min_lat, max_lon, max_lat = bbox
    return min_lon <= lon <= max_lon and min_lat <= lat <= max_lat


@router.get("/turn-data/pdr")
def turn_data_pdr_geojson() -> dict:
    G = get_graph()
    td = get_turn_data()
    if G is None or not td:
        return {"type": "FeatureCollection", "features": []}

    features: List[dict] = []
    for (u, via, v), d in td.items():
        if not d.get("pdr_blocked"):
            continue
        if via not in G.nodes:
            continue
        lon, lat = _node_lonlat(G, via)
        pdr_type = d.get("pdr_type")
        features.append(
            {
                "type": "Feature",
                "geometry": {"type": "Point", "coordinates": [lon, lat]},
                "properties": {
                    "kind": "pdr",
                    "pdr_type": "" if pdr_type is None else str(pdr_type),
                    "pdr_only": bool(d.get("pdr_only", False)),
                    "angle": d.get("angle"),
                },
            }
        )
    return {"type": "FeatureCollection", "features": features}


class TurnGeometryBody(BaseModel):
    vehicle: dict = Field(default_factory=dict)
    bbox: Optional[List[float]] = None  # [minLon, minLat, maxLon, maxLat]


@router.post("/turn-data/geometry")
def turn_data_geometry_geojson(body: TurnGeometryBody) -> dict:
    G = get_graph()
    td = get_turn_data()
    if G is None or not td:
        return {"type": "FeatureCollection", "features": []}

    try:
        vehicle = vehicle_params_from_api(body.vehicle)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e

    bbox = body.bbox if body.bbox and len(body.bbox) == 4 else DEFAULT_BBOX
    r_min = float(vehicle.R_min)

    # One feature per via node: keep the strictest turn requirement (minimum R_needed).
    per_via: Dict[Any, Dict[str, Any]] = {}
    for (u, via, v), d in td.items():
        if d.get("pdr_blocked"):
            continue
        r = d.get("R_needed")
        if r is None:
            continue
        try:
            r_f = float(r)
        except (TypeError, ValueError):
            continue
        if r_f <= 0 or r_min <= r_f:
            continue
        if via not in G.nodes:
            continue
        lon, lat = _node_lonlat(G, via)
        if not _in_bbox(lon, lat, bbox):
            continue
        prev = per_via.get(via)
        if prev is None or r_f < float(prev["R_needed"]):
            per_via[via] = {
                "lon": lon,
                "lat": lat,
                "R_needed": r_f,
                "angle": d.get("angle"),
                "u": u,
                "via": via,
                "v": v,
            }

    features: List[dict] = []
    for _, row in per_via.items():
        features.append(
            {
                "type": "Feature",
                "geometry": {
                    "type": "Point",
                    "coordinates": [row["lon"], row["lat"]],
                },
                "properties": {
                    "kind": "geometry",
                    "R_needed": float(row["R_needed"]),
                    "R_min": r_min,
                    "R_min_source": str(vehicle.R_min_source),
                    "angle": row.get("angle"),
                },
            }
        )
    return {"type": "FeatureCollection", "features": features}
