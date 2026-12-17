import { describe, expect, it } from "vitest";
import {
  analyzeRouteBlockers,
  blockReasons,
  divergentParts,
  explainDetour,
  groupBlockersForZoom,
  nextBlockerAhead,
} from "./routeBlockers";

const truck = { height: 4.1, width: 2.5, mass: 12, axle_load_t: 8 };

function restr(
  over: Partial<Parameters<typeof blockReasons>[0]> & {
    lng: number;
    lat: number;
    id?: number;
    name?: string;
  },
) {
  return {
    id: over.id ?? 1,
    name: "",
    maxheight: null,
    maxwidth: null,
    maxweight: null,
    maxaxleload: null,
    isBridge: false,
    isTunnel: false,
    ...over,
  };
}

// A straight east-west route, about 715 m long at Lviv's latitude.
const route: [number, number][] = [
  [24.0, 49.84],
  [24.01, 49.84],
];

describe("blockReasons", () => {
  it("lists every dimension over the limit", () => {
    const r = restr({ lng: 0, lat: 0, maxheight: 3, maxweight: 10 });
    expect(blockReasons(r, truck).map((x) => x.key)).toEqual([
      "height",
      "mass",
    ]);
  });

  it("is empty when the vehicle fits", () => {
    expect(
      blockReasons(restr({ lng: 0, lat: 0, maxheight: 4.5 }), truck),
    ).toEqual([]);
  });

  it("ignores axle load when the vehicle has none", () => {
    const r = restr({ lng: 0, lat: 0, maxaxleload: 6 });
    expect(blockReasons(r, { ...truck, axle_load_t: 0 })).toEqual([]);
  });
});

describe("analyzeRouteBlockers", () => {
  it("marks a restriction on the line as on the route", () => {
    const [b] = analyzeRouteBlockers(
      route,
      [restr({ lng: 24.005, lat: 49.84, maxheight: 3 })],
      truck,
    );
    expect(b.onRoute).toBe(true);
    expect(b.distM).toBeLessThan(1);
    expect(b.alongM).toBeGreaterThan(340);
    expect(b.alongM).toBeLessThan(380);
  });

  it("marks a restriction beside the line as avoided, with its distance", () => {
    // 0.0003° of latitude ≈ 33 m north of the route.
    const [b] = analyzeRouteBlockers(
      route,
      [restr({ lng: 24.005, lat: 49.8403, maxheight: 3 })],
      truck,
    );
    expect(b.onRoute).toBe(false);
    expect(b.distM).toBeGreaterThan(30);
    expect(b.distM).toBeLessThan(36);
  });

  it("skips restrictions the vehicle fits and sorts by position", () => {
    const list = [
      restr({ id: 1, lng: 24.008, lat: 49.84, maxheight: 3 }),
      restr({ id: 2, lng: 24.004, lat: 49.84, maxheight: 5 }),
      restr({ id: 3, lng: 24.002, lat: 49.84, maxwidth: 2 }),
    ];
    expect(analyzeRouteBlockers(route, list, truck).map((b) => b.r.id)).toEqual(
      [3, 1],
    );
  });

  it("skips blockers farther than the limit", () => {
    // 0.003° of latitude ≈ 333 m north of the route.
    const far = restr({ lng: 24.005, lat: 49.843, maxheight: 3 });
    expect(analyzeRouteBlockers(route, [far], truck)).toEqual([]);
    expect(analyzeRouteBlockers(route, [far], truck, 400)).toHaveLength(1);
  });

  it("merges objects at one place (railway tracks over a road)", () => {
    const list = [
      restr({
        id: 1,
        lng: 24.005,
        lat: 49.8402,
        maxheight: 3.5,
        isBridge: true,
        name: "Railway",
      }),
      restr({
        id: 2,
        lng: 24.00505,
        lat: 49.84022,
        maxheight: 3.2,
        isBridge: true,
      }),
      restr({
        id: 3,
        lng: 24.00502,
        lat: 49.84018,
        maxheight: 3.5,
        maxweight: 10,
        name: "Main St",
      }),
    ];
    const out = analyzeRouteBlockers(route, list, truck);
    expect(out).toHaveLength(1);
    expect(out[0].ids.sort()).toEqual([1, 2, 3]);
    expect(out[0].reasons).toEqual([
      { key: "height", limit: 3.2, value: 4.1 },
      { key: "mass", limit: 10, value: 12 },
    ]);
    expect(out[0].r.name).toBe("Main St");
    expect(out[0].r.isBridge).toBe(true);
  });

  it("returns nothing for a route with fewer than two points", () => {
    expect(
      analyzeRouteBlockers(
        [[24, 49.84]],
        [restr({ lng: 24, lat: 49.84, maxheight: 3 })],
        truck,
      ),
    ).toEqual([]);
  });
});

describe("nextBlockerAhead", () => {
  const bs = [{ alongM: 100 }, { alongM: 900 }];
  it("finds the next blocker within range", () => {
    expect(nextBlockerAhead(bs, 0)).toEqual({ blocker: bs[0], aheadM: 100 });
  });
  it("keeps showing it just after passing", () => {
    expect(nextBlockerAhead(bs, 110)?.aheadM).toBe(0);
  });
  it("is null when nothing is close", () => {
    expect(nextBlockerAhead(bs, 300)).toBeNull();
  });
});

describe("groupBlockersForZoom", () => {
  // Three places ~70 m apart along the route.
  const list = analyzeRouteBlockers(
    route,
    [
      restr({ id: 1, lng: 24.004, lat: 49.84, maxheight: 3.5 }),
      restr({ id: 2, lng: 24.005, lat: 49.84, maxheight: 3.5 }),
      restr({ id: 3, lng: 24.006, lat: 49.8402, maxheight: 3 }),
    ],
    truck,
  );
  it("shows every place when zoomed in", () => {
    expect(groupBlockersForZoom(list, 18)).toHaveLength(3);
  });
  it("makes one pin when zoomed out", () => {
    const [g, ...rest] = groupBlockersForZoom(list, 13);
    expect(rest).toHaveLength(0);
    expect(g.members).toHaveLength(3);
    // The lead is a place on the route, not the one beside it.
    expect(g.lead.onRoute).toBe(true);
  });
});

// The car goes straight; the truck leaves the line, goes ~330 m north and back.
const detour: [number, number][] = [
  [24.0, 49.84],
  [24.002, 49.84],
  [24.002, 49.843],
  [24.008, 49.843],
  [24.008, 49.84],
  [24.01, 49.84],
];

describe("divergentParts", () => {
  it("is empty when both routes are the same", () => {
    expect(divergentParts(route, route)).toEqual([]);
  });

  it("returns the part of the base route the real route leaves", () => {
    const base: [number, number][] = [
      [24.0, 49.84],
      [24.002, 49.84],
      [24.005, 49.84],
      [24.008, 49.84],
      [24.01, 49.84],
    ];
    const parts = divergentParts(base, detour);
    expect(parts).toHaveLength(1);
    expect(parts[0][0]).toEqual([24.002, 49.84]);
    expect(parts[0][parts[0].length - 1]).toEqual([24.008, 49.84]);
  });
});

describe("explainDetour", () => {
  const bridge = restr({ id: 7, lng: 24.005, lat: 49.84, maxheight: 3.5 });
  const yard = restr({ id: 8, lng: 24.0035, lat: 49.8432, maxheight: 2.4 });

  it("marks the place on the car route as the cause of the detour", () => {
    const list = explainDetour(detour, route, [bridge, yard], truck);
    expect(list.find((b) => b.r.id === 7)?.cause).toBe(true);
    expect(list.find((b) => b.r.id === 8)?.cause).toBe(false);
  });

  it("keeps a cause that is far from the real route", () => {
    const list = explainDetour(detour, route, [bridge], truck);
    expect(list).toHaveLength(1);
    expect(list[0].distM).toBeGreaterThan(150);
  });

  it("marks nothing when there is no base route", () => {
    const list = explainDetour(detour, null, [bridge, yard], truck);
    expect(list.some((b) => b.cause)).toBe(false);
  });

  it("marks nothing when the vehicle fits everywhere", () => {
    const car = { height: 1.3, width: 2.1, mass: 1.5, axle_load_t: 0 };
    expect(explainDetour(detour, route, [bridge, yard], car)).toEqual([]);
  });
});
