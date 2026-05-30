import { useState, useEffect, useCallback } from "react";
import * as turf from "@turf/turf";
import type { Feature, FeatureCollection } from "geojson";
import { LVIV_BOUNDS, TOMTOM_API_KEY, TRAFFIC_REFRESH_MS } from "../constants";
import type { Coord } from "../types";

/** Manages TomTom live traffic incident data. */
export function useTraffic() {
  const [trafficData, setTrafficData] = useState<FeatureCollection | null>(
    null,
  );
  const [trafficLoading, setTrafficLoading] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [trafficEnabled, setTrafficEnabled] = useState(false);

  const fetchTraffic = useCallback(async (ring: Coord[]) => {
    if (!TOMTOM_API_KEY) return;
    setTrafficLoading(true);
    try {
      const [[swLng, swLat], [neLng, neLat]] = LVIV_BOUNDS;
      const fields = encodeURIComponent(
        "{incidents{type,geometry{type,coordinates},properties{iconCategory,magnitudeOfDelay,startTime,endTime,from,to,length}}}",
      );
      const url = `https://api.tomtom.com/traffic/services/5/incidentDetails?key=${TOMTOM_API_KEY}&bbox=${swLng},${swLat},${neLng},${neLat}&fields=${fields}&language=en-GB&timeValidityFilter=present`;
      const res = await fetch(url).catch(() => null);
      if (!res) {
        console.warn("[Traffic] TomTom fetch failed (network/CORS)");
        return;
      }
      if (!res.ok) {
        console.warn(`[Traffic] TomTom HTTP ${res.status}`);
        return;
      }
      const data = await res.json();
      const lvivPoly = turf.polygon([ring]);
      const inside = ((data?.incidents ?? []) as Feature[]).filter((f) => {
        const g = f?.geometry as { type: string; coordinates: unknown } | null;
        if (!g?.coordinates) return false;
        if (g.type === "Point")
          return turf.booleanPointInPolygon(
            turf.point(g.coordinates as [number, number]),
            lvivPoly,
          );
        if (g.type === "LineString")
          return (g.coordinates as [number, number][]).some((c) =>
            turf.booleanPointInPolygon(turf.point(c), lvivPoly),
          );
        return false;
      });
      setTrafficData({ type: "FeatureCollection", features: inside });
      setLastUpdated(new Date());
    } catch (e) {
      console.error("Traffic:", e);
    } finally {
      setTrafficLoading(false);
    }
  }, []);

  return {
    trafficData,
    trafficLoading,
    lastUpdated,
    trafficEnabled,
    setTrafficEnabled,
    fetchTraffic,
  };
}

/** Sets up auto-refresh of traffic data when enabled. */
export function useTrafficRefresh({
  boundaryRing,
  trafficEnabled,
  fetchTraffic,
}: {
  boundaryRing: Coord[] | null;
  trafficEnabled: boolean;
  fetchTraffic: (ring: Coord[]) => Promise<void>;
}) {
  useEffect(() => {
    if (!boundaryRing || !trafficEnabled) return;
    fetchTraffic(boundaryRing);
    const iv = setInterval(() => {
      if (!document.hidden) fetchTraffic(boundaryRing);
    }, TRAFFIC_REFRESH_MS);
    const onVis = () => {
      if (!document.hidden) fetchTraffic(boundaryRing);
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(iv);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [boundaryRing, fetchTraffic, trafficEnabled]);
}
