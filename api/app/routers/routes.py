"""
Route endpoints.
Supports: mock (rl), Dijkstra, A* on Lviv graph when GRAPH_PATH is set.
"""
from typing import List, Literal, Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
import networkx as nx

from app.graph_loader import get_graph
from app.algorithms.dijkstra import dijkstra_with_turn_restrictions
from app.algorithms.astar import astar
from app.services.google_routes_api import get_google_route

router = APIRouter()

Algorithm = Literal["rl", "dijkstra", "astar", "google"]


class RouteRequest(BaseModel):
    """Request body: two points (as on the map), optional algorithm."""
    start: List[float]  # [lng, lat] or [lat, lng]
    end: List[float]   # [lng, lat] or [lat, lng]
    algorithm: Algorithm = "rl"
    vehicle: Optional[dict] = None


class RouteResponse(BaseModel):
    """Response in map-friendly format (same idea as Mapbox geometry)."""
    geometry: dict  # {"type": "LineString", "coordinates": [[lng, lat], ...]}
    source: str = "rl"
    algorithm: Optional[str] = None
    total_time_sec: Optional[float] = None
    total_dist_m: Optional[float] = None
    nodes_explored: Optional[int] = None
    elapsed_ms: Optional[float] = None
    google_alternatives: Optional[List[dict]] = None
    google_alternative_geometries: Optional[List[dict]] = None
    google_traffic_segments: Optional[List[dict]] = None
    traffic_info: Optional[dict] = None
    # Road projections used for routing / LineString endpoints — not necessarily the client’s A/B click positions.
    snapped_start: Optional[List[float]] = None  # [lng, lat]
    snapped_end: Optional[List[float]] = None  # [lng, lat]


def _mock_route_coordinates(start: List[float], end: List[float], num_points: int = 8) -> List[List[float]]:
    """
    Generate a mock path between start and end (simulates how the model would return road segments).
    Adds a slight curve so it looks like a real route, not a straight line.
    """
    if num_points < 2:
        return [start, end]
    start_lng, start_lat = start[0], start[1]
    end_lng, end_lat = end[0], end[1]
    coords = []
    for i in range(num_points + 1):
        t = i / num_points
        # Interpolate linearly between start and end coordinates.
        lng = start_lng + t * (end_lng - start_lng)
        lat = start_lat + t * (end_lat - start_lat)
        # Apply a small perpendicular offset mid-segment to approximate road curvature.
        curve = 4 * t * (1 - t)  # 0 at ends, max at 0.5
        perp_lng = (start_lat - end_lat) * 0.0008 * curve
        perp_lat = (end_lng - start_lng) * 0.0008 * curve
        coords.append([lng + perp_lng, lat + perp_lat])
    return coords


def _normalize_point(coord: List[float]) -> tuple[float, float]:
    """
    Accepts both [lng, lat] and [lat, lng], returns (lat, lng).
    """
    a, b = float(coord[0]), float(coord[1])
    # Disambiguate [lat, lng] vs [lng, lat] using Lviv bounds (lat ~49°, lon ~24°).
    if 45.0 <= a <= 55.0 and 20.0 <= b <= 30.0:
        return a, b
    return b, a


@router.post("/route", response_model=RouteResponse)
def get_route(request: RouteRequest):
    """
    Build a route between two points.
    algorithm: "rl" (mock), "dijkstra", "astar", "google".
    Dijkstra/A* require local graph, Google uses Google Routes API provider.
    """
    start = request.start
    end = request.end
    algo = request.algorithm or "rl"

    if len(start) != 2 or len(end) != 2:
        raise HTTPException(status_code=400, detail="start and end must be [lng, lat]")

    start_lat, start_lng = _normalize_point(start)
    end_lat, end_lng = _normalize_point(end)
    vehicle = request.vehicle or {}

    if algo == "google":
        try:
            result = get_google_route(
                start_lat=start_lat,
                start_lng=start_lng,
                end_lat=end_lat,
                end_lng=end_lng,
            )
            geometry = {
                "type": "LineString",
                "coordinates": result["coords"],
            }
            return RouteResponse(
                geometry=geometry,
                source="google",
                algorithm=result.get("algorithm"),
                total_time_sec=result.get("total_time_sec"),
                total_dist_m=result.get("total_dist_m"),
                nodes_explored=result.get("nodes_explored"),
                elapsed_ms=result.get("elapsed_ms"),
                google_alternatives=result.get("google_alternatives"),
                google_alternative_geometries=result.get("google_alternative_geometries"),
                google_traffic_segments=result.get("google_traffic_segments"),
                snapped_start=[
                    float(result["start_node"][0]),
                    float(result["start_node"][1]),
                ] if result.get("start_node") is not None else None,
                snapped_end=[
                    float(result["end_node"][0]),
                    float(result["end_node"][1]),
                ] if result.get("end_node") is not None else None,
            )
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Google route failed: {e!s}")

    if algo not in ("dijkstra", "astar"):
        coordinates = _mock_route_coordinates(start, end)
        geometry = {"type": "LineString", "coordinates": coordinates}
        return RouteResponse(geometry=geometry, source="rl")

    G = get_graph()

    if G is not None:
        try:
            if algo == "dijkstra":
                # MultiDiGraph with virtual snap, turn constraints, and edge filters (notebook pipeline).
                result = dijkstra_with_turn_restrictions(
                    G,
                    start_lat,
                    start_lng,
                    end_lat,
                    end_lng,
                    vehicle_params=vehicle,
                )
            else:
                result = astar(
                    G,
                    start_lat,
                    start_lng,
                    end_lat,
                    end_lng,
                    vehicle_params=vehicle,
                )
            geometry = {
                "type": "LineString",
                "coordinates": result["coords"],
            }
            return RouteResponse(
                geometry=geometry,
                source=algo,
                algorithm=result.get("algorithm"),
                total_time_sec=result.get("total_time_sec"),
                total_dist_m=result.get("total_dist_m"),
                nodes_explored=result.get("nodes_explored"),
                elapsed_ms=result.get("elapsed_ms"),
                snapped_start=[
                    float(result["start_node"][0]),
                    float(result["start_node"][1]),
                ] if result.get("start_node") is not None else None,
                snapped_end=[
                    float(result["end_node"][0]),
                    float(result["end_node"][1]),
                ] if result.get("end_node") is not None else None,
                traffic_info=result.get("traffic_info"),
            )
        except nx.NetworkXNoPath:
            raise HTTPException(status_code=404, detail="Route not possible for this vehicle")
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e))
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Algorithm failed: {e!s}")

    raise HTTPException(
        status_code=503,
        detail=(
            "Graph not loaded (lviv_road_network.pkl). Check api/data/graphs/ "
            "and [graph_loader] logs on uvicorn startup."
        ),
    )
