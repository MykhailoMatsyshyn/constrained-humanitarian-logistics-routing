import * as turf from "@turf/turf";
import type {
  BridgeWay,
  Coord,
  FitStatus,
  HeightLimitWay,
  LightPreset,
  OsmElement,
  OsmMember,
  RestrictionPoint,
  VehicleParams,
  WeightWay,
  WidthLimitWay,
} from "./types";
import { mergeVehicleParams } from "@/components/VehiclePanel";
import { restrictionFitsVehicle } from "@/lib/restrictionAccess";

// ─── Lviv boundary ───────────────────────────────────────────────────────────
export function buildBoundaryRing(members: OsmMember[]): Coord[] | null {
  const outer = members.filter((m) => m.role === "outer");
  if (!outer.length) return null;
  const ways = outer.map((m) =>
    (m.geometry || []).map((p) => [Number(p.lon), Number(p.lat)] as Coord),
  );
  const eq = (a: Coord, b: Coord) =>
    Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6;
  let ring: Coord[] = [...ways[0]];
  const used = new Set([0]);
  while (used.size < ways.length) {
    let added = false;
    for (let i = 0; i < ways.length; i++) {
      if (used.has(i)) continue;
      const w = ways[i];
      const [f, l] = [w[0], w[w.length - 1]];
      const [rf, rl] = [ring[0], ring[ring.length - 1]];
      if (eq(l, rf)) {
        ring = [...w.slice(0, -1), ...ring];
        used.add(i);
        added = true;
        break;
      }
      if (eq(f, rl)) {
        ring = [...ring, ...w.slice(1)];
        used.add(i);
        added = true;
        break;
      }
      if (eq(f, rf)) {
        ring = [...w.slice(1).reverse(), ...ring];
        used.add(i);
        added = true;
        break;
      }
      if (eq(l, rl)) {
        ring = [...ring, ...w.slice(0, -1).reverse()];
        used.add(i);
        added = true;
        break;
      }
    }
    if (!added) break;
  }
  if (ring.length > 0 && !eq(ring[0], ring[ring.length - 1]))
    ring.push(ring[0]);
  return ring.length > 3 ? ring : null;
}

// ─── Bridges ─────────────────────────────────────────────────────────────────

export function polylineLengthMeters(coords: Coord[]): number {
  const R = 6371000;
  const toRad = (x: number) => (x * Math.PI) / 180;
  let sum = 0;
  for (let i = 1; i < coords.length; i++) {
    const [lng1, lat1] = coords[i - 1];
    const [lng2, lat2] = coords[i];
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    sum += 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
  }
  return sum;
}

export function midpointOfPolyline(coords: Coord[]): Coord {
  if (coords.length === 0) return [0, 0];
  if (coords.length === 1) return coords[0];
  const total = polylineLengthMeters(coords);
  if (total === 0) return coords[0];
  const target = total / 2;
  let acc = 0;
  const R = 6371000;
  const toRad = (x: number) => (x * Math.PI) / 180;
  for (let i = 1; i < coords.length; i++) {
    const [lng1, lat1] = coords[i - 1];
    const [lng2, lat2] = coords[i];
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    const seg = 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
    if (acc + seg >= target) {
      const t = seg === 0 ? 0 : (target - acc) / seg;
      return [lng1 + (lng2 - lng1) * t, lat1 + (lat2 - lat1) * t];
    }
    acc += seg;
  }
  return coords[coords.length - 1];
}

type RawBridgeWay = {
  id: number;
  coords: Coord[];
  center: Coord;
  length_m: number;
  tags: Record<string, string>;
};

function normalizeBridgeName(tags: Record<string, string>): string {
  return (tags.name || tags["name:uk"] || tags["name:en"] || "")
    .trim()
    .toLowerCase();
}

function tagsAreCompatible(
  a: Record<string, string>,
  b: Record<string, string>,
): boolean {
  const nameA = normalizeBridgeName(a);
  const nameB = normalizeBridgeName(b);
  if (nameA && nameB && nameA !== nameB) return false;

  const strictKeys = ["layer", "highway", "ref", "bridge:structure"];
  for (const key of strictKeys) {
    if (a[key] && b[key] && a[key] !== b[key]) return false;
  }

  return true;
}

function coordDistanceMeters(a: Coord, b: Coord): number {
  return turf.distance(turf.point(a), turf.point(b), { units: "meters" });
}

function bridgesAreAdjacent(a: RawBridgeWay, b: RawBridgeWay): boolean {
  const aEndpoints = [a.coords[0], a.coords[a.coords.length - 1]];
  const bEndpoints = [b.coords[0], b.coords[b.coords.length - 1]];

  let minEndpointDistance = Infinity;
  for (const p1 of aEndpoints) {
    for (const p2 of bEndpoints) {
      minEndpointDistance = Math.min(
        minEndpointDistance,
        coordDistanceMeters(p1, p2),
      );
    }
  }

  if (minEndpointDistance <= 35) return true;

  const centerDistance = coordDistanceMeters(a.center, b.center);
  return centerDistance <= 120 && minEndpointDistance <= 80;
}

function mergeBridgeTags(bridges: RawBridgeWay[]): Record<string, string> {
  const merged: Record<string, string> = {};
  const tagPriority = [
    "name",
    "name:uk",
    "name:en",
    "ref",
    "highway",
    "layer",
    "bridge:structure",
    "lanes",
    "surface",
    "maxspeed",
    "maxheight",
    "maxweight",
    "maxwidth",
    "material",
    "access",
    "oneway",
  ];

  for (const key of tagPriority) {
    for (const bridge of bridges) {
      const value = bridge.tags[key];
      if (value) {
        merged[key] = value;
        break;
      }
    }
  }

  for (const bridge of bridges) {
    for (const [key, value] of Object.entries(bridge.tags)) {
      if (!(key in merged)) merged[key] = value;
    }
  }

  return merged;
}

function centerOfBridgeGroup(segments: Coord[][]): Coord {
  const coords = segments.flat();
  if (coords.length === 0) return [0, 0];

  let minLng = coords[0][0];
  let maxLng = coords[0][0];
  let minLat = coords[0][1];
  let maxLat = coords[0][1];

  for (const [lng, lat] of coords) {
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }

  return [(minLng + maxLng) / 2, (minLat + maxLat) / 2];
}

export function splitBridgeSegmentsByConnectivity(
  segments: Coord[][],
): number[] {
  if (segments.length === 0) return [];

  const groups = new Array<number>(segments.length).fill(-1);
  let groupId = 0;

  for (let i = 0; i < segments.length; i++) {
    if (groups[i] !== -1) continue;
    groups[i] = groupId;
    const queue = [i];

    while (queue.length > 0) {
      const currentIdx = queue.shift();
      if (currentIdx === undefined) break;
      const current = segments[currentIdx];
      const currentBridge: RawBridgeWay = {
        id: currentIdx,
        coords: current,
        center: midpointOfPolyline(current),
        length_m: polylineLengthMeters(current),
        tags: {},
      };

      for (let j = 0; j < segments.length; j++) {
        if (groups[j] !== -1) continue;
        const candidate = segments[j];
        const candidateBridge: RawBridgeWay = {
          id: j,
          coords: candidate,
          center: midpointOfPolyline(candidate),
          length_m: polylineLengthMeters(candidate),
          tags: {},
        };

        if (bridgesAreAdjacent(currentBridge, candidateBridge)) {
          groups[j] = groupId;
          queue.push(j);
        }
      }
    }

    groupId += 1;
  }

  return groups;
}

function groupBridgeSegments(bridges: RawBridgeWay[]): BridgeWay[] {
  const visited = new Set<number>();
  const grouped: BridgeWay[] = [];

  for (let i = 0; i < bridges.length; i++) {
    if (visited.has(i)) continue;

    const queue = [i];
    const component: RawBridgeWay[] = [];
    visited.add(i);

    while (queue.length > 0) {
      const currentIdx = queue.shift();
      if (currentIdx === undefined) break;
      const current = bridges[currentIdx];
      component.push(current);

      for (let j = 0; j < bridges.length; j++) {
        if (visited.has(j)) continue;
        const candidate = bridges[j];
        if (
          tagsAreCompatible(current.tags, candidate.tags) &&
          bridgesAreAdjacent(current, candidate)
        ) {
          visited.add(j);
          queue.push(j);
        }
      }
    }

    const segmentIds = component.map((bridge) => bridge.id);
    const segments = component.map((bridge) => bridge.coords);
    const totalLength = component.reduce(
      (sum, bridge) => sum + bridge.length_m,
      0,
    );
    grouped.push({
      id: Math.min(...segmentIds),
      segmentIds,
      segments,
      center: centerOfBridgeGroup(segments),
      length_m: totalLength,
      tags: mergeBridgeTags(component),
    });
  }

  return grouped;
}

export function parseBridges(
  elements: OsmElement[],
  boundaryRing: Coord[] | null,
): BridgeWay[] {
  const nodeMap: Record<number, Coord> = {};
  for (const el of elements) {
    if (
      el?.type === "node" &&
      typeof el.lat === "number" &&
      typeof el.lon === "number"
    ) {
      nodeMap[el.id] = [el.lon, el.lat];
    }
  }
  const out: RawBridgeWay[] = [];
  const lvivPoly = boundaryRing ? turf.polygon([boundaryRing]) : null;
  for (const el of elements) {
    if (el?.type !== "way") continue;
    const nodes: number[] = Array.isArray(el.nodes) ? el.nodes : [];
    if (nodes.length < 2) continue;
    const coords: Coord[] = [];
    for (const nid of nodes) {
      const p = nodeMap[nid];
      if (p) coords.push(p);
    }
    if (coords.length < 2) continue;

    const center = midpointOfPolyline(coords);
    if (lvivPoly && !turf.booleanPointInPolygon(turf.point(center), lvivPoly))
      continue;

    out.push({
      id: el.id as number,
      coords,
      center,
      length_m: polylineLengthMeters(coords),
      tags: (el.tags ?? {}) as Record<string, string>,
    });
  }
  return groupBridgeSegments(out);
}

// ─── Width limits (maxwidth) — fixed Overpass way(id:…) query ─────────────────

export function parseWidthLimitWays(
  elements: OsmElement[],
  boundaryRing: Coord[] | null,
): WidthLimitWay[] {
  const nodeMap: Record<number, Coord> = {};
  for (const el of elements) {
    if (
      el?.type === "node" &&
      typeof el.lat === "number" &&
      typeof el.lon === "number"
    ) {
      nodeMap[el.id] = [el.lon, el.lat];
    }
  }
  const out: WidthLimitWay[] = [];
  const lvivPoly = boundaryRing ? turf.polygon([boundaryRing]) : null;
  for (const el of elements) {
    if (el?.type !== "way") continue;
    const nodes: number[] = Array.isArray(el.nodes) ? el.nodes : [];
    if (nodes.length < 2) continue;
    const coords: Coord[] = [];
    for (const nid of nodes) {
      const p = nodeMap[nid];
      if (p) coords.push(p);
    }
    if (coords.length < 2) continue;

    const center = midpointOfPolyline(coords);
    if (lvivPoly && !turf.booleanPointInPolygon(turf.point(center), lvivPoly))
      continue;

    const tags = (el.tags ?? {}) as Record<string, string>;
    const w = el.id as number;
    const fromMax = parseNumericTagForWidth(tags.maxwidth);
    const fromWidth = parseNumericTagForWidth(tags.width);
    let maxwidth: number | null;
    let widthMetersFrom: "maxwidth" | "width" | null;
    if (fromMax !== null) {
      maxwidth = fromMax;
      widthMetersFrom = "maxwidth";
    } else if (fromWidth !== null) {
      maxwidth = fromWidth;
      widthMetersFrom = "width";
    } else {
      maxwidth = null;
      widthMetersFrom = null;
    }
    out.push({
      id: w,
      segmentIds: [w],
      segments: [coords],
      center,
      length_m: polylineLengthMeters(coords),
      maxwidth,
      widthMetersFrom,
      tags,
    });
  }
  return out;
}

// ─── Height limits (maxheight) — fixed Overpass way(id:…) query ────────────────

export function parseHeightLimitWays(
  elements: OsmElement[],
  boundaryRing: Coord[] | null,
): HeightLimitWay[] {
  const nodeMap: Record<number, Coord> = {};
  for (const el of elements) {
    if (
      el?.type === "node" &&
      typeof el.lat === "number" &&
      typeof el.lon === "number"
    ) {
      nodeMap[el.id] = [el.lon, el.lat];
    }
  }
  const out: HeightLimitWay[] = [];
  const lvivPoly = boundaryRing ? turf.polygon([boundaryRing]) : null;
  for (const el of elements) {
    if (el?.type !== "way") continue;
    const nodes: number[] = Array.isArray(el.nodes) ? el.nodes : [];
    if (nodes.length < 2) continue;
    const coords: Coord[] = [];
    for (const nid of nodes) {
      const p = nodeMap[nid];
      if (p) coords.push(p);
    }
    if (coords.length < 2) continue;

    const center = midpointOfPolyline(coords);
    if (lvivPoly && !turf.booleanPointInPolygon(turf.point(center), lvivPoly))
      continue;

    const tags = (el.tags ?? {}) as Record<string, string>;
    const tunnelTag = (tags.tunnel ?? "").toLowerCase();
    const isTunnel = tunnelTag === "yes" || tunnelTag === "building_passage";
    out.push({
      id: el.id as number,
      segmentIds: [el.id as number],
      segments: [coords],
      center,
      length_m: polylineLengthMeters(coords),
      maxheight: parseNumericTagForWidth(tags.maxheight),
      tags,
      isTunnel,
    });
  }
  return out;
}

function parseNumericTagForWidth(value: string | undefined): number | null {
  if (!value) return null;
  const cleaned = String(value)
    .replace(/,/g, ".")
    .replace(/m|м/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  const n = parseFloat(cleaned);
  return isNaN(n) ? null : n;
}

// ─── Weight limits (maxweight / maxaxleload ways) ──────────────────────────────

function parseNumericTag(value: string | undefined): number | null {
  if (!value) return null;
  const n = parseFloat(value.replace(",", "."));
  return isNaN(n) ? null : n;
}

type RawWeightWay = {
  id: number;
  coords: Coord[];
  center: Coord;
  length_m: number;
  maxweight: number | null;
  maxaxleload: number | null;
  tags: Record<string, string>;
};

/** True for bridge-deck ways (`bridge:yes`, …); false for ordinary roadway segments. */
function rawWeightWayIsOsmBridge(r: RawWeightWay): boolean {
  const b = r.tags?.bridge;
  if (b == null || b === "no" || b === "false") return false;
  return true;
}

function weightTagsAreCompatible(a: RawWeightWay, b: RawWeightWay): boolean {
  if (a.maxweight !== b.maxweight) return false;
  if (a.maxaxleload !== b.maxaxleload) return false;
  const nameA = (a.tags.name || "").trim().toLowerCase();
  const nameB = (b.tags.name || "").trim().toLowerCase();
  if (nameA && nameB && nameA !== nameB) return false;
  if (a.tags.highway && b.tags.highway && a.tags.highway !== b.tags.highway)
    return false;
  return true;
}

function weightWaysAreAdjacent(a: RawWeightWay, b: RawWeightWay): boolean {
  const endpointsA = [a.coords[0], a.coords[a.coords.length - 1]];
  const endpointsB = [b.coords[0], b.coords[b.coords.length - 1]];
  for (const p1 of endpointsA) {
    for (const p2 of endpointsB) {
      const d = turf.distance(turf.point(p1), turf.point(p2), {
        units: "meters",
      });
      if (d <= 15) return true;
    }
  }
  return false;
}

function groupWeightWays(ways: RawWeightWay[]): WeightWay[] {
  const visited = new Set<number>();
  const grouped: WeightWay[] = [];

  for (let i = 0; i < ways.length; i++) {
    if (visited.has(i)) continue;
    const queue = [i];
    const component: RawWeightWay[] = [];
    visited.add(i);

    while (queue.length > 0) {
      const idx = queue.shift();
      if (idx === undefined) break;
      const current = ways[idx];
      component.push(current);
      for (let j = 0; j < ways.length; j++) {
        if (visited.has(j)) continue;
        const candidate = ways[j];
        if (
          weightTagsAreCompatible(current, candidate) &&
          weightWaysAreAdjacent(current, candidate) &&
          rawWeightWayIsOsmBridge(current) ===
            rawWeightWayIsOsmBridge(candidate)
        ) {
          visited.add(j);
          queue.push(j);
        }
      }
    }

    const segmentIds = component.map((w) => w.id);
    const segments = component.map((w) => w.coords);
    const totalLength = component.reduce((sum, w) => sum + w.length_m, 0);
    const allCoords = segments.flat();
    let minLng = allCoords[0][0];
    let maxLng = allCoords[0][0];
    let minLat = allCoords[0][1];
    let maxLat = allCoords[0][1];
    for (const [lng, lat] of allCoords) {
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    }

    const mergedTags: Record<string, string> = {};
    for (const w of component) {
      for (const [k, v] of Object.entries(w.tags)) {
        if (!(k in mergedTags)) mergedTags[k] = v;
      }
    }

    const isBridge = rawWeightWayIsOsmBridge(component[0]);

    grouped.push({
      id: Math.min(...segmentIds),
      segmentIds,
      segments,
      center: [(minLng + maxLng) / 2, (minLat + maxLat) / 2],
      length_m: totalLength,
      maxweight: component[0].maxweight,
      maxaxleload: component[0].maxaxleload,
      isBridge,
      tags: mergedTags,
    });
  }

  return grouped;
}

export function parseWeightWays(
  elements: OsmElement[],
  boundaryRing: Coord[] | null,
): WeightWay[] {
  const nodeMap: Record<number, Coord> = {};
  for (const el of elements) {
    if (
      el?.type === "node" &&
      typeof el.lat === "number" &&
      typeof el.lon === "number"
    ) {
      nodeMap[el.id] = [el.lon, el.lat];
    }
  }
  const out: RawWeightWay[] = [];
  const lvivPoly = boundaryRing ? turf.polygon([boundaryRing]) : null;
  for (const el of elements) {
    if (el?.type !== "way") continue;
    const nodes: number[] = Array.isArray(el.nodes) ? el.nodes : [];
    if (nodes.length < 2) continue;
    const coords: Coord[] = [];
    for (const nid of nodes) {
      const p = nodeMap[nid];
      if (p) coords.push(p);
    }
    if (coords.length < 2) continue;

    const center = midpointOfPolyline(coords);
    if (lvivPoly && !turf.booleanPointInPolygon(turf.point(center), lvivPoly))
      continue;

    const tags = (el.tags ?? {}) as Record<string, string>;
    const maxweight = parseNumericTag(tags.maxweight);
    const maxaxleload = parseNumericTag(tags.maxaxleload);
    if (maxweight === null && maxaxleload === null) continue;

    out.push({
      id: el.id as number,
      coords,
      center,
      length_m: polylineLengthMeters(coords),
      maxweight,
      maxaxleload,
      tags,
    });
  }
  return groupWeightWays(out);
}

export const HIGHWAY_DEFAULT_WEIGHT: Record<string, number> = {
  motorway: 40,
  trunk: 40,
  primary: 40,
  motorway_link: 40,
  trunk_link: 40,
  primary_link: 40,
  secondary: 24,
  secondary_link: 24,
  tertiary: 15,
  tertiary_link: 15,
  residential: 7,
  living_street: 7,
  unclassified: 10,
  service: 7,
};

export function defaultWeightByHighway(
  highway: string | undefined,
): number | null {
  if (!highway) return null;
  return HIGHWAY_DEFAULT_WEIGHT[highway] ?? null;
}

export function effectiveBridgeWeight(b: BridgeWay): {
  tons: number | null;
  fromDefault: boolean;
} {
  const osm = parseNumericTag(b.tags.maxweight);
  if (osm !== null) return { tons: osm, fromDefault: false };
  const fallback = defaultWeightByHighway(b.tags.highway);
  if (fallback !== null) return { tons: fallback, fromDefault: true };
  return { tons: null, fromDefault: false };
}

export function weightColorByTons(
  tons: number | null,
  isDark: boolean,
): { base: string; glow: string } {
  if (tons === null)
    return {
      base: isDark ? "#a1a1aa" : "#71717a",
      glow: isDark ? "#d4d4d8" : "#a1a1aa",
    };
  if (tons <= 3)
    return {
      base: isDark ? "#f87171" : "#dc2626",
      glow: isDark ? "#fecaca" : "#ef4444",
    };
  if (tons <= 7)
    return {
      base: isDark ? "#fb923c" : "#ea580c",
      glow: isDark ? "#fed7aa" : "#f97316",
    };
  if (tons <= 11)
    return {
      base: isDark ? "#fbbf24" : "#d97706",
      glow: isDark ? "#fde68a" : "#f59e0b",
    };
  if (tons <= 20)
    return {
      base: isDark ? "#34d399" : "#059669",
      glow: isDark ? "#a7f3d0" : "#10b981",
    };
  return {
    base: isDark ? "#60a5fa" : "#2563eb",
    glow: isDark ? "#bfdbfe" : "#3b82f6",
  };
}

export function weightWayColor(
  w: WeightWay,
  isDark: boolean,
): { base: string; glow: string } {
  const tons =
    w.maxweight ?? (w.maxaxleload !== null ? w.maxaxleload * 2 : null);
  return weightColorByTons(tons, isDark);
}

/**
 * When both bridge and weight layers are on: hide `BridgeCenterMarker` if the same
 * way is already in weight ways, or the street name and centers are near duplicates.
 */
export function shouldHideBridgeMapMarkerInFavorOfWeightWays(
  b: BridgeWay,
  weightWays: WeightWay[],
  weightSegmentIdSet: Set<number>,
  nameDistanceM: number = 42,
): boolean {
  if (b.segmentIds.some((id) => weightSegmentIdSet.has(id))) return true;
  const bName = normalizeBridgeName(b.tags);
  if (!bName) return false;
  for (const w of weightWays) {
    if (normalizeBridgeName(w.tags) !== bName) continue;
    if (coordDistanceMeters(b.center, w.center) <= nameDistanceM) return true;
  }
  return false;
}

// ─── Fog ──────────────────────────────────────────────────────────────────────
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function applyFog(map: any, enabled: boolean, isDark: boolean) {
  try {
    map.setFog(
      enabled
        ? isDark
          ? {
              range: [1, 12],
              color: "rgba(10,15,35,0.9)",
              "high-color": "rgba(20,40,90,1)",
              "space-color": "rgba(5,8,20,1)",
              "horizon-blend": 0.08,
              "star-intensity": 0.25,
            }
          : {
              range: [1, 14],
              color: "rgba(240,245,255,0.85)",
              "high-color": "rgba(100,160,230,1)",
              "space-color": "rgba(20,60,180,1)",
              "horizon-blend": 0.06,
              "star-intensity": 0.0,
            }
        : {},
    );
  } catch {
    /* ignore */
  }
}

/** ~1.1 m grid key — cluster width/height badges that share the same rounded center. */
const MAP_MARKER_CENTER_KEY_FIX = 5 as const;

export function centerKeyForMapMarker(c: Coord): string {
  return `${c[0].toFixed(MAP_MARKER_CENTER_KEY_FIX)},${c[1].toFixed(MAP_MARKER_CENTER_KEY_FIX)}`;
}

export type WidthHeightMarkerItem =
  | { kind: "width"; w: WidthLimitWay }
  | { kind: "height"; w: HeightLimitWay };

export type WidthHeightCluster = {
  key: string;
  center: Coord;
  items: WidthHeightMarkerItem[];
};

/**
 * Two or more width/height badges with the same rounded `center` render in one
 * `Marker` (row or column) to avoid overlap.
 */
export function partitionWidthHeightMarkers(
  widthWays: WidthLimitWay[],
  heightWays: HeightLimitWay[],
): { clusters: WidthHeightCluster[]; solos: WidthHeightMarkerItem[] } {
  const m = new Map<
    string,
    { center: Coord; widths: WidthLimitWay[]; heights: HeightLimitWay[] }
  >();
  for (const w of widthWays) {
    const k = centerKeyForMapMarker(w.center);
    let g = m.get(k);
    if (!g) {
      g = { center: w.center, widths: [], heights: [] };
      m.set(k, g);
    }
    g.widths.push(w);
  }
  for (const w of heightWays) {
    const k = centerKeyForMapMarker(w.center);
    let g = m.get(k);
    if (!g) {
      g = { center: w.center, widths: [], heights: [] };
      m.set(k, g);
    }
    g.heights.push(w);
  }
  const clusters: WidthHeightCluster[] = [];
  const solos: WidthHeightMarkerItem[] = [];
  for (const k of m.keys()) {
    const g = m.get(k)!;
    const items: WidthHeightMarkerItem[] = [
      ...g.widths.map((w) => ({ kind: "width" as const, w })),
      ...g.heights.map((w) => ({ kind: "height" as const, w })),
    ];
    if (items.length > 1) {
      clusters.push({ key: k, center: g.center, items });
    } else if (items.length === 1) {
      solos.push(items[0]);
    }
  }
  return { clusters, solos };
}

// ─── Time-of-day light preset ──────────────────────────────────────────────────
export function getTimePreset(): LightPreset {
  const h = new Date().getHours();
  if (h >= 5 && h < 8) return "dawn";
  if (h >= 8 && h < 18) return "day";
  if (h >= 18 && h < 21) return "dusk";
  return "night";
}

// ─── Restriction fit ───────────────────────────────────────────────────────────
export function restrictionFits(
  r: RestrictionPoint,
  v: VehicleParams,
): FitStatus {
  const merged = mergeVehicleParams(v);
  return restrictionFitsVehicle(r, {
    height: merged.height,
    width: merged.width,
    mass: merged.mass,
    axle_load_t: merged.axle_load_t,
  });
}

export const FIT_COLOR: Record<FitStatus, string> = {
  ok: "#10b981",
  warn: "#f59e0b",
  no: "#ef4444",
};

export const FIT_LABEL: Record<FitStatus, string> = {
  ok: "Проїзд дозволений",
  warn: "Обмежений запас",
  no: "Проїзд заборонений",
};
