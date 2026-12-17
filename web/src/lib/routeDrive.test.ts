import { describe, expect, it } from "vitest";
import {
  angleDelta,
  buildDrivePath,
  buildSweptPath,
  modelToGeoJSON,
  type DriveVehicle,
  type LngLat,
} from "./routeDrive";

// About 1 km east, then 1 km north, near Lviv.
const LVIV: LngLat = [24.03, 49.84];
const kx = 111_320 * Math.cos((49.84 * Math.PI) / 180);
const east = (m: number): LngLat => [LVIV[0] + m / kx, LVIV[1]];
const L_ROUTE: LngLat[] = [LVIV, east(1000), [east(1000)[0], LVIV[1] + 1000 / 110_540]];

const car: DriveVehicle = { length: 5.79, width: 2.13, height: 1.3, articulated: false };
const wb50: DriveVehicle = { length: 16.76, width: 2.59, height: 4.11, articulated: true };

const metres = (a: LngLat, b: LngLat) =>
  Math.hypot((a[0] - b[0]) * kx, (a[1] - b[1]) * 110_540);

describe("buildDrivePath", () => {
  it("measures the route length", () => {
    const p = buildDrivePath(L_ROUTE);
    expect(p.length).toBeGreaterThan(1990);
    expect(p.length).toBeLessThan(2010);
  });

  it("drops duplicate points and rejects a one-point route", () => {
    expect(() => buildDrivePath([LVIV, LVIV])).toThrow();
    expect(buildDrivePath([LVIV, LVIV, east(10)]).length).toBeCloseTo(10, 0);
  });

  it("returns points along the line and bearings east then north", () => {
    const p = buildDrivePath(L_ROUTE);
    expect(metres(p.pointAt(500), east(500))).toBeLessThan(1);
    expect(p.bearingBetween(100, 200)).toBeCloseTo(90, 0);
    expect(p.bearingBetween(1100, 1200)).toBeCloseTo(0, 0);
  });

  it("slices the travelled part", () => {
    const p = buildDrivePath(L_ROUTE);
    const part = p.sliceTo(1500);
    expect(part).toHaveLength(3);
    expect(metres(part[2], p.pointAt(1500))).toBeLessThan(0.01);
    expect(p.sliceTo(5000)).toHaveLength(3);
  });
});

describe("bodyAt", () => {
  it("gives one box of the vehicle size for a rigid vehicle", () => {
    const p = buildDrivePath(L_ROUTE);
    const [body] = p.bodyAt(500, car);
    expect(body.ring).toHaveLength(5);
    expect(metres(body.ring[0], body.ring[1])).toBeCloseTo(car.width, 1);
    expect(metres(body.ring[1], body.ring[2])).toBeCloseTo(car.length, 1);
  });

  it("splits a semitrailer into cab and trailer that bend on the turn", () => {
    const p = buildDrivePath(L_ROUTE);
    const straight = p.bodyAt(500, wb50);
    expect(straight.map((b) => b.id)).toEqual(["cab", "trailer"]);

    // Front just after the corner: the cab already points north, the trailer
    // still points mostly east.
    const [cab, trailer] = p.bodyAt(1004, wb50);
    const dir = (r: LngLat[]) => {
      const fx = (r[0][0] + r[1][0]) / 2;
      const fy = (r[0][1] + r[1][1]) / 2;
      const bx = (r[2][0] + r[3][0]) / 2;
      const by = (r[2][1] + r[3][1]) / 2;
      return (Math.atan2((fx - bx) * kx, (fy - by) * 110_540) * 180) / Math.PI;
    };
    expect(Math.abs(angleDelta(dir(cab.ring), dir(trailer.ring)))).toBeGreaterThan(20);
  });
});

describe("modelAt", () => {
  const p = buildDrivePath(L_ROUTE);
  const truck: DriveVehicle = { length: 9.1, width: 2.44, height: 3.6, articulated: false };

  it("builds a car with glass, two headlights and two tail lights", () => {
    const parts = p.modelAt(500, car);
    const kinds = parts.map((x) => x.kind);
    expect(kinds).toContain("glass");
    expect(kinds.filter((k) => k === "headlight")).toHaveLength(2);
    expect(kinds.filter((k) => k === "taillight")).toHaveLength(2);
  });

  it("keeps every part inside the vehicle height and makes closed rings", () => {
    for (const v of [car, truck, wb50]) {
      for (const part of p.modelAt(500, v)) {
        expect(part.ring).toHaveLength(5);
        expect(part.ring[0]).toEqual(part.ring[4]);
        expect(part.base).toBeGreaterThanOrEqual(0);
        expect(part.height).toBeGreaterThan(part.base);
        expect(part.height).toBeLessThanOrEqual(v.height + 1e-9);
      }
    }
  });

  it("gives trucks a cargo box and puts the lights at the two ends", () => {
    const parts = p.modelAt(500, truck);
    expect(parts.some((x) => x.kind === "cargo")).toBe(true);
    const centre = (r: LngLat[]) => metres([(r[0][0] + r[2][0]) / 2, (r[0][1] + r[2][1]) / 2], LVIV);
    const head = parts.find((x) => x.kind === "headlight")!;
    const tail = parts.find((x) => x.kind === "taillight")!;
    // The route runs east from LVIV, so distance from LVIV = position on route.
    expect(centre(head.ring)).toBeGreaterThan(499.9);
    expect(centre(tail.ring)).toBeLessThan(500 - truck.length + 0.2);
  });

  it("adds a beam point when asked", () => {
    const fc = modelToGeoJSON(p.modelAt(500, car), p.pointAt(506));
    const beam = fc.features.filter((f) => f.properties.kind === "beam");
    expect(beam).toHaveLength(1);
    expect(beam[0].geometry.type).toBe("Point");
  });
});

describe("buildSweptPath", () => {
  it("covers the route with footprints tagged by distance", () => {
    const p = buildDrivePath(L_ROUTE);
    const fc = buildSweptPath(p, wb50, 500);
    expect(fc.features.length).toBeGreaterThan(400);
    const ds = fc.features.map((f) => f.properties.d);
    expect(Math.min(...ds)).toBeCloseTo(wb50.length, 0);
    expect(Math.max(...ds)).toBeLessThanOrEqual(p.length + 0.1);
  });
});

describe("angleDelta", () => {
  it("wraps around north", () => {
    expect(angleDelta(350, 10)).toBe(20);
    expect(angleDelta(10, 350)).toBe(-20);
    expect(angleDelta(0, 180)).toBe(180);
  });
});
