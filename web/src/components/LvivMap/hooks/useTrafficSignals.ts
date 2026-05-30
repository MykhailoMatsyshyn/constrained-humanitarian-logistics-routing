import { useState, useEffect } from "react";
import * as turf from "@turf/turf";
import type { FeatureCollection } from "geojson";
import { TRAFFIC_SIGNALS_QUERY } from "../queries";
import { fetchOverpassCached } from "../overpass";
import type { Coord, OsmElement } from "../types";

interface UseTrafficSignalsParams {
  showTrafficSignals: boolean;
  boundaryRing: Coord[] | null;
}

/** Lazily fetches traffic-signal positions from Overpass when the layer is first shown. */
export function useTrafficSignals({
  showTrafficSignals,
  boundaryRing,
}: UseTrafficSignalsParams) {
  const [trafficSignalsGeoJSON, setTrafficSignalsGeoJSON] =
    useState<FeatureCollection | null>(null);
  const [trafficSignalsLoading, setTrafficSignalsLoading] = useState(false);

  useEffect(() => {
    if (!showTrafficSignals || !boundaryRing || trafficSignalsGeoJSON) return;
    let cancelled = false;
    setTrafficSignalsLoading(true);
    fetchOverpassCached("bkr_traffic_signals_v1", TRAFFIC_SIGNALS_QUERY)
      .then((data) => {
        if (cancelled) return;
        const lvivPoly = turf.polygon([boundaryRing]);
        const features = (data.elements ?? [])
          .filter(
            (el: OsmElement) =>
              el?.type === "node" &&
              typeof el.lat === "number" &&
              typeof el.lon === "number",
          )
          .filter((el: OsmElement) =>
            turf.booleanPointInPolygon(
              turf.point([el.lon, el.lat] as [number, number]),
              lvivPoly,
            ),
          )
          .map((el: OsmElement, idx: number) => ({
            type: "Feature" as const,
            id: el.id ?? `sig-${idx}`,
            geometry: {
              type: "Point" as const,
              coordinates: [el.lon, el.lat] as [number, number],
            },
            properties: {
              name:
                el.tags?.name ??
                el.tags?.["name:uk"] ??
                el.tags?.["name:en"] ??
                "",
            },
          }));
        setTrafficSignalsGeoJSON({ type: "FeatureCollection", features });
      })
      .catch((e) => console.error("[traffic-signals] fetch failed:", e))
      .finally(() => {
        if (!cancelled) setTrafficSignalsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [showTrafficSignals, boundaryRing, trafficSignalsGeoJSON]);

  return { trafficSignalsGeoJSON, trafficSignalsLoading };
}
