"""
Static data endpoint: turn restrictions from OSM relations export.
"""
import json
from pathlib import Path
from typing import Any, List

from fastapi import APIRouter
from pydantic import BaseModel

from app.graph_loader import get_graph

router = APIRouter()

_DATA_PATH = Path(__file__).resolve().parent.parent.parent / "data" / "turn_restrictions.json"
_cache: List[dict[str, Any]] | None = None
_way_geom_cache: dict[int, list[list[float]]] | None = None


class TurnRestrictionItem(BaseModel):
    lat: float
    lon: float
    restriction: str
    label: str
    from_way_geometry: list[list[float]] | None = None
    to_way_geometry: list[list[float]] | None = None


def _iter_osmid_values(osmid_value: Any) -> list[int]:
    if osmid_value is None:
        return []
    if isinstance(osmid_value, list):
        out: list[int] = []
        for item in osmid_value:
            try:
                out.append(int(item))
            except (TypeError, ValueError):
                continue
        return out
    try:
        return [int(osmid_value)]
    except (TypeError, ValueError):
        return []


def _restriction_label(restriction: str) -> str:
    r = (restriction or "").lower()
    if r.startswith("no_left"):
        return "Left turn prohibited"
    if r.startswith("no_right"):
        return "Right turn prohibited"
    if r.startswith("no_straight"):
        return "Straight-through prohibited"
    if r.startswith("no_u"):
        return "U-turn prohibited"
    if r.startswith("only_left"):
        return "Left turn only"
    if r.startswith("only_right"):
        return "Right turn only"
    if r.startswith("only_straight"):
        return "Straight-through only"
    return "Turn restriction"


def _build_way_geometry_cache() -> dict[int, list[list[float]]]:
    G = get_graph()
    if G is None:
        return {}

    way_geom: dict[int, list[list[float]]] = {}
    for u, v, data in G.edges(data=True):
        geom_coords: list[list[float]] = []
        geom = data.get("geometry")
        if geom is not None:
            try:
                geom_coords = [[float(x), float(y)] for x, y in list(geom.coords)]
            except Exception:
                geom_coords = []
        if not geom_coords:
            geom_coords = [[float(u[0]), float(u[1])], [float(v[0]), float(v[1])]]

        for oid in _iter_osmid_values(data.get("osmid")):
            # Keep first seen geometry for stability and memory usage.
            if oid not in way_geom:
                way_geom[oid] = geom_coords
    return way_geom


def _load() -> List[dict[str, Any]]:
    global _cache, _way_geom_cache
    if _cache is None:
        with open(_DATA_PATH, "r", encoding="utf-8") as f:
            raw = json.load(f)

        if _way_geom_cache is None:
            _way_geom_cache = _build_way_geometry_cache()

        enriched: list[dict[str, Any]] = []
        for row in raw:
            restriction = str(row.get("restriction", ""))
            try:
                from_way = int(row.get("from_way"))
            except (TypeError, ValueError):
                from_way = None
            try:
                to_way = int(row.get("to_way"))
            except (TypeError, ValueError):
                to_way = None

            enriched.append(
                {
                    "lat": float(row.get("lat")),
                    "lon": float(row.get("lon")),
                    "restriction": restriction,
                    "label": _restriction_label(restriction),
                    "from_way_geometry": _way_geom_cache.get(from_way) if from_way is not None else None,
                    "to_way_geometry": _way_geom_cache.get(to_way) if to_way is not None else None,
                }
            )
        _cache = enriched
    return _cache


@router.get("/turn-restrictions", response_model=List[TurnRestrictionItem])
def get_turn_restrictions() -> List[TurnRestrictionItem]:
    return _load()

