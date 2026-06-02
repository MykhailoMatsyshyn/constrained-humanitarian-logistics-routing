import { describe, expect, it } from "vitest";
import {
  buildHospitalLookup,
  legMinutesFromVisitOrder,
  type HospitalPoint,
} from "./vrpRouteLegs";

describe("legMinutesFromVisitOrder", () => {
  const hub = { id: "hub-1", lat: 49.84, lng: 24.01, name: "Hub" };
  const hospitals: HospitalPoint[] = [
    { id: "h-a", lat: 49.85, lng: 24.02 },
    { id: "h-b", lat: 49.86, lng: 24.03 },
  ];
  const lookup = buildHospitalLookup(hospitals);

  it("splits by visit stops, not dense geometry vertices", () => {
    const coords: [number, number][] = [
      [24.01, 49.84],
      [24.015, 49.845],
      [24.02, 49.85],
      [24.025, 49.855],
      [24.03, 49.86],
    ];
    const legs = legMinutesFromVisitOrder(
      {
        coordinates: coords,
        costSec: 600,
        hospitalIds: ["h-a", "h-b"],
      },
      hub,
      lookup,
    );
    expect(legs).toHaveLength(2);
    expect(legs[0]!.labelEn).toBe("H→1");
    expect(legs[1]!.labelEn).toBe("1→2");
    const sum = legs.reduce((s, l) => s + l.minutes, 0);
    expect(sum).toBeCloseTo(10, 1);
  });
});
