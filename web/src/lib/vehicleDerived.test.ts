import { describe, expect, it } from "vitest";
import {
  deriveAxleLoadT,
  formatAxleLoadFormula,
  formatAxleLoadTon,
  formatCompactTon,
  withDerivedVehicleFields,
} from "./vehicleDerived";

describe("deriveAxleLoadT", () => {
  it("divides gross mass by axle count", () => {
    expect(deriveAxleLoadT(18, 9)).toBe(2);
  });

  it("returns 0 for non-positive mass", () => {
    expect(deriveAxleLoadT(0, 4)).toBe(0);
  });

  it("returns 0 for non-finite mass", () => {
    expect(deriveAxleLoadT(Number.NaN, 4)).toBe(0);
  });

  it("uses at least one axle when count is invalid", () => {
    expect(deriveAxleLoadT(10, 0)).toBe(10);
    expect(deriveAxleLoadT(10, -2)).toBe(10);
  });

  it("rounds axle load to one decimal", () => {
    expect(deriveAxleLoadT(11, 3)).toBe(3.7);
  });
});

describe("withDerivedVehicleFields", () => {
  it("computes mass and axle load from tare and payload", () => {
    const result = withDerivedVehicleFields({
      mass: 0,
      tareMass: 8,
      payloadMass: 4,
      axleCount: 4,
      axle_load_t: 0,
    });
    expect(result.mass).toBe(12);
    expect(result.axle_load_t).toBe(3);
  });

  it("rounds gross mass to one decimal", () => {
    const result = withDerivedVehicleFields({
      mass: 0,
      tareMass: 8.15,
      payloadMass: 4.12,
      axleCount: 2,
      axle_load_t: 0,
    });
    expect(result.mass).toBe(12.3);
    expect(result.axle_load_t).toBe(6.2);
  });
});

describe("formatCompactTon", () => {
  it("drops trailing .0 for whole tonnes", () => {
    expect(formatCompactTon(12)).toBe("12");
    expect(formatCompactTon(12.0)).toBe("12");
  });

  it("keeps one decimal for fractional tonnes", () => {
    expect(formatCompactTon(3.5)).toBe("3.5");
    expect(formatCompactTon(3.56)).toBe("3.6");
  });
});

describe("formatAxleLoadTon", () => {
  it("always uses one decimal place", () => {
    expect(formatAxleLoadTon(3)).toBe("3.0");
    expect(formatAxleLoadTon(1.55)).toBe("1.6");
  });

  it("clamps negative values to zero", () => {
    expect(formatAxleLoadTon(-2)).toBe("0.0");
  });
});

describe("formatAxleLoadFormula", () => {
  it("formats compact ton label", () => {
    expect(formatAxleLoadFormula(12, 4)).toBe("12 t ÷ 4");
  });

  it("formats fractional mass without trailing .0", () => {
    expect(formatAxleLoadFormula(12.5, 3)).toBe("12.5 t ÷ 3");
  });

  it("uses at least one axle in label", () => {
    expect(formatAxleLoadFormula(10, 0)).toBe("10 t ÷ 1");
  });
});
