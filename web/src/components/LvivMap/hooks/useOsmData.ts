import { useState, useEffect, useMemo } from "react";
import { LVIV_HUBS } from "../constants";
import {
  BOUNDARY_QUERY,
  BRIDGES_QUERY,
  HEIGHT_LIMIT_WAYS_QUERY,
  INFRA_HOSPITALS_QUERY,
  LAYERS_QUERY,
  WEIGHT_WAYS_QUERY,
  WIDTH_LIMIT_WAYS_QUERY,
} from "../queries";
import { fetchOverpassCached } from "../overpass";
import {
  buildBoundaryRing,
  parseBridges,
  parseHeightLimitWays,
  parseWeightWays,
  parseWidthLimitWays,
} from "../helpers";
import { buildInfraPoints, filterInfraToLviv } from "../parseInfra";
import { estimateRoadWidth, lineMidpoint } from "../restrictionPlaces";
import type {
  BridgeWay,
  Coord,
  HeightLimitWay,
  InfraPoint,
  OsmElement,
  RestrictionPoint,
  WeightWay,
  WidthLimitWay,
} from "../types";

interface UseOsmDataParams {
  onReady?: () => void;
}

/** Fetches and parses all OSM layers: boundary, restrictions, infra, bridges, and way limits. */
export function useOsmData({ onReady }: UseOsmDataParams) {
  const [boundaryRing, setBoundaryRing] = useState<Coord[] | null>(null);
  const [restrictions, setRestrictions] = useState<RestrictionPoint[]>([]);
  const [bridges, setBridges] = useState<BridgeWay[]>([]);
  const [weightWays, setWeightWays] = useState<WeightWay[]>([]);
  const [widthLimitWays, setWidthLimitWays] = useState<WidthLimitWay[]>([]);
  const [heightLimitWays, setHeightLimitWays] = useState<HeightLimitWay[]>([]);
  const [rawInfraPoints, setRawInfraPoints] = useState<InfraPoint[]>(LVIV_HUBS);

  /** Infra points clipped to the Lviv boundary polygon. */
  const infraPoints = useMemo(
    () => filterInfraToLviv(rawInfraPoints, boundaryRing),
    [rawInfraPoints, boundaryRing],
  );

  // Fetch boundary, restrictions, and infra on mount.
  useEffect(() => {
    let cancelled = false;

    // Clear stale cache keys from previous app versions.
    [
      "bkr_boundary_v1",
      "bkr_boundary_v2",
      "bkr_boundary_v3",
      "bkr_infra_hospitals_v1",
      "bkr_layers_v1",
      "bkr_layers_v2",
      "bkr_layers_v3",
      "bkr_layers_v4",
      "bkr_layers_v5",
      "bkr_overpass_v2",
    ].forEach((k) => {
      try {
        localStorage.removeItem(k);
      } catch {
        /* ignore */
      }
    });

    const parseVal = (v: string | undefined): number | null => {
      if (!v) return null;
      const n = parseFloat(v.replace(",", "."));
      return isNaN(n) ? null : n;
    };

    const parseLayers = (elements: OsmElement[]) => {
      const restrPts: RestrictionPoint[] = [];
      for (const el of elements) {
        const tags = el.tags ?? {};

        const mh = parseVal(tags.maxheight);
        const mw = parseVal(tags.maxweight);
        const mwid = parseVal(tags.maxwidth);
        const mal = parseVal(tags.maxaxleload);
        if (mh === null && mw === null && mwid === null && mal === null)
          continue;

        // Ways come with their full shape (`out geom`), so later we can join
        // split road pieces and find the bridge over them.
        const line: [number, number][] | undefined =
          el.type === "way" && el.geometry?.length
            ? el.geometry
                .filter((g: { lon?: number } | null) => g?.lon != null)
                .map((g: { lon: number; lat: number }) => [g.lon, g.lat])
            : undefined;
        let lng: number, lat: number;
        if (el.type === "node") {
          lng = el.lon;
          lat = el.lat;
        } else if (line?.length) {
          [lng, lat] = lineMidpoint(line);
        } else if (el.center) {
          lng = el.center.lon;
          lat = el.center.lat;
        } else continue;

        restrPts.push({
          id: el.id,
          lng,
          lat,
          maxheight: mh,
          maxweight: mw,
          maxwidth: mwid,
          maxaxleload: mal,
          name: tags.name ?? "",
          isTunnel: tags.tunnel === "yes",
          isBridge: tags.bridge === "yes",
          line,
          highway: tags.highway,
          railway: tags.railway,
          isCovered:
            tags.covered === "yes" || tags.tunnel === "building_passage",
          roadWidthM: tags.highway ? estimateRoadWidth(tags) : undefined,
        });
      }
      console.log(`[restrictions] ${restrPts.length} обмежень`);
      setRestrictions(restrPts);
    };

    fetchOverpassCached("bkr_boundary_v4", BOUNDARY_QUERY)
      .then((data) => {
        if (cancelled) return;
        const ring = buildBoundaryRing(data.elements?.[0]?.members ?? []);
        if (ring) setBoundaryRing(ring);
        else
          console.warn(
            "[boundary] ring not built, elements:",
            data.elements?.length,
          );
      })
      .catch((e) => console.error("[boundary] fetch failed:", e))
      .finally(() => {
        if (!cancelled) onReady?.();
      });

    const t = setTimeout(() => {
      if (cancelled) return;
      fetchOverpassCached("bkr_layers_v6", LAYERS_QUERY)
        .then((data) => {
          if (!cancelled) parseLayers(data.elements ?? []);
        })
        .catch((e) => console.error("[layers] fetch failed:", e));
    }, 1500);

    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [onReady]);

  // Hospitals load only after the Lviv boundary ring — keeps the VRP set at ~40 inside city limits.
  useEffect(() => {
    if (!boundaryRing) return;
    let cancelled = false;

    fetchOverpassCached("bkr_infra_hospitals_v2", INFRA_HOSPITALS_QUERY)
      .then((data) => {
        if (cancelled) return;
        const pts = buildInfraPoints(data.elements ?? []);
        setRawInfraPoints(pts);
        const clipped = filterInfraToLviv(pts, boundaryRing);
        const nH = clipped.filter((p) => p.type === "hospital").length;
        console.log(
          `[infra] ${nH} hospitals inside Lviv boundary, ${clipped.filter((p) => p.type === "hub").length} hubs`,
        );
      })
      .catch((e) => console.error("[infra/hospitals] fetch failed:", e));

    return () => {
      cancelled = true;
    };
  }, [boundaryRing]);

  // Fetch bridges after the boundary ring is available.
  useEffect(() => {
    if (!boundaryRing) return;
    let cancelled = false;
    const t2 = setTimeout(() => {
      if (cancelled) return;
      console.log("[bridges] fetching…");
      fetchOverpassCached("bkr_bridges_v4", BRIDGES_QUERY)
        .then((data) => {
          if (cancelled) return;
          const parsed = parseBridges(data.elements ?? [], boundaryRing);
          setBridges(parsed);
          console.log(`[bridges] loaded ${parsed.length} мостів`);
        })
        .catch((e) => console.error("[bridges] fetch failed:", e));
    }, 800);
    return () => {
      cancelled = true;
      clearTimeout(t2);
    };
  }, [boundaryRing]);

  // Fetch height-limit ways.
  useEffect(() => {
    if (!boundaryRing) return;
    let cancelled = false;
    const t5 = setTimeout(() => {
      if (cancelled) return;
      console.log("[height-limit-ways] fetching…");
      fetchOverpassCached("bkr_height_limit_ways_v1", HEIGHT_LIMIT_WAYS_QUERY)
        .then((data) => {
          if (cancelled) return;
          const parsed = parseHeightLimitWays(
            data.elements ?? [],
            boundaryRing,
          );
          setHeightLimitWays(parsed);
          console.log(
            `[height-limit-ways] loaded ${parsed.length} ділянок (maxheight)`,
          );
        })
        .catch((e) => console.error("[height-limit-ways] fetch failed:", e));
    }, 1550);
    return () => {
      cancelled = true;
      clearTimeout(t5);
    };
  }, [boundaryRing]);

  // Fetch weight-limit ways.
  useEffect(() => {
    if (!boundaryRing) return;
    let cancelled = false;
    const t3 = setTimeout(() => {
      if (cancelled) return;
      console.log("[weight-ways] fetching…");
      fetchOverpassCached("bkr_weight_ways_v1", WEIGHT_WAYS_QUERY)
        .then((data) => {
          if (cancelled) return;
          const parsed = parseWeightWays(data.elements ?? [], boundaryRing);
          setWeightWays(parsed);
          console.log(`[weight-ways] loaded ${parsed.length} обмежень по масі`);
        })
        .catch((e) => console.error("[weight-ways] fetch failed:", e));
    }, 1200);
    return () => {
      cancelled = true;
      clearTimeout(t3);
    };
  }, [boundaryRing]);

  // Fetch width-limit ways.
  useEffect(() => {
    if (!boundaryRing) return;
    let cancelled = false;
    const t4 = setTimeout(() => {
      if (cancelled) return;
      console.log("[width-limit-ways] fetching…");
      fetchOverpassCached("bkr_width_limit_ways_v1", WIDTH_LIMIT_WAYS_QUERY)
        .then((data) => {
          if (cancelled) return;
          const parsed = parseWidthLimitWays(data.elements ?? [], boundaryRing);
          setWidthLimitWays(parsed);
          console.log(
            `[width-limit-ways] loaded ${parsed.length} ділянок (maxwidth)`,
          );
        })
        .catch((e) => console.error("[width-limit-ways] fetch failed:", e));
    }, 1500);
    return () => {
      cancelled = true;
      clearTimeout(t4);
    };
  }, [boundaryRing]);

  return {
    boundaryRing,
    restrictions,
    bridges,
    weightWays,
    widthLimitWays,
    heightLimitWays,
    infraPoints,
    rawInfraPoints,
    setRawInfraPoints,
  };
}
