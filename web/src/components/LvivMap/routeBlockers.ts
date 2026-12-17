import * as turf from "@turf/turf";
import type {
  RoadRestrictionLike,
  VehicleLimitsLike,
} from "@/lib/restrictionAccess";
import {
  closestOnSegment,
  dist,
  lineLength,
  makeProjector,
  pointAlong,
  segmentBearing,
} from "./restrictionPlaces";
import type { Gate, PlaceKind } from "./restrictionPlaces";

/** One reason why the vehicle does not fit a restriction. */
export type BlockReason = {
  key: "height" | "width" | "mass" | "axle";
  /** Limit on the road sign (m or t). */
  limit: number;
  /** The vehicle's value for the same dimension (m or t). */
  value: number;
};

type LngLat = [number, number];

/** One OSM object inside a place (see restrictionPlaces.ts). */
export type PlacePartLike = RoadRestrictionLike & {
  id: number;
  line?: LngLat[];
  railway?: string;
  role?: "road" | "structure" | "barrier";
};

export type RestrictionWithPlace = RoadRestrictionLike & {
  id: number;
  lng: number;
  lat: number;
  name: string;
  /** Set for places from buildRestrictionPlaces; plain points have none. */
  parts?: PlacePartLike[];
  kind?: PlaceKind;
  gates?: Gate[];
  ids?: number[];
};

/** A restriction near the route that the vehicle does not fit. */
export type RouteBlocker<
  R extends RestrictionWithPlace = RestrictionWithPlace,
> = {
  /** The place; `lng`/`lat` = where its sign stands. */
  r: R;
  reasons: BlockReason[];
  /** Shortest distance from the place to the route line, metres. */
  distM: number;
  /** Distance along the route to the place, metres. */
  alongM: number;
  /** True when the route really passes through the place. */
  onRoute: boolean;
  /** OSM ids merged into this place (a railway bridge has one way per track). */
  ids: number[];
  /** Road pieces this vehicle can't use here (drawn as the closed section). */
  section: LngLat[][];
  /** 3D height gates (only when height is one of the reasons). */
  gates: Gate[];
  /**
   * True when the route without vehicle limits passes through this place, but
   * the real route does not: this place is why the route takes a detour.
   */
  cause?: boolean;
};

/** Restrictions closer than this (m) to each other are one place. */
export const SAME_PLACE_M = 40;

/** Closer than this (m) to the route line counts as "on the route". */
export const ON_ROUTE_M = 12;

/** A road piece within this (m) of the route, going the same way, is driven on. */
const ALONG_M = 8;
/** …and the route must follow it at least this far (m) to count. */
const ALONG_MIN_M = 15;

/**
 * Blockers up to this far (m) from the route are shown as "the route goes
 * around it". A detour usually passes 50–150 m from the place it avoids.
 */
export const AVOIDED_MAX_M = 150;

/** Every dimension where the vehicle is over the limit (same rules as the map). */
export function blockReasons(
  r: RoadRestrictionLike,
  v: VehicleLimitsLike,
): BlockReason[] {
  const out: BlockReason[] = [];
  if (r.maxheight != null && r.maxheight < v.height)
    out.push({ key: "height", limit: r.maxheight, value: v.height });
  if (r.maxwidth != null && r.maxwidth < v.width)
    out.push({ key: "width", limit: r.maxwidth, value: v.width });
  if (r.maxweight != null && r.maxweight < v.mass)
    out.push({ key: "mass", limit: r.maxweight, value: v.mass });
  if (
    r.maxaxleload != null &&
    v.axle_load_t > 0 &&
    r.maxaxleload < v.axle_load_t
  )
    out.push({ key: "axle", limit: r.maxaxleload, value: v.axle_load_t });
  return out;
}

const REASON_ORDER = { height: 0, width: 1, mass: 2, axle: 3 } as const;

/** Join reasons of several objects: one per dimension, the strictest limit. */
function strictest(lists: BlockReason[][]): BlockReason[] {
  const out: BlockReason[] = [];
  for (const x of lists.flat()) {
    const same = out.find((y) => y.key === x.key);
    if (!same) out.push({ ...x });
    else if (x.limit < same.limit) same.limit = x.limit;
  }
  return out.sort((a, b) => REASON_ORDER[a.key] - REASON_ORDER[b.key]);
}

/** Fast "closest point on the route" in flat metres. */
function routeIndex(coords: LngLat[]) {
  const P = makeProjector(coords[0][1]);
  const pts = coords.map(P.xy);
  const cum = [0];
  for (let i = 1; i < pts.length; i++)
    cum.push(cum[i - 1] + dist(pts[i - 1], pts[i]));
  return {
    P,
    nearest(p: [number, number]) {
      let best = { d: Infinity, along: 0, bearing: 0 };
      for (let i = 0; i + 1 < pts.length; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        // Skip segments that can't beat the current best.
        if (
          p[0] < Math.min(a[0], b[0]) - best.d ||
          p[0] > Math.max(a[0], b[0]) + best.d ||
          p[1] < Math.min(a[1], b[1]) - best.d ||
          p[1] > Math.max(a[1], b[1]) + best.d
        )
          continue;
        const c = closestOnSegment(p, a, b);
        if (c.d < best.d)
          best = {
            d: c.d,
            along: cum[i] + c.t * (cum[i + 1] - cum[i]),
            bearing: segmentBearing(a, b),
          };
      }
      return best;
    },
  };
}

/** Smallest angle between two directions, ignoring which way (0–90°). */
function axisAngle(a: number, b: number) {
  const d = Math.abs(a - b) % 180;
  return Math.min(d, 180 - d);
}

/**
 * Places near the route that the vehicle can't pass, with how far each one is
 * from the route. Sorted by position along the route.
 *
 * - Point places (a bridge over the road, a barrier) are on the route when the
 *   route passes the spot.
 * - Road sections (e.g. a weight limit on a street) are on the route only when
 *   the route drives along them, not when it just crosses them.
 */
export function analyzeRouteBlockers<R extends RestrictionWithPlace>(
  coords: LngLat[],
  nearby: R[],
  vehicle: VehicleLimitsLike,
  maxDistM = AVOIDED_MAX_M,
): RouteBlocker<R>[] {
  if (coords.length < 2) return [];
  const route = routeIndex(coords);
  const { P } = route;
  const [minX, minY, maxX, maxY] = turf.bbox(turf.lineString(coords));
  // Rough box check first (1° lat ≈ 111 km), so far places skip the line math.
  const padLat = maxDistM / 111_000;
  const padLng =
    padLat / Math.max(0.2, Math.cos((((minY + maxY) / 2) * Math.PI) / 180));
  const inBox = ([lng, lat]: LngLat) =>
    lng >= minX - padLng &&
    lng <= maxX + padLng &&
    lat >= minY - padLat &&
    lat <= maxY + padLat;

  const out: RouteBlocker<R>[] = [];
  for (const r of nearby) {
    const parts: PlacePartLike[] = r.parts ?? [r];
    const blocking = parts.filter((p) => blockReasons(p, vehicle).length > 0);
    if (blocking.length === 0) continue;
    const section = blocking
      .filter((p) => (p.line?.length ?? 0) >= 2 && !p.railway && p.role !== "structure")
      .map((p) => p.line!);
    const shape = [[r.lng, r.lat] as LngLat, ...section.flat()];
    if (!shape.some(inBox)) continue;
    const reasons = strictest(blocking.map((p) => blockReasons(p, vehicle)));

    let anchor: LngLat = [r.lng, r.lat];
    let distM: number;
    let alongM: number;
    let onRoute: boolean;
    const pointLike =
      r.kind === "crossing" || r.kind === "barrier" || section.length === 0;
    if (pointLike) {
      const n = route.nearest(P.xy(anchor));
      distM = n.d;
      alongM = n.along;
      onRoute = distM < ON_ROUTE_M;
    } else {
      // Walk the section every ~4 m and see how much of it the route follows.
      let best = { d: Infinity, along: 0 };
      let follow = 0;
      let firstAlong = Infinity;
      let total = 0;
      for (const line of section) {
        const xy = line.map(P.xy);
        for (let i = 0; i + 1 < xy.length; i++) {
          const len = dist(xy[i], xy[i + 1]);
          const steps = Math.max(1, Math.ceil(len / 4));
          const step = len / steps;
          const dir = segmentBearing(xy[i], xy[i + 1]);
          for (let k = 0; k < steps; k++) {
            const t = (k + 0.5) / steps;
            const n = route.nearest([
              xy[i][0] + t * (xy[i + 1][0] - xy[i][0]),
              xy[i][1] + t * (xy[i + 1][1] - xy[i][1]),
            ]);
            total += step;
            if (n.d < best.d) best = n;
            if (n.d < ALONG_M && axisAngle(dir, n.bearing) < 35) {
              follow += step;
              firstAlong = Math.min(firstAlong, n.along);
            }
          }
        }
      }
      distM = best.d;
      onRoute = follow >= Math.min(ALONG_MIN_M, total * 0.5);
      alongM = onRoute ? firstAlong : best.along;
      // Sign in the middle of the longest piece this vehicle can't use.
      const all = blocking.length === parts.length;
      if (!all || r.parts == null) {
        const longest = section
          .map((l) => l.map(P.xy))
          .reduce((a, b) => (lineLength(b) > lineLength(a) ? b : a));
        anchor = P.ll(pointAlong(longest, lineLength(longest) / 2));
      }
    }
    if (distM > maxDistM) continue;
    out.push({
      r: { ...r, lng: anchor[0], lat: anchor[1] },
      reasons,
      distM,
      alongM,
      onRoute,
      ids: r.ids ?? [r.id],
      section,
      gates: reasons.some((x) => x.key === "height") ? (r.gates ?? []) : [],
    });
  }
  return mergeSamePlace(out).sort((a, b) => a.alongM - b.alongM);
}

/**
 * A safety net after buildRestrictionPlaces: places whose signs stand closer
 * than `SAME_PLACE_M` (e.g. parallel lanes of one garage) become one place
 * with the strictest limits.
 */
export function mergeSamePlace<R extends RestrictionWithPlace>(
  list: RouteBlocker<R>[],
  mergeM = SAME_PLACE_M,
): RouteBlocker<R>[] {
  const places: RouteBlocker<R>[] = [];
  // Closest to the route first, so it becomes the place's main point.
  for (const b of [...list].sort((x, y) => x.distM - y.distM)) {
    const p = places.find(
      (q) =>
        turf.distance([q.r.lng, q.r.lat], [b.r.lng, b.r.lat], {
          units: "meters",
        }) < mergeM,
    );
    if (!p) {
      places.push({
        ...b,
        reasons: [...b.reasons],
        ids: [...b.ids],
        section: [...b.section],
        gates: [...b.gates],
      });
      continue;
    }
    p.ids.push(...b.ids);
    p.onRoute ||= b.onRoute;
    p.reasons = strictest([p.reasons, b.reasons]);
    p.section.push(...b.section);
    for (const g of b.gates)
      if (
        !p.gates.some(
          (q) => turf.distance([q.lng, q.lat], [g.lng, g.lat], { units: "meters" }) < 6,
        )
      )
        p.gates.push(g);
    // Prefer a road name ("Опришківська вулиця") over a railway name.
    const pRoad = !p.r.isBridge && !p.r.isTunnel && p.r.name;
    const bRoad = !b.r.isBridge && !b.r.isTunnel && b.r.name;
    p.r = {
      ...p.r,
      name: pRoad || bRoad || p.r.name || b.r.name,
      isBridge: p.r.isBridge || b.r.isBridge,
      isTunnel: p.r.isTunnel || b.r.isTunnel,
    };
  }
  return places;
}

/** A base-route point farther than this (m) from the real route is "another way". */
const DIVERGE_M = 15;

/**
 * Parts of the base route (the route without vehicle limits) that the real
 * route does not follow. Each part starts and ends where the two routes meet.
 */
export function divergentParts(
  base: LngLat[],
  main: LngLat[],
  tolM = DIVERGE_M,
): LngLat[][] {
  if (base.length < 2 || main.length < 2) return [];
  const route = routeIndex(main);
  const far = base.map((c) => route.nearest(route.P.xy(c)).d > tolM);
  const parts: LngLat[][] = [];
  let i = 0;
  while (i < base.length) {
    if (!far[i]) {
      i++;
      continue;
    }
    let j = i;
    while (j + 1 < base.length && far[j + 1]) j++;
    const part = base.slice(Math.max(0, i - 1), Math.min(base.length, j + 2));
    // Tiny wiggles (another lane, a snapped start) are not a detour.
    if (part.length >= 2 && lineLength(part.map(route.P.xy)) >= 60)
      parts.push(part);
    i = j + 1;
  }
  return parts;
}

/**
 * Blockers for the real route, with the real reason of a detour marked.
 * `base` is the same trip for a small car (no vehicle limits). A place the
 * base route passes through, where this vehicle does not fit, is a `cause`.
 * Without `base` the list is just the places near the route.
 */
export function explainDetour<R extends RestrictionWithPlace>(
  main: LngLat[],
  base: LngLat[] | null,
  nearby: R[],
  vehicle: VehicleLimitsLike,
): RouteBlocker<R>[] {
  if (!base || base.length < 2 || main.length < 2)
    return analyzeRouteBlockers(main, nearby, vehicle);
  const causeIds = new Set(
    analyzeRouteBlockers(base, nearby, vehicle, ON_ROUTE_M * 2)
      .filter((b) => b.onRoute)
      .flatMap((b) => b.ids),
  );
  if (causeIds.size === 0) return analyzeRouteBlockers(main, nearby, vehicle);
  return analyzeRouteBlockers(main, nearby, vehicle, Infinity)
    .map((b) => ({
      ...b,
      cause: !b.onRoute && b.ids.some((id) => causeIds.has(id)),
    }))
    .filter((b) => b.cause || b.distM <= AVOIDED_MAX_M);
}

/** The next blocker ahead of the vehicle within `withinM`, or null. */
export function nextBlockerAhead<B extends { alongM: number }>(
  blockers: B[],
  distanceM: number,
  withinM = 250,
): { blocker: B; aheadM: number } | null {
  for (const b of blockers) {
    const ahead = b.alongM - distanceM;
    if (ahead >= -25 && ahead <= withinM)
      return { blocker: b, aheadM: Math.max(0, ahead) };
  }
  return null;
}

/** A pin on the map: one place, or several close places at this zoom. */
export type BlockerGroup<B> = {
  key: string;
  lng: number;
  lat: number;
  /** The most important member: on the route first, then the closest. */
  lead: B;
  members: B[];
};

/** Metres per screen pixel for Mapbox GL (512 px tiles). */
export function metersPerPixel(lat: number, zoom: number) {
  return (40_075_016.686 * Math.cos((lat * Math.PI) / 180)) / (512 * 2 ** zoom);
}

/**
 * Group pins that would overlap on screen at this zoom: zoomed out, close
 * places become one pin with a count; zoomed in, every place has its own pin.
 */
export function groupBlockersForZoom<B extends RouteBlocker>(
  blockers: B[],
  zoom: number,
  radiusPx = 72,
): BlockerGroup<B>[] {
  const groups: { members: B[]; lng: number; lat: number }[] = [];
  for (const b of blockers) {
    const maxM = radiusPx * metersPerPixel(b.r.lat, zoom);
    const g = groups.find(
      (q) =>
        turf.distance([q.lng, q.lat], [b.r.lng, b.r.lat], { units: "meters" }) <
        maxM,
    );
    if (g) g.members.push(b);
    else groups.push({ members: [b], lng: b.r.lng, lat: b.r.lat });
  }
  return groups.map((g) => {
    const lead = [...g.members].sort(
      (a, b) => Number(b.onRoute) - Number(a.onRoute) || a.distM - b.distM,
    )[0];
    const n = g.members.length;
    return {
      key: g.members.map((m) => m.r.id).join("-"),
      lng: g.members.reduce((t, m) => t + m.r.lng, 0) / n,
      lat: g.members.reduce((t, m) => t + m.r.lat, 0) / n,
      lead,
      members: g.members,
    };
  });
}
