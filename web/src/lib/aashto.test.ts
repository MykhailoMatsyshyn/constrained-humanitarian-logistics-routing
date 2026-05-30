import { describe, expect, it } from "vitest";
import {
  AASHTO_VEHICLE_TYPES,
  applyAashtoDimensions,
  aashtoTypeLabel,
  inferClosestAashtoType,
  isAashtoVehicleType,
  isArticulatedVehicleType,
  isLongVehicleIconType,
  normalizeVehicleType,
} from "./aashto";

const baseDims = {
  vehicleType: "P" as const,
  height: 1,
  width: 1,
  length: 1,
  wheelbase: 1,
  wheelbase_f: 0,
  wheelbase_r: 0,
};

describe("normalizeVehicleType", () => {
  it("maps legacy S-BUS-40 to CITY-BUS", () => {
    expect(normalizeVehicleType("S-BUS-40")).toBe("CITY-BUS");
  });

  it("maps legacy A-BUS to CITY-BUS", () => {
    expect(normalizeVehicleType("A-BUS")).toBe("CITY-BUS");
  });

  it("keeps valid AASHTO types unchanged", () => {
    expect(normalizeVehicleType("WB-50")).toBe("WB-50");
  });

  it("defaults unknown types to P", () => {
    expect(normalizeVehicleType("UNKNOWN")).toBe("P");
  });

  it("defaults undefined to P", () => {
    expect(normalizeVehicleType(undefined)).toBe("P");
  });
});

describe("isAashtoVehicleType", () => {
  it("accepts all catalog types", () => {
    for (const type of AASHTO_VEHICLE_TYPES) {
      expect(isAashtoVehicleType(type)).toBe(true);
    }
  });

  it("rejects unknown strings", () => {
    expect(isAashtoVehicleType("TRUCK")).toBe(false);
  });
});

describe("isArticulatedVehicleType", () => {
  it("marks semitrailers as articulated", () => {
    expect(isArticulatedVehicleType("WB-40")).toBe(true);
    expect(isArticulatedVehicleType("WB-50")).toBe(true);
  });

  it("marks rigid vehicles as non-articulated", () => {
    expect(isArticulatedVehicleType("SU")).toBe(false);
    expect(isArticulatedVehicleType("P")).toBe(false);
  });
});

describe("isLongVehicleIconType", () => {
  it("returns true for long icon types", () => {
    expect(isLongVehicleIconType("CITY-BUS")).toBe(true);
    expect(isLongVehicleIconType("WB-40")).toBe(true);
  });

  it("returns false for compact types", () => {
    expect(isLongVehicleIconType("P")).toBe(false);
    expect(isLongVehicleIconType("SU")).toBe(false);
  });

  it("returns false for nullish values", () => {
    expect(isLongVehicleIconType(null)).toBe(false);
    expect(isLongVehicleIconType(undefined)).toBe(false);
  });
});

describe("aashtoTypeLabel", () => {
  it("returns English labels", () => {
    expect(aashtoTypeLabel("SU", "en")).toBe("Single Unit Truck");
  });

  it("returns Ukrainian labels", () => {
    expect(aashtoTypeLabel("SU", "uk")).toBe("Одиночний вантажівка");
    expect(aashtoTypeLabel("CITY-BUS", "uk")).toBe("Міський автобус");
  });
});

describe("applyAashtoDimensions", () => {
  it("fills reference dimensions for SU", () => {
    const result = applyAashtoDimensions(baseDims, "SU");
    expect(result.height).toBe(4.11);
    expect(result.width).toBe(2.44);
    expect(result.wheelbase).toBe(6.1);
    expect(result.vehicleType).toBe("SU");
  });

  it("fills articulated wheelbases for WB-40", () => {
    const result = applyAashtoDimensions(baseDims, "WB-40");
    expect(result.wheelbase).toBe(1);
    expect(result.wheelbase_f).toBe(3.81);
    expect(result.wheelbase_r).toBe(8.38);
    expect(result.length).toBe(13.87);
  });

  it("preserves existing wheelbase when reference has null", () => {
    const result = applyAashtoDimensions(
      { ...baseDims, wheelbase: 9.5, wheelbase_f: 2, wheelbase_r: 7 },
      "WB-40",
    );
    expect(result.wheelbase_f).toBe(3.81);
    expect(result.wheelbase_r).toBe(8.38);
  });
});

describe("inferClosestAashtoType", () => {
  it("infers SU from truck-like dimensions", () => {
    const type = inferClosestAashtoType({
      height: 4.11,
      width: 2.44,
      length: 9.14,
      wheelbase: 6.1,
      wheelbase_f: 0,
      wheelbase_r: 0,
    });
    expect(type).toBe("SU");
  });

  it("infers WB-40 from articulated wheelbases", () => {
    const type = inferClosestAashtoType({
      height: 4.11,
      width: 2.44,
      length: 13.87,
      wheelbase: 0,
      wheelbase_f: 3.81,
      wheelbase_r: 8.38,
    });
    expect(type).toBe("WB-40");
  });

  it("returns provided current type when it is already the best match", () => {
    const dims = {
      height: 3.66,
      width: 2.44,
      length: 9.14,
      wheelbase: 6.1,
      wheelbase_f: 0,
      wheelbase_r: 0,
    };
    expect(inferClosestAashtoType(dims)).toBe("MH");
    expect(inferClosestAashtoType(dims, "MH")).toBe("MH");
  });

  it("switches type when dimensions clearly match another class", () => {
    const type = inferClosestAashtoType(
      {
        height: 1.3,
        width: 2.13,
        length: 5.79,
        wheelbase: 3.35,
        wheelbase_f: 0,
        wheelbase_r: 0,
      },
      "SU",
    );
    expect(type).toBe("P");
  });
});
