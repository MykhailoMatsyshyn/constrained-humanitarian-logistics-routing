"""
Static dataset: hazard points for tight-turn routing (long-wheelbase vehicles).
"""
import json
from pathlib import Path
from typing import Any, List

from fastapi import APIRouter
from pydantic import BaseModel

router = APIRouter()

_DATA_PATH = Path(__file__).resolve().parent.parent.parent / "data" / "turning_hazards.json"

_cache: List[dict[str, Any]] | None = None


class TurningHazardItem(BaseModel):
    lat: float
    lon: float
    severity: str


def _load() -> List[dict[str, Any]]:
    global _cache
    if _cache is None:
        with open(_DATA_PATH, "r", encoding="utf-8") as f:
            _cache = json.load(f)
    return _cache


@router.get("/turning-hazards", response_model=List[TurningHazardItem])
def get_turning_hazards() -> List[TurningHazardItem]:
    """Return all hazard points with lat, lon, and severity (critical | high | moderate)."""
    return _load()
