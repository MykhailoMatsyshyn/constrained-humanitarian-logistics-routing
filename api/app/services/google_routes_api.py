"""
Google Routes API integration (traffic-aware + alternatives).
"""
from __future__ import annotations

import json
import os
import time
import urllib.error
import urllib.request
from typing import Any, Dict, List


_ENDPOINT = "https://routes.googleapis.com/directions/v2:computeRoutes"


def _parse_duration_to_sec(value: str | None) -> float:
    if not value:
        return 0.0
    text = str(value).strip().lower()
    if text.endswith("s"):
        text = text[:-1]
    try:
        return float(text)
    except ValueError:
        return 0.0


def _decode_polyline(encoded: str) -> List[List[float]]:
    # Google encoded polyline -> [lng, lat]
    points: List[List[float]] = []
    index = lat = lng = 0
    length = len(encoded)

    while index < length:
        result = shift = 0
        while True:
            b = ord(encoded[index]) - 63
            index += 1
            result |= (b & 0x1F) << shift
            shift += 5
            if b < 0x20:
                break
        dlat = ~(result >> 1) if (result & 1) else (result >> 1)
        lat += dlat

        result = shift = 0
        while True:
            b = ord(encoded[index]) - 63
            index += 1
            result |= (b & 0x1F) << shift
            shift += 5
            if b < 0x20:
                break
        dlng = ~(result >> 1) if (result & 1) else (result >> 1)
        lng += dlng

        points.append([lng / 1e5, lat / 1e5])
    return points


def _extract_speed_segments(
    coords: List[List[float]],
    speed_intervals: List[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    segments: List[Dict[str, Any]] = []
    if len(coords) < 2:
        return segments

    max_idx = len(coords) - 1
    for interval in speed_intervals:
        try:
            start_idx = int(interval.get("startPolylinePointIndex", 0))
        except (TypeError, ValueError):
            start_idx = 0
        try:
            end_idx = int(interval.get("endPolylinePointIndex", 0))
        except (TypeError, ValueError):
            end_idx = 0

        start_idx = max(0, min(start_idx, max_idx - 1))
        end_idx = max(start_idx + 1, min(end_idx, max_idx))
        seg_coords = coords[start_idx : end_idx + 1]
        if len(seg_coords) < 2:
            continue
        segments.append(
            {
                "speed": str(interval.get("speed", "SPEED_UNSPECIFIED")),
                "coordinates": seg_coords,
            }
        )
    return segments


def _make_alternative_item(route: Dict[str, Any], idx: int) -> Dict[str, Any]:
    description = str(route.get("description") or "").strip()
    labels = [str(x) for x in (route.get("routeLabels") or [])]
    if description:
        label = description
    elif "SHORTER_DISTANCE" in labels:
        label = "Shorter distance"
    elif idx == 0:
        label = "Best route"
    else:
        label = f"Alternative {idx}"
    duration_sec = _parse_duration_to_sec(route.get("duration"))
    distance_m = float(route.get("distanceMeters") or 0.0)
    encoded = (((route.get("polyline") or {}).get("encodedPolyline")) or "")
    coords = _decode_polyline(encoded) if encoded else []
    return {
        "label": label,
        "duration_sec": duration_sec,
        "distance_m": distance_m,
        "coordinates": coords,
    }


def get_google_route(
    start_lat: float,
    start_lng: float,
    end_lat: float,
    end_lng: float,
) -> Dict[str, Any]:
    t0 = time.perf_counter()
    api_key = os.getenv("GOOGLE_ROUTES_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("GOOGLE_ROUTES_API_KEY is not configured")

    payload = {
        "origin": {
            "vehicleStopover": False,
            "sideOfRoad": False,
            "location": {"latLng": {"latitude": start_lat, "longitude": start_lng}},
        },
        "destination": {
            "vehicleStopover": False,
            "sideOfRoad": False,
            "location": {"latLng": {"latitude": end_lat, "longitude": end_lng}},
        },
        "travelMode": "DRIVE",
        "routingPreference": "TRAFFIC_AWARE",
        "polylineQuality": "HIGH_QUALITY",
        "computeAlternativeRoutes": True,
        "routeModifiers": {
            "avoidTolls": False,
            "avoidHighways": False,
            "avoidFerries": False,
            "avoidIndoor": False,
        },
        "extraComputations": ["TRAFFIC_ON_POLYLINE"],
        "requestedReferenceRoutes": ["SHORTER_DISTANCE"],
    }
    body = json.dumps(payload).encode("utf-8")
    field_mask = ",".join(
        [
            "routes.duration",
            "routes.distanceMeters",
            "routes.routeLabels",
            "routes.description",
            "routes.polyline.encodedPolyline",
            "routes.travelAdvisory.speedReadingIntervals",
        ]
    )
    req = urllib.request.Request(
        _ENDPOINT,
        data=body,
        method="POST",
        headers={
            "Content-Type": "application/json",
            "X-Goog-Api-Key": api_key,
            "X-Goog-FieldMask": field_mask,
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=35) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        details = e.read().decode("utf-8", errors="ignore")
        raise RuntimeError(f"Google Routes HTTP {e.code}: {details}") from e

    routes = data.get("routes") or []
    if not isinstance(routes, list) or not routes:
        raise RuntimeError("Google Routes returned no routes")

    best = routes[0]
    best_duration_sec = _parse_duration_to_sec(best.get("duration"))
    best_distance_m = float(best.get("distanceMeters") or 0.0)
    best_encoded = (((best.get("polyline") or {}).get("encodedPolyline")) or "")
    best_coords = _decode_polyline(best_encoded) if best_encoded else []
    speed_intervals = (best.get("travelAdvisory") or {}).get("speedReadingIntervals") or []
    traffic_segments = _extract_speed_segments(best_coords, speed_intervals)

    alternatives = []
    alternative_geometries = []
    for i, route in enumerate(routes):
        item = _make_alternative_item(route, i)
        alternatives.append(
            {
                "label": item["label"],
                "duration_sec": item["duration_sec"],
                "distance_m": item["distance_m"],
                "delay_sec": 0.0,  # filled below
            }
        )
        alternative_geometries.append(
            {
                "label": item["label"],
                "duration_sec": item["duration_sec"],
                "coordinates": item["coordinates"],
                "delay_sec": 0.0,  # filled below
            }
        )

    if alternatives:
        min_dur = min(a["duration_sec"] for a in alternatives)
        for a, g in zip(alternatives, alternative_geometries):
            delay = max(0.0, a["duration_sec"] - min_dur)
            a["delay_sec"] = delay
            g["delay_sec"] = delay

    elapsed = (time.perf_counter() - t0) * 1000.0
    return {
        "coords": best_coords,
        "total_time_sec": best_duration_sec,
        "total_dist_m": best_distance_m,
        "nodes_explored": None,
        "elapsed_ms": elapsed,
        "algorithm": "google_routes_api",
        "start_node": (start_lng, start_lat),
        "end_node": (end_lng, end_lat),
        "google_alternatives": alternatives,
        "google_alternative_geometries": alternative_geometries,
        "google_traffic_segments": traffic_segments,
    }
