/**
 * Geometry for the "drive the route" 3D view.
 *
 * The route is projected to a local metric plane (metres around the route
 * centre). This is accurate enough inside one city and keeps every frame cheap.
 *
 * Vehicle model: every body part is a box whose front and rear points both lie
 * on the route line. On a curve the box is a chord of the curve, so it cuts the
 * inside of the turn, like a real trailer (off-tracking). The union of all box
 * positions along the route is the swept path.
 */

export type LngLat = [number, number];

export interface DriveVehicle {
  length: number;
  width: number;
  height: number;
  /** Articulated semitrailer (WB-40 / WB-50): tractor + trailer. */
  articulated: boolean;
}

export interface BodyPart {
  id: "cab" | "body" | "trailer";
  /** Ring of 5 lng/lat points (closed). */
  ring: LngLat[];
  base: number;
  height: number;
}

/** Look of one detailed model part; the map colours each kind differently. */
export type ModelKind = "paint" | "cargo" | "glass" | "chassis" | "headlight" | "taillight";

export interface ModelPart {
  kind: ModelKind;
  ring: LngLat[];
  base: number;
  height: number;
}

export interface DrivePath {
  /** Total route length, metres. */
  length: number;
  /** Point on the route `s` metres from the start (clamped). */
  pointAt(s: number): LngLat;
  /** Heading in degrees (0 = north, clockwise) between two route distances. */
  bearingBetween(sFrom: number, sTo: number): number;
  /** Route coordinates from the start up to distance `s`. */
  sliceTo(s: number): LngLat[];
  /** Vehicle outline (cab / body / trailer) when the front bumper is at `s`. */
  bodyAt(s: number, v: DriveVehicle): BodyPart[];
  /** Detailed vehicle model for drawing: chassis, paint, glass, cargo, lights. */
  modelAt(s: number, v: DriveVehicle): ModelPart[];
}

const M_PER_DEG_LAT = 110_540;
const M_PER_DEG_LNG_EQ = 111_320;

/** Tractor length used for articulated vehicles, metres. */
export const TRACTOR_LENGTH_M = 6.2;
/** Kingpin (coupling) distance behind the tractor front, metres. */
const KINGPIN_FROM_FRONT_M = 4.6;
const CAB_HEIGHT_M = 3.6;
const DECK_HEIGHT_M = 1.1;

export function buildDrivePath(coords: LngLat[]): DrivePath {
  const pts = dedupe(coords);
  if (pts.length < 2) throw new Error("route needs at least 2 distinct points");

  let lng0 = 0;
  let lat0 = 0;
  for (const [lng, lat] of pts) {
    lng0 += lng;
    lat0 += lat;
  }
  lng0 /= pts.length;
  lat0 /= pts.length;
  const kx = M_PER_DEG_LNG_EQ * Math.cos((lat0 * Math.PI) / 180);
  const ky = M_PER_DEG_LAT;

  const xs = pts.map(([lng]) => (lng - lng0) * kx);
  const ys = pts.map(([, lat]) => (lat - lat0) * ky);
  const cum: number[] = [0];
  for (let i = 1; i < pts.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]));
  }
  const total = cum[cum.length - 1];

  const toLngLat = (x: number, y: number): LngLat => [x / kx + lng0, y / ky + lat0];

  /** Index i such that cum[i] <= s <= cum[i+1]. */
  const segIndex = (s: number) => {
    let lo = 0;
    let hi = cum.length - 2;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (cum[mid] <= s) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  };

  /**
   * Point at distance s in metric coordinates. Beyond the ends the line is
   * extended straight, so a vehicle can start "behind" the first point.
   */
  const xyAt = (s: number): [number, number] => {
    if (s <= 0) {
      const d = cum[1] || 1;
      const ux = (xs[1] - xs[0]) / d;
      const uy = (ys[1] - ys[0]) / d;
      return [xs[0] + ux * s, ys[0] + uy * s];
    }
    if (s >= total) {
      const n = pts.length - 1;
      const d = cum[n] - cum[n - 1] || 1;
      const ux = (xs[n] - xs[n - 1]) / d;
      const uy = (ys[n] - ys[n - 1]) / d;
      return [xs[n] + ux * (s - total), ys[n] + uy * (s - total)];
    }
    const i = segIndex(s);
    const seg = cum[i + 1] - cum[i] || 1;
    const t = (s - cum[i]) / seg;
    return [xs[i] + (xs[i + 1] - xs[i]) * t, ys[i] + (ys[i + 1] - ys[i]) * t];
  };

  /**
   * Box between two route points. `offset` moves it sideways (metres, + is
   * to the left of the driving direction); used for the lights.
   */
  const box = (
    front: [number, number],
    rear: [number, number],
    width: number,
    offset = 0,
  ): LngLat[] => {
    let dx = front[0] - rear[0];
    let dy = front[1] - rear[1];
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    const lx = -dy;
    const ly = dx;
    const fx = front[0] + lx * offset;
    const fy = front[1] + ly * offset;
    const rx = rear[0] + lx * offset;
    const ry = rear[1] + ly * offset;
    const nx = lx * (width / 2);
    const ny = ly * (width / 2);
    const ring: LngLat[] = [
      toLngLat(fx + nx, fy + ny),
      toLngLat(fx - nx, fy - ny),
      toLngLat(rx - nx, ry - ny),
      toLngLat(rx + nx, ry + ny),
    ];
    ring.push(ring[0]);
    return ring;
  };

  return {
    length: total,
    pointAt(s) {
      const [x, y] = xyAt(s);
      return toLngLat(x, y);
    },
    bearingBetween(sFrom, sTo) {
      const [x1, y1] = xyAt(sFrom);
      const [x2, y2] = xyAt(sTo);
      const deg = (Math.atan2(x2 - x1, y2 - y1) * 180) / Math.PI;
      return (deg + 360) % 360;
    },
    sliceTo(s) {
      if (s <= 0) return [pts[0], pts[0]];
      if (s >= total) return pts.slice();
      const i = segIndex(s);
      const out = pts.slice(0, i + 1);
      out.push(this.pointAt(s));
      return out;
    },
    bodyAt(s, v) {
      if (!v.articulated) {
        return [
          {
            id: "body",
            ring: box(xyAt(s), xyAt(s - v.length), v.width),
            base: 0.3,
            height: Math.max(v.height, 1),
          },
        ];
      }
      const tractorLen = Math.min(TRACTOR_LENGTH_M, v.length * 0.45);
      const kingpin = Math.min(KINGPIN_FROM_FRONT_M, tractorLen * 0.8);
      const trailerLen = Math.max(v.length - kingpin, 1);
      return [
        {
          id: "cab",
          ring: box(xyAt(s), xyAt(s - tractorLen), v.width),
          base: 0.3,
          height: Math.min(CAB_HEIGHT_M, v.height),
        },
        {
          id: "trailer",
          ring: box(xyAt(s - kingpin + 0.4), xyAt(s - kingpin - trailerLen), v.width),
          base: DECK_HEIGHT_M,
          height: Math.max(v.height, DECK_HEIGHT_M + 0.5),
        },
      ];
    },
    modelAt(s, v) {
      const parts: ModelPart[] = [];
      const W = v.width;
      const H = Math.max(v.height, 1);
      const L = v.length;
      /** Part from `a` to `b` metres behind the front bumper. */
      const add = (
        kind: ModelKind,
        a: number,
        b: number,
        wScale: number,
        base: number,
        top: number,
        offset = 0,
      ) => {
        if (b - a < 0.05 || top - base < 0.02) return;
        parts.push({ kind, ring: box(xyAt(s - a), xyAt(s - b), W * wScale, offset), base, height: top });
      };
      const lamps = (kind: "headlight" | "taillight", a: number, base: number) => {
        const off = W / 2 - 0.32;
        const wScale = 0.3 / W;
        add(kind, a, a + 0.14, wScale, base, base + 0.26, off);
        add(kind, a, a + 0.14, wScale, base, base + 0.26, -off);
      };
      /** Truck cab: painted lower part, glass band, painted roof. */
      const cab = (len: number, h: number) => {
        add("paint", 0, len, 1, 0.45, h * 0.55);
        add("glass", 0.04, len - 0.12, 0.97, h * 0.55, h * 0.86);
        add("paint", 0.02, len, 1, h * 0.86, h);
        lamps("headlight", -0.04, 0.7);
      };

      if (v.articulated) {
        const tractorLen = Math.min(TRACTOR_LENGTH_M, L * 0.45);
        const kingpin = Math.min(KINGPIN_FROM_FRONT_M, tractorLen * 0.8);
        const trailerLen = Math.max(L - kingpin, 1);
        const cabLen = Math.min(2.4, tractorLen * 0.4);
        add("chassis", 0.2, tractorLen - 0.1, 0.9, 0.3, 1.1);
        cab(cabLen, Math.min(CAB_HEIGHT_M, H));
        const tf = kingpin - 0.4;
        const tr = kingpin + trailerLen;
        add("chassis", tf + 0.3, tr - 0.3, 0.9, 0.5, DECK_HEIGHT_M + 0.05);
        add("cargo", tf, tr, 1, DECK_HEIGHT_M + 0.05, Math.max(H, DECK_HEIGHT_M + 0.5));
        lamps("taillight", tr - 0.1, 0.85);
      } else if (L >= 7.5) {
        const cabLen = Math.min(2.4, L * 0.25);
        const cabH = Math.min(H, 3.3);
        add("chassis", 0.2, L - 0.3, 0.9, 0.25, 1.0);
        cab(cabLen, cabH);
        add("cargo", cabLen + 0.25, L, 1, 1.0, H);
        lamps("taillight", L - 0.1, 0.8);
      } else {
        // Car or van.
        const bodyTop = 0.5 + (H - 0.5) * 0.45;
        add("chassis", 0.15, L - 0.15, 0.94, 0.08, 0.5);
        add("paint", 0, L, 1, 0.5, bodyTop);
        add("glass", L * 0.28, L * 0.82, 0.9, bodyTop, H - 0.08);
        add("paint", L * 0.3, L * 0.8, 0.88, H - 0.08, H);
        lamps("headlight", -0.04, 0.55);
        lamps("taillight", L - 0.1, 0.55);
      }
      return parts;
    },
  };
}

/**
 * Swept-path footprints sampled along the route. Each feature carries `d`, the
 * front distance at that moment, so the map can show only `d <= progress`.
 */
export function buildSweptPath(
  path: DrivePath,
  v: DriveVehicle,
  maxSamples = 3000,
): GeoJSON.FeatureCollection<GeoJSON.Polygon, { d: number }> {
  const step = Math.max(1.5, path.length / maxSamples);
  const features: GeoJSON.Feature<GeoJSON.Polygon, { d: number }>[] = [];
  for (let s = v.length; s <= path.length + 1e-6; s += step) {
    for (const part of path.bodyAt(s, v)) {
      features.push({
        type: "Feature",
        geometry: { type: "Polygon", coordinates: [part.ring] },
        properties: { d: Math.round(s * 10) / 10 },
      });
    }
  }
  return { type: "FeatureCollection", features };
}

/** Body parts as a FeatureCollection for a fill-extrusion layer. */
export function bodyToGeoJSON(
  parts: BodyPart[],
): GeoJSON.FeatureCollection<GeoJSON.Polygon, { part: string; base: number; height: number }> {
  return {
    type: "FeatureCollection",
    features: parts.map((p) => ({
      type: "Feature",
      geometry: { type: "Polygon", coordinates: [p.ring] },
      properties: { part: p.id, base: p.base, height: p.height },
    })),
  };
}

/**
 * Detailed model as a FeatureCollection. `beam` adds a Point feature (kind
 * "beam") ahead of the vehicle for the night headlight glow.
 */
export function modelToGeoJSON(
  parts: ModelPart[],
  beam?: LngLat,
): GeoJSON.FeatureCollection<GeoJSON.Polygon | GeoJSON.Point, { kind: string; base: number; height: number }> {
  const features: GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.Point, { kind: string; base: number; height: number }>[] =
    parts.map((p) => ({
      type: "Feature",
      geometry: { type: "Polygon", coordinates: [p.ring] },
      properties: { kind: p.kind, base: p.base, height: p.height },
    }));
  if (beam) {
    features.push({
      type: "Feature",
      geometry: { type: "Point", coordinates: beam },
      properties: { kind: "beam", base: 0, height: 0 },
    });
  }
  return { type: "FeatureCollection", features };
}

/** Shortest signed difference between two angles, degrees in (-180, 180]. */
export function angleDelta(from: number, to: number): number {
  let d = ((to - from) % 360 + 540) % 360 - 180;
  if (d === -180) d = 180;
  return d;
}

function dedupe(coords: LngLat[]): LngLat[] {
  const out: LngLat[] = [];
  for (const c of coords) {
    const last = out[out.length - 1];
    if (!last || last[0] !== c[0] || last[1] !== c[1]) out.push(c);
  }
  return out;
}
