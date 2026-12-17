import { describe, expect, it } from "vitest";
import * as turf from "@turf/turf";
import {
  buildRestrictionPlaces,
  estimateRoadWidth,
  lineMidpoint,
} from "./restrictionPlaces";
import { analyzeRouteBlockers } from "./routeBlockers";
import type { RestrictionPoint } from "./types";

type L = [number, number][];

function way(
  id: number,
  line: L,
  tags: Partial<RestrictionPoint> = {},
): RestrictionPoint {
  const [lng, lat] = lineMidpoint(line);
  return {
    id,
    lng,
    lat,
    maxheight: null,
    maxweight: null,
    maxwidth: null,
    maxaxleload: null,
    name: "",
    isTunnel: false,
    isBridge: false,
    line,
    ...tags,
  };
}

// Real OSM shapes (Lviv, Dec 2026).
// Опришківська: 4 railway tracks over the street + 3 street pieces, all 3.5 m.
const rail = { railway: "rail", isBridge: true, maxheight: 3.5 };
const opr = {
  highway: "secondary",
  maxheight: 3.5,
  name: "Опришківська вулиця",
  roadWidthM: 7.5,
};
const OPRYSHKIVSKA = [
  way(132698507, [[24.0416012, 49.8523221], [24.0417017, 49.8523309], [24.0421078, 49.8523664]], { ...rail, name: "Львів - Красне" }),
  way(178289981, [[24.0415879, 49.8522803], [24.0421254, 49.852331]], rail),
  way(178289983, [[24.0415879, 49.8523653], [24.0420817, 49.8524106]], { ...rail, name: "Львів - Красне" }),
  way(178289984, [[24.041582, 49.8524073], [24.0420628, 49.8524518]], rail),
  way(467421759, [[24.0418442, 49.8523267], [24.0417732, 49.8524483]], opr),
  way(158551378, [[24.0417732, 49.8524483], [24.0413801, 49.8532602], [24.0412635, 49.8534388], [24.0412547, 49.8534529]], opr),
  way(1569532700, [[24.0412547, 49.8534529], [24.04117, 49.853589], [24.0411566, 49.8536105], [24.0411159, 49.8536589]], { ...opr, roadWidthM: 10.75 }),
];

// Білоруська: the street piece stops ~2 m before the tracks (no real crossing).
const bil = { highway: "residential", maxheight: 2.3, name: "Білоруська вулиця" };
const BILORUSKA = [
  way(151377273, [[24.0092996, 49.8570718], [24.0094369, 49.8570151]], { railway: "rail", isBridge: true, maxheight: 2.3 }),
  way(178284763, [[24.0094133, 49.8570836], [24.0095641, 49.8570167]], { railway: "rail", isBridge: true, maxheight: 2.3 }),
  way(1486049767, [[24.0093841, 49.8570585], [24.0096814, 49.8571098]], bil),
  way(151377185, [[24.0096814, 49.8571098], [24.0116177, 49.8571527], [24.0121276, 49.8572837]], bil),
];

// Городоцька: a 10 t road bridge, then (after an 11 m gap) a 20 t street in 3 pieces.
const hor = { highway: "primary", name: "Городоцька вулиця" };
const HORODOTSKA = [
  way(158821531, [[23.9736742, 49.8316163], [23.9729898, 49.8314985]], { ...hor, maxweight: 10, isBridge: true }),
  way(790953982, [[23.9728344, 49.8314712], [23.9721502, 49.8313508]], { ...hor, maxweight: 20 }),
  way(195279982, [[23.9721502, 49.8313508], [23.9712263, 49.8311798], [23.9710664, 49.8311526]], { ...hor, maxweight: 20 }),
  way(1079458708, [[23.9710664, 49.8311526], [23.9708846, 49.8311212]], { ...hor, maxweight: 20 }),
];

const m = (a: [number, number], b: [number, number]) =>
  turf.distance(a, b, { units: "meters" });

describe("buildRestrictionPlaces", () => {
  it("makes one place for a railway bridge over a tagged street", () => {
    const places = buildRestrictionPlaces(OPRYSHKIVSKA);
    expect(places).toHaveLength(1);
    const [p] = places;
    expect(p.kind).toBe("crossing");
    expect(p.structure).toBe("rail");
    expect(p.ids).toHaveLength(7);
    expect(p.name).toBe("Опришківська вулиця");
    expect(p.maxheight).toBe(3.5);
    // The sign stands under the bridge, not at the street pieces' middles.
    expect(m([p.lng, p.lat], [24.04181, 49.85238])).toBeLessThan(6);
    // One gate across the street, along its direction (~NNW–SSE).
    expect(p.gates).toHaveLength(1);
    const b = p.gates[0].bearing % 180;
    expect(b).toBeGreaterThan(140);
    expect(b).toBeLessThan(170);
    expect(p.gates[0].widthM).toBe(7.5);
    // The lead object is the street piece under the bridge.
    expect(p.id).toBe(467421759);
  });

  it("links a bridge that only nearly touches the street", () => {
    const [p, ...rest] = buildRestrictionPlaces(BILORUSKA);
    expect(rest).toHaveLength(0);
    expect(p.kind).toBe("crossing");
    expect(p.maxheight).toBe(2.3);
    expect(m([p.lng, p.lat], [24.00938, 49.85706])).toBeLessThan(5);
  });

  it("joins a split street, but keeps a separate bridge apart", () => {
    const places = buildRestrictionPlaces(HORODOTSKA);
    expect(places).toHaveLength(2);
    const bridge = places.find((p) => p.ids.includes(158821531))!;
    const street = places.find((p) => p.ids.includes(790953982))!;
    expect(bridge.ids).toEqual([158821531]);
    expect(bridge.isBridge).toBe(true);
    expect(street.ids).toHaveLength(3);
    expect(street.kind).toBe("road");
    // No height limit → no 3D gate.
    expect(street.gates).toEqual([]);
  });

  it("puts gates at both mouths of a tunnel", () => {
    const [p] = buildRestrictionPlaces([
      way(1, [[24.0, 49.84], [24.0004, 49.84]], { highway: "service", maxheight: 3, isTunnel: true }),
    ]);
    expect(p.kind).toBe("tunnel");
    expect(p.gates).toHaveLength(2);
  });

  it("keeps a barrier on an untagged road as its own place", () => {
    const [p] = buildRestrictionPlaces([
      { ...way(9, [[24.05198, 49.82595]]), line: undefined, maxheight: 2.35 },
    ]);
    expect(p.kind).toBe("barrier");
    expect(p.gates).toHaveLength(1);
  });
});

describe("estimateRoadWidth", () => {
  it("uses width, then lanes, then the road class", () => {
    expect(estimateRoadWidth({ width: "7,5" })).toBe(7.5);
    expect(estimateRoadWidth({ lanes: "2", highway: "primary" })).toBe(7.5);
    expect(estimateRoadWidth({ highway: "service" })).toBe(4.5);
  });
});

describe("analyzeRouteBlockers with places", () => {
  const truck = { height: 4.1, width: 2.5, mass: 25, axle_load_t: 8 };
  const places = buildRestrictionPlaces([...OPRYSHKIVSKA, ...HORODOTSKA]);

  it("finds the bridge when the route goes under it", () => {
    // North → south along Опришківська, under the bridge.
    const route: L = [
      [24.0411159, 49.8536589],
      [24.0412547, 49.8534529],
      [24.0417732, 49.8524483],
      [24.0418442, 49.8523267],
      [24.0419, 49.8519],
    ];
    const [b, ...rest] = analyzeRouteBlockers(route, places, truck);
    expect(rest).toHaveLength(0);
    expect(b.onRoute).toBe(true);
    expect(b.reasons).toEqual([{ key: "height", limit: 3.5, value: 4.1 }]);
    expect(b.section).toHaveLength(3);
    expect(b.gates).toHaveLength(1);
    // The alert comes at the bridge, ~150 m from the start.
    expect(b.alongM).toBeGreaterThan(130);
    expect(b.alongM).toBeLessThan(170);
  });

  it("says the route avoids the bridge when it only crosses the street", () => {
    // East → west across Опришківська at the crossroads, 150 m from the bridge.
    const route: L = [
      [24.0418, 49.8536],
      [24.0405, 49.8537],
    ];
    const [b] = analyzeRouteBlockers(route, places, truck);
    expect(b.onRoute).toBe(false);
    expect(b.distM).toBeGreaterThan(100);
  });

  it("does not count a street the route only crosses", () => {
    // North → south across Городоцька's 20 t pieces.
    const route: L = [
      [23.9716, 49.8320],
      [23.9716, 49.8305],
    ];
    const street = analyzeRouteBlockers(route, places, truck).find((b) =>
      b.ids.includes(195279982),
    )!;
    expect(street.onRoute).toBe(false);
    expect(street.distM).toBeLessThan(2);
  });

  it("counts a street the route drives along, and only the pieces that block", () => {
    const route: L = [
      [23.9708846, 49.8311212],
      [23.9710664, 49.8311526],
      [23.9712263, 49.8311798],
      [23.9721502, 49.8313508],
      [23.9728344, 49.8314712],
      [23.9729898, 49.8314985],
      [23.9736742, 49.8316163],
    ];
    const mid = { ...truck, mass: 15 };
    const list = analyzeRouteBlockers(route, places, mid);
    // 15 t fits the 20 t street; only the 10 t bridge blocks.
    expect(list).toHaveLength(1);
    expect(list[0].ids).toEqual([158821531]);
    expect(list[0].onRoute).toBe(true);
    expect(list[0].reasons).toEqual([{ key: "mass", limit: 10, value: 15 }]);
    expect(list[0].gates).toEqual([]);
  });

  it("skips the place when the vehicle fits", () => {
    const van = { height: 3, width: 2, mass: 3, axle_load_t: 0 };
    expect(
      analyzeRouteBlockers([[24.0411, 49.8536], [24.0419, 49.8519]], places, van),
    ).toEqual([]);
  });
});
