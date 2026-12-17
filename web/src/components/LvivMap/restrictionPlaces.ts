import type { RestrictionPoint } from "./types";

/**
 * OSM often stores one real obstacle as many objects. A railway bridge over a
 * street is one way per track (each with `maxheight`), and the street under it
 * is split into pieces that all repeat the same `maxheight` up to the next
 * crossroads. This module joins those objects into real places:
 *
 * - "crossing": a bridge over a road. The obstacle is the spot under the
 *   bridge; the tagged road pieces are the closed section that leads to it.
 * - "barrier": a height barrier (`barrier=height_restrictor`).
 * - "tunnel":  a tunnel or covered passage; its mouths are the obstacles.
 * - "road":    a road section with a limit (e.g. weight) and no single spot.
 */

type XY = [number, number];

export type PlaceKind = "crossing" | "barrier" | "tunnel" | "road";

/** A 3D height gate: a striped beam across the road at the limit height. */
export type Gate = {
  lng: number;
  lat: number;
  /** Road direction at the gate, degrees clockwise from north. */
  bearing: number;
  /** Road width (m), so the beam spans the whole road. */
  widthM: number;
};

/** One OSM object inside a place, with its own limits. */
export type PlacePart = RestrictionPoint & {
  role: "road" | "structure" | "barrier";
};

export type RestrictionPlace = RestrictionPoint & {
  /** Stable key: the sorted OSM ids. */
  key: string;
  ids: number[];
  kind: PlaceKind;
  parts: PlacePart[];
  gates: Gate[];
  /** Road direction at the place, degrees clockwise from north. */
  bearing: number;
  /** What stands over the road at a "crossing". */
  structure?: "rail" | "bridge";
};

/** Road pieces whose ends are this close (m) are one road. */
export const JOIN_M = 3;
/** A bridge this close (m) to a road piece limits that road. */
export const STRUCTURE_M = 15;
/** Parallel tracks this close (m) are one railway bridge. */
export const TRACKS_M = 25;
/** A barrier node this close (m) to a road piece stands on that road. */
const BARRIER_M = 10;

// ─── Flat geometry in metres (fine at city scale) ───────────────────────────

const EARTH_R = 6_371_008.8;
const RAD = Math.PI / 180;

export function makeProjector(lat0: number) {
  const kx = EARTH_R * RAD * Math.cos(lat0 * RAD);
  const ky = EARTH_R * RAD;
  return {
    xy: (p: XY): XY => [p[0] * kx, p[1] * ky],
    ll: (p: XY): XY => [p[0] / kx, p[1] / ky],
  };
}

export const dist = (a: XY, b: XY) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Closest point to `p` on segment a–b. */
export function closestOnSegment(p: XY, a: XY, b: XY) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  const t =
    len2 === 0
      ? 0
      : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
  const pt: XY = [a[0] + t * dx, a[1] + t * dy];
  return { pt, t, d: dist(p, pt) };
}

/** Closest point to `p` on a polyline, with the segment index. */
export function closestOnLine(p: XY, line: XY[]) {
  let best = { pt: line[0], d: dist(p, line[0]), seg: 0 };
  for (let i = 0; i + 1 < line.length; i++) {
    const c = closestOnSegment(p, line[i], line[i + 1]);
    if (c.d < best.d) best = { pt: c.pt, d: c.d, seg: i };
  }
  return best;
}

function segmentIntersection(a: XY, b: XY, c: XY, d: XY): XY | null {
  const r: XY = [b[0] - a[0], b[1] - a[1]];
  const s: XY = [d[0] - c[0], d[1] - c[1]];
  const den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den;
  const u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return [a[0] + t * r[0], a[1] + t * r[1]];
}

/** Direction of segment a→b, degrees clockwise from north. */
export function segmentBearing(a: XY, b: XY) {
  return ((Math.atan2(b[0] - a[0], b[1] - a[1]) / RAD) + 360) % 360;
}

export function lineLength(line: XY[]) {
  let m = 0;
  for (let i = 0; i + 1 < line.length; i++) m += dist(line[i], line[i + 1]);
  return m;
}

/** Point `m` metres along a polyline. */
export function pointAlong(line: XY[], m: number): XY {
  let left = m;
  for (let i = 0; i + 1 < line.length; i++) {
    const seg = dist(line[i], line[i + 1]);
    if (left <= seg && seg > 0) {
      const t = left / seg;
      return [
        line[i][0] + t * (line[i + 1][0] - line[i][0]),
        line[i][1] + t * (line[i + 1][1] - line[i][1]),
      ];
    }
    left -= seg;
  }
  return line[line.length - 1];
}

/** Middle of a [lng, lat] line, measured along it (not the box centre). */
export function lineMidpoint(line: [number, number][]): [number, number] {
  if (line.length === 1) return line[0];
  const P = makeProjector(line[0][1]);
  const xy = line.map(P.xy);
  return P.ll(pointAlong(xy, lineLength(xy) / 2));
}

/** Closest pair of points between two polylines (vertex-to-line both ways). */
function closestBetween(a: XY[], b: XY[]) {
  let best = { onA: a[0], onB: b[0], d: Infinity };
  for (const p of a) {
    const c = closestOnLine(p, b);
    if (c.d < best.d) best = { onA: p, onB: c.pt, d: c.d };
  }
  for (const p of b) {
    const c = closestOnLine(p, a);
    if (c.d < best.d) best = { onA: c.pt, onB: p, d: c.d };
  }
  return best;
}

const mean = (pts: XY[]): XY => [
  pts.reduce((t, p) => t + p[0], 0) / pts.length,
  pts.reduce((t, p) => t + p[1], 0) / pts.length,
];

// ─── Road width ─────────────────────────────────────────────────────────────

const CLASS_WIDTH_M: Record<string, number> = {
  motorway: 14,
  trunk: 12,
  primary: 11,
  secondary: 9,
  tertiary: 8,
  unclassified: 6,
  residential: 6.5,
  living_street: 5.5,
  pedestrian: 6,
  service: 4.5,
};

/** Road width (m) from `width`, else from `lanes`, else from the road class. */
export function estimateRoadWidth(tags: Record<string, string | undefined>) {
  const w = parseFloat((tags.width ?? "").replace(",", "."));
  if (w > 1.5 && w < 40) return w;
  const lanes = parseInt(tags.lanes ?? "", 10);
  if (lanes > 0 && lanes < 10) return lanes * 3.25 + 1;
  return CLASS_WIDTH_M[tags.highway ?? ""] ?? 6;
}

// ─── Grouping ───────────────────────────────────────────────────────────────

class UnionFind {
  private p: number[];
  constructor(n: number) {
    this.p = Array.from({ length: n }, (_, i) => i);
  }
  find(i: number): number {
    while (this.p[i] !== i) i = this.p[i] = this.p[this.p[i]];
    return i;
  }
  union(a: number, b: number) {
    this.p[this.find(a)] = this.find(b);
  }
  groups(): number[][] {
    const m = new Map<number, number[]>();
    this.p.forEach((_, i) => {
      const r = this.find(i);
      m.set(r, [...(m.get(r) ?? []), i]);
    });
    return [...m.values()];
  }
}

const minOrNull = (xs: (number | null | undefined)[]) => {
  const v = xs.filter((x): x is number => x != null);
  return v.length ? Math.min(...v) : null;
};

/** Road direction (degrees) at the point of `lines` closest to `p`. */
function bearingAt(p: XY, lines: XY[][]) {
  let best = { d: Infinity, bearing: 0, line: 0 };
  lines.forEach((line, li) => {
    const c = closestOnLine(p, line);
    if (c.d < best.d)
      best = {
        d: c.d,
        bearing: segmentBearing(line[c.seg], line[c.seg + 1] ?? line[c.seg]),
        line: li,
      };
  });
  return best;
}

/**
 * Join raw restriction objects into real places (see the top of this file).
 * Pure function; `points` come from the Overpass layer query.
 */
export function buildRestrictionPlaces(
  points: RestrictionPoint[],
): RestrictionPlace[] {
  if (points.length === 0) return [];
  const P = makeProjector(points[0].lat);
  const isLine = (p: RestrictionPoint) => (p.line?.length ?? 0) >= 2;
  const roads = points.filter((p) => isLine(p) && !p.railway);
  const rails = points.filter((p) => isLine(p) && p.railway);
  const nodes = points.filter((p) => !isLine(p));
  const roadXY = roads.map((r) => r.line!.map(P.xy));
  const railXY = rails.map((r) => r.line!.map(P.xy));

  // 1. Road pieces that touch end-to-vertex are one road.
  const ends = (l: XY[]) => [l[0], l[l.length - 1]];
  const touches = (a: XY[], b: XY[]) =>
    ends(a).some((e) => b.some((v) => dist(e, v) < JOIN_M)) ||
    ends(b).some((e) => a.some((v) => dist(e, v) < JOIN_M));
  const roadUF = new UnionFind(roads.length);
  for (let i = 0; i < roads.length; i++)
    for (let j = i + 1; j < roads.length; j++)
      if (
        dist(roadXY[i][0], roadXY[j][0]) < 3000 &&
        touches(roadXY[i], roadXY[j])
      )
        roadUF.union(i, j);
  const comps = roadUF.groups();
  const compOf = new Map<number, number>();
  comps.forEach((c, ci) => c.forEach((i) => compOf.set(i, ci)));

  // 2. Parallel tracks are one railway bridge.
  const railUF = new UnionFind(rails.length);
  for (let i = 0; i < rails.length; i++)
    for (let j = i + 1; j < rails.length; j++)
      if (closestBetween(railXY[i], railXY[j]).d < TRACKS_M) railUF.union(i, j);
  const bridges = railUF.groups();

  // 3. Find where each bridge crosses a road (or nearly touches it).
  const links = comps.map(() => [] as { pt: XY; rails: number[] }[]);
  const linkedBridge = new Set<number>();
  bridges.forEach((tracks, bi) => {
    for (const [ci, comp] of comps.entries()) {
      const hits: XY[] = [];
      let near: { pt: XY; d: number } | null = null;
      for (const ti of tracks)
        for (const ri of comp) {
          const a = railXY[ti];
          const b = roadXY[ri];
          for (let s = 0; s + 1 < a.length; s++)
            for (let k = 0; k + 1 < b.length; k++) {
              const x = segmentIntersection(a[s], a[s + 1], b[k], b[k + 1]);
              if (x) hits.push(x);
            }
          const c = closestBetween(a, b);
          if (c.d < STRUCTURE_M && (!near || c.d < near.d))
            near = { pt: c.onB, d: c.d };
        }
      if (hits.length || near) {
        links[ci].push({ pt: hits.length ? mean(hits) : near!.pt, rails: tracks });
        linkedBridge.add(bi);
      }
    }
  });

  // 4. Barrier nodes that stand on a tagged road.
  const nodeLinks = comps.map(() => [] as { pt: XY; node: number }[]);
  const linkedNode = new Set<number>();
  nodes.forEach((n, ni) => {
    const p = P.xy([n.lng, n.lat]);
    let best: { ci: number; pt: XY; d: number } | null = null;
    roadXY.forEach((l, ri) => {
      const c = closestOnLine(p, l);
      if (c.d < BARRIER_M && (!best || c.d < best.d))
        best = { ci: compOf.get(ri)!, pt: c.pt, d: c.d };
    });
    if (best) {
      const b = best as { ci: number; pt: XY };
      nodeLinks[b.ci].push({ pt: b.pt, node: ni });
      linkedNode.add(ni);
    }
  });

  const places: RestrictionPlace[] = [];
  const toGate = (pt: XY, lines: XY[][], widths: number[]): Gate => {
    const b = bearingAt(pt, lines);
    const [lng, lat] = P.ll(pt);
    return { lng, lat, bearing: b.bearing, widthM: widths[b.line] ?? 6 };
  };

  // 5. One place per road (with the bridge or barrier on it, if any).
  comps.forEach((comp, ci) => {
    const lines = comp.map((i) => roadXY[i]);
    const widths = comp.map((i) => roads[i].roadWidthM ?? 6);
    const railIdx = [...new Set(links[ci].flatMap((l) => l.rails))];
    const parts: PlacePart[] = [
      ...comp.map((i) => ({ ...roads[i], role: "road" as const })),
      ...railIdx.map((i) => ({ ...rails[i], role: "structure" as const })),
      ...nodeLinks[ci].map((l) => ({ ...nodes[l.node], role: "barrier" as const })),
    ];
    const spots = [...links[ci].map((l) => l.pt), ...nodeLinks[ci].map((l) => l.pt)];
    const kind: PlaceKind = links[ci].length
      ? "crossing"
      : nodeLinks[ci].length
        ? "barrier"
        : comp.every((i) => roads[i].isTunnel || roads[i].isCovered)
          ? "tunnel"
          : "road";
    let anchor: XY;
    if (spots.length) anchor = spots[0];
    else {
      const longest = lines.reduce((a, b) => (lineLength(b) > lineLength(a) ? b : a));
      anchor = pointAlong(longest, lineLength(longest) / 2);
    }
    let gates: Gate[] = [];
    if (parts.some((p) => p.maxheight != null)) {
      if (spots.length) gates = spots.map((s) => toGate(s, lines, widths));
      else {
        // Tunnel mouths / ends of the section: ends no other piece touches.
        const open = lines.flatMap((l, li) =>
          ends(l).filter(
            (e) => !lines.some((o, oi) => oi !== li && o.some((v) => dist(e, v) < JOIN_M)),
          ),
        );
        gates = (open.length >= 1 && open.length <= 2 ? open : [anchor]).map((s) =>
          toGate(s, lines, widths),
        );
      }
    }
    places.push(
      makePlace(parts, kind, P.ll(anchor), bearingAt(anchor, lines).bearing, gates, {
        structure: railIdx.length ? "rail" : undefined,
        anchorXY: anchor,
        P,
      }),
    );
  });

  // 6. Bridges over a road that has no tags of its own.
  bridges.forEach((tracks, bi) => {
    if (linkedBridge.has(bi)) return;
    const lines = tracks.map((i) => railXY[i]);
    const longest = lines.reduce((a, b) => (lineLength(b) > lineLength(a) ? b : a));
    const anchor = pointAlong(longest, lineLength(longest) / 2);
    const bearing = (bearingAt(anchor, lines).bearing + 90) % 360;
    const parts = tracks.map((i) => ({ ...rails[i], role: "structure" as const }));
    const [lng, lat] = P.ll(anchor);
    const gates = parts.some((p) => p.maxheight != null)
      ? [{ lng, lat, bearing, widthM: 8 }]
      : [];
    places.push(
      makePlace(parts, "crossing", [lng, lat], bearing, gates, {
        structure: "rail",
        anchorXY: anchor,
        P,
      }),
    );
  });

  // 7. Barriers on roads that have no tags of their own.
  nodes.forEach((n, ni) => {
    if (linkedNode.has(ni)) return;
    const gates =
      n.maxheight != null ? [{ lng: n.lng, lat: n.lat, bearing: 0, widthM: 4 }] : [];
    places.push(
      makePlace([{ ...n, role: "barrier" }], "barrier", [n.lng, n.lat], 0, gates, {
        anchorXY: P.xy([n.lng, n.lat]),
        P,
      }),
    );
  });

  return places;
}

function makePlace(
  parts: PlacePart[],
  kind: PlaceKind,
  [lng, lat]: [number, number],
  bearing: number,
  gates: Gate[],
  opts: {
    structure?: "rail" | "bridge";
    anchorXY: XY;
    P: ReturnType<typeof makeProjector>;
  },
): RestrictionPlace {
  const ids = parts.map((p) => p.id).sort((a, b) => a - b);
  // Lead = the piece closest to the anchor (the one under the bridge).
  const roadsFirst = [...parts].sort((a, b) => {
    const da = a.line ? closestOnLine(opts.anchorXY, a.line.map(opts.P.xy)).d : 0;
    const db = b.line ? closestOnLine(opts.anchorXY, b.line.map(opts.P.xy)).d : 0;
    return Number(a.role !== "road") - Number(b.role !== "road") || da - db;
  });
  const lead = roadsFirst[0];
  const roadName = parts.find((p) => p.role === "road" && p.name)?.name;
  return {
    id: lead.id,
    lng,
    lat,
    maxheight: minOrNull(parts.map((p) => p.maxheight)),
    maxweight: minOrNull(parts.map((p) => p.maxweight)),
    maxwidth: minOrNull(parts.map((p) => p.maxwidth)),
    maxaxleload: minOrNull(parts.map((p) => p.maxaxleload)),
    name: roadName ?? parts.find((p) => p.name)?.name ?? "",
    isTunnel: parts.some((p) => p.isTunnel || p.isCovered),
    isBridge: kind === "crossing" || parts.some((p) => p.isBridge && p.role === "road"),
    highway: lead.highway,
    roadWidthM: lead.roadWidthM,
    key: ids.join("-"),
    ids,
    kind,
    parts,
    gates,
    bearing,
    structure:
      opts.structure ??
      (parts.some((p) => p.isBridge && p.role === "road") ? "bridge" : undefined),
  };
}
