import { useState, useEffect, useCallback, useRef } from "react";
import { API_BASE } from "../constants";
import type { RouteAlgorithm, RouteInfo, RouteStep, RestrictionPoint } from "../types";

interface UseRouteParams {
  algorithm: RouteAlgorithm;
  routeVehicleBody: Record<string, unknown>;
  routeVehicleRequestKey: string;
  restrictions: RestrictionPoint[];
  language: string;
}

/** The route a small car would take between the same two points. */
export type RouteBaseline = {
  /** The real route this base route was built for (same object as routeGeoJSON). */
  route: { type: "LineString"; coordinates: [number, number][] };
  coordinates: [number, number][];
  total_time_sec: number | null;
  total_dist_m: number | null;
};

/** AASHTO passenger car: fits every restriction in the city. */
const BASELINE_CAR = {
  vehicle_type: "P",
  vehicleType: "P",
  height: 1.3,
  width: 2.13,
  length: 5.79,
  weight: 1.5,
  weight_t: 1.5,
  axleCount: 2,
  wheelbase_m: 3.35,
  wheelbase_f_m: 0,
  wheelbase_r_m: 0,
  axle_load_t: 0,
  vehicle_weight_t: 1.5,
  cargo_weight_t: 0,
};

/** Manages route state and the route-fetch API effect. */
export function useRoute({
  algorithm,
  routeVehicleBody,
  routeVehicleRequestKey,
  restrictions,
  language,
}: UseRouteParams) {
  const [routeStart, setRouteStart] = useState<[number, number] | null>(null);
  const [routeEnd, setRouteEnd] = useState<[number, number] | null>(null);
  const [isRoutePicking, setIsRoutePicking] = useState(false);
  const [routeGeoJSON, setRouteGeoJSON] = useState<{
    type: "LineString";
    coordinates: [number, number][];
  } | null>(null);
  const [googleTrafficGeoJSON, setGoogleTrafficGeoJSON] = useState<{
    type: "FeatureCollection";
    features: Array<{
      type: "Feature";
      geometry: { type: "LineString"; coordinates: [number, number][] };
      properties: { speed: string };
    }>;
  } | null>(null);
  const [googleAltRoutesGeoJSON, setGoogleAltRoutesGeoJSON] = useState<{
    type: "FeatureCollection";
    features: Array<{
      type: "Feature";
      geometry: { type: "LineString"; coordinates: [number, number][] };
      properties: { label: string; delay_sec: number; alt_index: number };
    }>;
  } | null>(null);
  const [googleAltBadges, setGoogleAltBadges] = useState<
    Array<{
      id: string;
      lng: number;
      lat: number;
      label: string;
      duration_sec: number;
      distance_m: number;
      alt_index: number;
      is_primary: boolean;
    }>
  >([]);
  // The same trip for a small car (no vehicle limits). The map compares it
  // with the real route to show which restriction causes a detour.
  const [routeBaseline, setRouteBaseline] = useState<RouteBaseline | null>(null);
  const [routeBaselinePending, setRouteBaselinePending] = useState(false);
  const [routeInfo, setRouteInfo] = useState<RouteInfo | null>(null);
  const [routeStep, setRouteStep] = useState<RouteStep>("idle");
  const [routeWarnings, setRouteWarnings] = useState<RestrictionPoint[]>([]);
  const [showSaveBeforeNewRouteModal, setShowSaveBeforeNewRouteModal] =
    useState(false);
  const [showSaveBeforeClearRouteModal, setShowSaveBeforeClearRouteModal] =
    useState(false);
  const [saveRouteNameDraft, setSaveRouteNameDraft] = useState("");
  const [routeSavedToHistory, setRouteSavedToHistory] = useState(false);
  const [routeFetchError, setRouteFetchError] = useState<string | null>(null);

  const routeReqIdRef = useRef(0);
  /** When true, the next change of routeStart/routeEnd will not trigger a re-fetch. */
  const skipRouteRefetchRef = useRef(false);

  // Fetch route when start/end/algorithm/vehicle change.
  useEffect(() => {
    if (!routeStart || !routeEnd) return;
    if (skipRouteRefetchRef.current) {
      skipRouteRefetchRef.current = false;
      return;
    }
    const requestId = ++routeReqIdRef.current;
    const abortController = new AbortController();

    setRouteStep("loading");
    setRouteFetchError(null);
    setRouteGeoJSON(null);
    setGoogleAltRoutesGeoJSON(null);
    setGoogleTrafficGeoJSON(null);
    setGoogleAltBadges([]);
    setRouteInfo(null);
    setRouteBaseline(null);
    setRouteBaselinePending(false);
    fetch(`${API_BASE}/route`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: abortController.signal,
      body: JSON.stringify({
        start: routeStart,
        end: routeEnd,
        algorithm,
        vehicle: routeVehicleBody,
      }),
    })
      .then((r) => {
        if (r.ok) return r.json();
        return r
          .json()
          .catch(() => ({}))
          .then((payload) => {
            const detail =
              typeof payload?.detail === "string" && payload.detail
                ? `: ${payload.detail}`
                : "";
            throw new Error(`HTTP ${r.status}${detail}`);
          });
      })
      .then((data) => {
        if (requestId !== routeReqIdRef.current) return;
        if (data?.snapped_start && data?.snapped_end) {
          console.info("[route] snapped nodes", {
            start: data.snapped_start,
            end: data.snapped_end,
            algorithm: data.algorithm ?? algorithm,
          });
        }
        setRouteGeoJSON(data.geometry);
        const nPts = Array.isArray(data.geometry?.coordinates)
          ? data.geometry.coordinates.length
          : 0;
        console.info("[route] response", {
          source: data.source,
          algorithm: data.algorithm ?? algorithm,
          linePoints: nPts,
        });
        if (
          (algorithm === "dijkstra" || algorithm === "astar") &&
          data.source === "rl"
        ) {
          console.warn(
            "[route] API повернуло мок (rl) — це пряма/інтерпольована лінія між точками, не дорога. Перевір бекенд і lviv_road_network.pkl.",
          );
        }
        // Markers stay at user clicks; geometry ends on the road (API virtual snap).
        const altRaw: Array<{
          label?: string;
          delay_sec?: number;
          coordinates?: [number, number][];
        }> = Array.isArray(data.google_alternative_geometries)
          ? (data.google_alternative_geometries as Array<{
              label?: string;
              delay_sec?: number;
              coordinates?: [number, number][];
            }>)
          : [];
        const mainCoords = Array.isArray(data?.geometry?.coordinates)
          ? (data.geometry.coordinates as [number, number][])
          : [];
        const coordKey = ([lng, lat]: [number, number]) =>
          `${lng.toFixed(4)}:${lat.toFixed(4)}`;
        const mainCoordSet = new Set(mainCoords.map(coordKey));
        const overlapRatioWithMain = (coords: [number, number][]) => {
          if (!coords.length || !mainCoordSet.size) return 0;
          let shared = 0;
          for (const point of coords) {
            if (mainCoordSet.has(coordKey(point))) shared += 1;
          }
          return shared / coords.length;
        };
        const visibleAltRaw = altRaw.filter(
          (item: {
            label?: string;
            delay_sec?: number;
            coordinates?: [number, number][];
          }) =>
            item &&
            Array.isArray(item.coordinates) &&
            Number(item.delay_sec ?? 0) > 0 &&
            overlapRatioWithMain(item.coordinates as [number, number][]) < 0.72,
        );
        const altFeatures = visibleAltRaw.map(
          (
            item: {
              label?: string;
              delay_sec?: number;
              coordinates?: [number, number][];
            },
            idx: number,
          ) => ({
            type: "Feature" as const,
            geometry: {
              type: "LineString" as const,
              coordinates: item.coordinates as [number, number][],
            },
            properties: {
              label: String(item.label ?? ""),
              delay_sec: Number(item.delay_sec ?? 0),
              alt_index: idx,
            },
          }),
        );
        setGoogleAltRoutesGeoJSON(
          altFeatures.length
            ? { type: "FeatureCollection", features: altFeatures }
            : null,
        );
        const visibleAltInfo = Array.isArray(data.google_alternatives)
          ? (
              data.google_alternatives as Array<{
                label: string;
                duration_sec: number;
                distance_m: number;
                delay_sec: number;
              }>
            ).filter(
              (alt: {
                label: string;
                duration_sec: number;
                distance_m: number;
                delay_sec: number;
              }) =>
                visibleAltRaw.some(
                  (v: { label?: string }) =>
                    String(v?.label ?? "") === String(alt.label),
                ),
            )
          : [];

        const pickBadgePoint = (
          coords: [number, number][],
          occupied: [number, number][],
          otherRoutes: [number, number][][],
        ): [number, number] | null => {
          if (coords.length < 2) return null;
          const start = Math.max(1, Math.floor(coords.length * 0.15));
          const end = Math.max(start + 1, Math.floor(coords.length * 0.85));
          const step = Math.max(1, Math.floor((end - start) / 8));
          const OVERLAP_EPS = 0.00008;
          const sampledOthers = otherRoutes.map((r) =>
            r.filter((_, i) => i % 20 === 0),
          );
          let best: [number, number] | null = null;
          let bestScore = -1;

          const minDistToOccupied = (p: [number, number]) => {
            let minOcc = Number.POSITIVE_INFINITY;
            for (const o of occupied) {
              const d = (p[0] - o[0]) ** 2 + (p[1] - o[1]) ** 2;
              if (d < minOcc) minOcc = d;
            }
            return minOcc;
          };

          const minDistToOtherRoutes = (p: [number, number]) => {
            let minOther = Number.POSITIVE_INFINITY;
            for (const route of sampledOthers) {
              for (const q of route) {
                const d = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2;
                if (d < minOther) minOther = d;
              }
            }
            return minOther;
          };

          const centerPoint = coords[Math.floor(coords.length / 2)] ?? null;
          if (centerPoint) {
            const centerOcc = minDistToOccupied(centerPoint);
            const centerOther = minDistToOtherRoutes(centerPoint);
            if (
              (!Number.isFinite(centerOcc) || centerOcc > OVERLAP_EPS) &&
              (!Number.isFinite(centerOther) || centerOther > OVERLAP_EPS)
            ) {
              return centerPoint;
            }
          }

          for (let i = start; i <= end; i += step) {
            const p = coords[i];
            if (!p) continue;
            const t = i / Math.max(1, coords.length - 1);
            const edgeBias = Math.abs(t - 0.5);
            const minOcc = minDistToOccupied(p);
            const minOther = minDistToOtherRoutes(p);
            const score =
              (Number.isFinite(minOcc) ? minOcc : 1) +
              (Number.isFinite(minOther) ? minOther : 1) +
              edgeBias * 0.0005;
            if (score > bestScore) {
              bestScore = score;
              best = p;
            }
          }
          return best ?? coords[Math.floor(coords.length / 2)] ?? null;
        };

        const occupiedPoints: [number, number][] = [];
        const badges: Array<{
          id: string;
          lng: number;
          lat: number;
          label: string;
          duration_sec: number;
          distance_m: number;
          alt_index: number;
          is_primary: boolean;
        }> = [];

        const primaryCoords = mainCoords;
        const primaryPoint =
          visibleAltRaw.length === 0 && primaryCoords.length > 1
            ? (primaryCoords[Math.floor(primaryCoords.length / 2)] ?? null)
            : pickBadgePoint(
                primaryCoords,
                occupiedPoints,
                visibleAltRaw.map(
                  (x: { coordinates?: [number, number][] }) =>
                    (x.coordinates as [number, number][]) ?? [],
                ),
              );
        if (
          primaryPoint &&
          data.total_time_sec != null &&
          data.total_dist_m != null
        ) {
          occupiedPoints.push(primaryPoint);
          badges.push({
            id: "google-primary",
            lng: Number(primaryPoint[0]),
            lat: Number(primaryPoint[1]),
            label: "Best route",
            duration_sec: Number(data.total_time_sec),
            distance_m: Number(data.total_dist_m),
            alt_index: -1,
            is_primary: true,
          });
        }

        visibleAltRaw.forEach(
          (
            item: {
              label?: string;
              delay_sec?: number;
              coordinates?: [number, number][];
            },
            idx: number,
          ) => {
            const coords = (item.coordinates as [number, number][]) ?? [];
            const info = visibleAltInfo.find(
              (alt) => String(alt.label) === String(item.label),
            );
            if (!info) return;
            const others = [
              primaryCoords,
              ...visibleAltRaw
                .filter(
                  (x: {
                    label?: string;
                    delay_sec?: number;
                    coordinates?: [number, number][];
                  }) => x !== item,
                )
                .map(
                  (x: { coordinates?: [number, number][] }) =>
                    (x.coordinates as [number, number][]) ?? [],
                ),
            ];
            const point = pickBadgePoint(coords, occupiedPoints, others);
            if (!point) return;
            occupiedPoints.push(point);
            badges.push({
              id: `${item.label}-${idx}`,
              lng: Number(point[0]),
              lat: Number(point[1]),
              label: String(item.label ?? ""),
              duration_sec: Number(info.duration_sec ?? 0),
              distance_m: Number(info.distance_m ?? 0),
              alt_index: idx,
              is_primary: false,
            });
          },
        );

        setGoogleAltBadges(badges);

        const trafficRaw: Array<{
          speed?: string;
          coordinates?: [number, number][];
        }> = Array.isArray(data.google_traffic_segments)
          ? (data.google_traffic_segments as Array<{
              speed?: string;
              coordinates?: [number, number][];
            }>)
          : [];
        const trafficFeatures = trafficRaw
          .filter(
            (item: { speed?: string; coordinates?: [number, number][] }) =>
              item &&
              Array.isArray(item.coordinates) &&
              item.coordinates.length > 1,
          )
          .map(
            (item: {
              speed?: string;
              coordinates?: [number, number][];
            }) => ({
              type: "Feature" as const,
              geometry: {
                type: "LineString" as const,
                coordinates: item.coordinates as [number, number][],
              },
              properties: {
                speed: String(item.speed ?? "SPEED_UNSPECIFIED"),
              },
            }),
          );
        setGoogleTrafficGeoJSON(
          trafficFeatures.length
            ? { type: "FeatureCollection", features: trafficFeatures }
            : null,
        );
        const wantedTraffic = Boolean(routeVehicleBody.use_traffic);
        const trafficInfo =
          data.traffic_info && typeof data.traffic_info === "object"
            ? (data.traffic_info as RouteInfo["traffic_info"])
            : null;
        setRouteInfo({
          algorithm: data.algorithm ?? algorithm,
          response_source:
            typeof data.source === "string" ? data.source : undefined,
          total_time_sec: data.total_time_sec ?? null,
          total_dist_m: data.total_dist_m ?? null,
          nodes_explored: data.nodes_explored ?? null,
          elapsed_ms: data.elapsed_ms ?? null,
          google_alternatives: visibleAltInfo,
          google_traffic_segments: Array.isArray(data.google_traffic_segments)
            ? data.google_traffic_segments
            : undefined,
          traffic_info: trafficInfo,
          traffic_unavailable: wantedTraffic && trafficInfo == null,
        });
        setRouteWarnings([]);
        setRouteFetchError(null);
        setRouteStep("done");

        // Second request: the same trip for a small car. Only for our own
        // algorithms (a Google request costs quota) and only for a vehicle
        // that is bigger than the car in some way.
        const isGraph = algorithm === "dijkstra" || algorithm === "astar";
        const num = (k: string) => Number(routeVehicleBody[k] ?? 0);
        const bigger =
          num("height") > BASELINE_CAR.height ||
          num("width") > BASELINE_CAR.width ||
          num("length") > BASELINE_CAR.length ||
          num("weight_t") > BASELINE_CAR.weight_t ||
          num("axle_load_t") > 0;
        if (!isGraph || !bigger || mainCoords.length < 2) return;
        setRouteBaselinePending(true);
        fetch(`${API_BASE}/route`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: abortController.signal,
          body: JSON.stringify({
            start: routeStart,
            end: routeEnd,
            algorithm,
            vehicle: { ...routeVehicleBody, ...BASELINE_CAR },
          }),
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((base) => {
            if (requestId !== routeReqIdRef.current) return;
            const coords = base?.geometry?.coordinates;
            setRouteBaseline(
              Array.isArray(coords) && coords.length > 1
                ? {
                    route: data.geometry,
                    coordinates: coords as [number, number][],
                    total_time_sec: base.total_time_sec ?? null,
                    total_dist_m: base.total_dist_m ?? null,
                  }
                : null,
            );
            setRouteBaselinePending(false);
          })
          .catch(() => {
            // The route itself is fine; only the comparison is missing.
            if (abortController.signal.aborted) return;
            if (requestId === routeReqIdRef.current)
              setRouteBaselinePending(false);
          });
      })
      .catch((e) => {
        if (abortController.signal.aborted) return;
        if (requestId !== routeReqIdRef.current) return;
        const message = e instanceof Error ? e.message : String(e);
        console.warn("[route] fetch failed:", message);
        setGoogleAltRoutesGeoJSON(null);
        setGoogleTrafficGeoJSON(null);
        setGoogleAltBadges([]);
        setRouteFetchError(message);
        // Keep start/end markers; don't show "choose destination" when end is set.
        setRouteStep(routeEnd ? "done" : "start-set");
      });

    return () => {
      abortController.abort();
    };
  }, [
    routeStart,
    routeEnd,
    algorithm,
    routeVehicleRequestKey,
    routeVehicleBody,
  ]);

  // Compute route warnings from nearby restrictions.
  useEffect(() => {
    if (!routeGeoJSON) {
      setRouteWarnings([]);
      return;
    }
    const coords: [number, number][] = routeGeoJSON.coordinates ?? [];
    const THRESHOLD = 0.00036;
    const warnings = restrictions.filter((r) =>
      coords.some(
        ([lng, lat]) =>
          Math.abs(lng - r.lng) < THRESHOLD &&
          Math.abs(lat - r.lat) < THRESHOLD,
      ),
    );
    setRouteWarnings(warnings);
  }, [routeGeoJSON, restrictions]);

  // Auto-clear "saved to history" badge.
  useEffect(() => {
    if (!routeSavedToHistory) return;
    const t = window.setTimeout(() => setRouteSavedToHistory(false), 5000);
    return () => window.clearTimeout(t);
  }, [routeSavedToHistory]);

  useEffect(() => {
    setRouteSavedToHistory(false);
  }, [routeStart, routeEnd]);

  const clearRoute = useCallback(() => {
    setRouteStart(null);
    setRouteEnd(null);
    setIsRoutePicking(false);
    setRouteGeoJSON(null);
    setGoogleAltRoutesGeoJSON(null);
    setGoogleTrafficGeoJSON(null);
    setGoogleAltBadges([]);
    setRouteInfo(null);
    setRouteBaseline(null);
    setRouteBaselinePending(false);
    setRouteWarnings([]);
    setRouteFetchError(null);
    setRouteStep("idle");
  }, []);

  const makeDefaultRouteName = useCallback(() => {
    const now = new Date();
    const ts = now.toLocaleString(language === "en" ? "en-GB" : "uk-UA", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
    return language === "en" ? `Route ${ts}` : `Маршрут ${ts}`;
  }, [language]);

  const hasCurrentRoute =
    !!routeStart &&
    !!routeEnd &&
    !!routeGeoJSON &&
    routeGeoJSON.coordinates.length > 1;

  return {
    routeStart,
    setRouteStart,
    routeEnd,
    setRouteEnd,
    isRoutePicking,
    setIsRoutePicking,
    routeGeoJSON,
    setRouteGeoJSON,
    googleTrafficGeoJSON,
    setGoogleTrafficGeoJSON,
    googleAltRoutesGeoJSON,
    setGoogleAltRoutesGeoJSON,
    googleAltBadges,
    setGoogleAltBadges,
    routeBaseline,
    routeBaselinePending,
    routeInfo,
    setRouteInfo,
    routeStep,
    setRouteStep,
    routeWarnings,
    setRouteWarnings,
    routeFetchError,
    setRouteFetchError,
    showSaveBeforeNewRouteModal,
    setShowSaveBeforeNewRouteModal,
    showSaveBeforeClearRouteModal,
    setShowSaveBeforeClearRouteModal,
    saveRouteNameDraft,
    setSaveRouteNameDraft,
    routeSavedToHistory,
    setRouteSavedToHistory,
    skipRouteRefetchRef,
    clearRoute,
    makeDefaultRouteName,
    hasCurrentRoute,
  };
}
