import { describe, expect, it } from "vitest";
import {
  FIT_COLOR,
  computeRestrictionAccessStats,
  fitCountsPassPct,
  restrictionFitsVehicle,
} from "./restrictionAccess";

const vehicle = { height: 4.0, width: 2.4, mass: 12, axle_load_t: 6 };

describe("FIT_COLOR", () => {
  it("defines palette for each fit status", () => {
    expect(FIT_COLOR.ok).toMatch(/^#/);
    expect(FIT_COLOR.warn).toMatch(/^#/);
    expect(FIT_COLOR.no).toMatch(/^#/);
  });
});

describe("restrictionFitsVehicle", () => {
  it("returns no when height limit is below vehicle height", () => {
    expect(
      restrictionFitsVehicle(
        {
          maxheight: 3.0,
          maxweight: null,
          maxwidth: null,
          isBridge: false,
          isTunnel: false,
        },
        { height: 4.0, width: 2.0, mass: 5, axle_load_t: 2 },
      ),
    ).toBe("no");
  });

  it("returns no when width limit is below vehicle width", () => {
    expect(
      restrictionFitsVehicle(
        {
          maxheight: null,
          maxweight: null,
          maxwidth: 2.0,
          isBridge: false,
          isTunnel: false,
        },
        { height: 3.0, width: 2.4, mass: 5, axle_load_t: 2 },
      ),
    ).toBe("no");
  });

  it("returns no when weight limit is below vehicle mass", () => {
    expect(
      restrictionFitsVehicle(
        {
          maxheight: null,
          maxweight: 10,
          maxwidth: null,
          isBridge: false,
          isTunnel: false,
        },
        { height: 3.0, width: 2.0, mass: 12, axle_load_t: 2 },
      ),
    ).toBe("no");
  });

  it("returns no when axle load limit is below vehicle axle load", () => {
    expect(
      restrictionFitsVehicle(
        {
          maxheight: null,
          maxweight: null,
          maxwidth: null,
          maxaxleload: 5,
          isBridge: false,
          isTunnel: false,
        },
        { height: 3.0, width: 2.0, mass: 12, axle_load_t: 6 },
      ),
    ).toBe("no");
  });

  it("returns warn when clearance is within 10%", () => {
    expect(
      restrictionFitsVehicle(
        {
          maxheight: 4.0,
          maxweight: null,
          maxwidth: null,
          isBridge: false,
          isTunnel: false,
        },
        { height: 3.8, width: 2.0, mass: 5, axle_load_t: 2 },
      ),
    ).toBe("warn");
  });

  it("returns warn when width clearance is within 10%", () => {
    expect(
      restrictionFitsVehicle(
        {
          maxheight: null,
          maxweight: null,
          maxwidth: 2.5,
          isBridge: false,
          isTunnel: false,
        },
        { height: 3.0, width: 2.4, mass: 5, axle_load_t: 2 },
      ),
    ).toBe("warn");
  });

  it("returns warn when mass clearance is within 10%", () => {
    expect(
      restrictionFitsVehicle(
        {
          maxheight: null,
          maxweight: 13,
          maxwidth: null,
          isBridge: false,
          isTunnel: false,
        },
        { height: 3.0, width: 2.0, mass: 12, axle_load_t: 2 },
      ),
    ).toBe("warn");
  });

  it("returns warn when axle load clearance is within 10%", () => {
    expect(
      restrictionFitsVehicle(
        {
          maxheight: null,
          maxweight: null,
          maxwidth: null,
          maxaxleload: 6.5,
          isBridge: false,
          isTunnel: false,
        },
        { height: 3.0, width: 2.0, mass: 12, axle_load_t: 6 },
      ),
    ).toBe("warn");
  });

  it("returns ok when all limits are sufficient", () => {
    expect(
      restrictionFitsVehicle(
        {
          maxheight: 5.0,
          maxweight: 20,
          maxwidth: 3.0,
          maxaxleload: 10,
          isBridge: true,
          isTunnel: false,
        },
        { height: 4.0, width: 2.4, mass: 12, axle_load_t: 6 },
      ),
    ).toBe("ok");
  });

  it("ignores axle check when vehicle axle load is zero", () => {
    expect(
      restrictionFitsVehicle(
        {
          maxheight: null,
          maxweight: null,
          maxwidth: null,
          maxaxleload: 1,
          isBridge: false,
          isTunnel: false,
        },
        { height: 3.0, width: 2.0, mass: 12, axle_load_t: 0 },
      ),
    ).toBe("ok");
  });
});

describe("computeRestrictionAccessStats", () => {
  it("aggregates overall, bridge and dimension counts", () => {
    const stats = computeRestrictionAccessStats(
      [
        {
          maxheight: 5.0,
          maxweight: 20,
          maxwidth: 3.0,
          maxaxleload: 10,
          isBridge: true,
          isTunnel: false,
        },
        {
          maxheight: 3.5,
          maxweight: null,
          maxwidth: null,
          isBridge: false,
          isTunnel: true,
        },
      ],
      vehicle,
    );

    expect(stats.total).toBe(2);
    expect(stats.overall.ok).toBe(1);
    expect(stats.overall.no).toBe(1);
    expect(stats.bridges.total).toBe(1);
    expect(stats.tunnels.total).toBe(1);
    expect(stats.dimensions).toHaveLength(4);
  });

  it("tracks per-dimension warn counts", () => {
    const stats = computeRestrictionAccessStats(
      [
        {
          maxheight: null,
          maxweight: 13,
          maxwidth: 2.5,
          maxaxleload: null,
          isBridge: false,
          isTunnel: false,
        },
      ],
      vehicle,
    );

    const massDim = stats.dimensions.find((d) => d.key === "mass");
    const widthDim = stats.dimensions.find((d) => d.key === "width");
    expect(massDim?.withLimit).toBe(1);
    expect(massDim?.fits.warn).toBe(1);
    expect(widthDim?.withLimit).toBe(1);
    expect(widthDim?.fits.warn).toBe(1);
  });

  it("returns empty stats for no restrictions", () => {
    const stats = computeRestrictionAccessStats([], vehicle);
    expect(stats.total).toBe(0);
    expect(stats.overall).toEqual({ ok: 0, warn: 0, no: 0 });
    expect(stats.bridges.total).toBe(0);
    expect(stats.tunnels.total).toBe(0);
  });
});

describe("fitCountsPassPct", () => {
  it("returns percentage of ok fits", () => {
    expect(fitCountsPassPct({ ok: 7, warn: 2, no: 1 }, 10)).toBe(70);
  });

  it("returns 0 when there are no restrictions", () => {
    expect(fitCountsPassPct({ ok: 0, warn: 0, no: 0 }, 0)).toBe(0);
  });
});
