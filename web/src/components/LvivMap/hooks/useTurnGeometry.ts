import { useState, useEffect, useCallback, useRef } from "react";
import type { FeatureCollection } from "geojson";
import { API_BASE, LVIV_BOUNDS, DISABLE_TURN_GEOMETRY_MAP_UI } from "../constants";

interface UseTurnGeometryParams {
  routeVehicleBody: Record<string, unknown>;
  turnGeometryVehicleReady: boolean;
  showTurningHazards: boolean;
  routeVehicleRequestKey: string;
}

/** Fetches turn-geometry (radius violations) and PDR turn restriction data. */
export function useTurnGeometry({
  routeVehicleBody,
  turnGeometryVehicleReady,
  showTurningHazards,
  routeVehicleRequestKey,
}: UseTurnGeometryParams) {
  const [turnPdrGeoJSON, setTurnPdrGeoJSON] =
    useState<FeatureCollection | null>(null);
  const [turnGeometryGeoJSON, setTurnGeometryGeoJSON] =
    useState<FeatureCollection | null>(null);
  const [turnGeometryLoading, setTurnGeometryLoading] = useState(false);
  const turnGeometryReqIdRef = useRef(0);

  // Fetch PDR (priority-driven restrictions) turn data once on mount.
  useEffect(() => {
    let cancelled = false;
    fetch(`${API_BASE}/turn-data/pdr`)
      .then((r) =>
        r.ok ? r.json() : Promise.reject(new Error(String(r.status))),
      )
      .then((data: FeatureCollection) => {
        if (!cancelled && data?.type === "FeatureCollection")
          setTurnPdrGeoJSON(data);
      })
      .catch(() => {
        if (!cancelled) {
          setTurnPdrGeoJSON(null);
          console.warn("[turn-data/pdr] API недоступний");
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const fetchTurnGeometryForViewport = useCallback(() => {
    if (DISABLE_TURN_GEOMETRY_MAP_UI) {
      setTurnGeometryGeoJSON(null);
      setTurnGeometryLoading(false);
      return;
    }
    if (!turnGeometryVehicleReady) {
      setTurnGeometryGeoJSON(null);
      setTurnGeometryLoading(false);
      return;
    }
    const bbox = [
      LVIV_BOUNDS[0][0],
      LVIV_BOUNDS[0][1],
      LVIV_BOUNDS[1][0],
      LVIV_BOUNDS[1][1],
    ];
    const reqId = ++turnGeometryReqIdRef.current;
    setTurnGeometryLoading(true);
    fetch(`${API_BASE}/turn-data/geometry`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ vehicle: routeVehicleBody, bbox }),
    })
      .then((r) =>
        r.ok ? r.json() : Promise.reject(new Error(String(r.status))),
      )
      .then((data: FeatureCollection) => {
        if (reqId !== turnGeometryReqIdRef.current) return;
        if (data?.type === "FeatureCollection") setTurnGeometryGeoJSON(data);
      })
      .catch(() => {
        if (reqId !== turnGeometryReqIdRef.current) return;
        setTurnGeometryGeoJSON(null);
        console.warn("[turn-data/geometry] request failed");
      })
      .finally(() => {
        if (reqId !== turnGeometryReqIdRef.current) return;
        setTurnGeometryLoading(false);
      });
  }, [routeVehicleBody, turnGeometryVehicleReady]);

  // Re-fetch turn geometry when the layer is shown or vehicle changes.
  useEffect(() => {
    if (!showTurningHazards || !turnGeometryVehicleReady) return;
    fetchTurnGeometryForViewport();
  }, [
    showTurningHazards,
    turnGeometryVehicleReady,
    routeVehicleRequestKey,
    fetchTurnGeometryForViewport,
  ]);

  // Clear geometry when the vehicle type becomes unknown.
  useEffect(() => {
    if (turnGeometryVehicleReady) return;
    if (!showTurningHazards) return;
    setTurnGeometryGeoJSON(null);
  }, [turnGeometryVehicleReady, showTurningHazards]);

  return {
    turnPdrGeoJSON,
    turnGeometryGeoJSON,
    turnGeometryLoading,
    fetchTurnGeometryForViewport,
  };
}
