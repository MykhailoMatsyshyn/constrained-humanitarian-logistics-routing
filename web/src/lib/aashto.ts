/**
 * AASHTO vehicle reference dimensions and types used by the UI and VRP API.
 */

export const AASHTO_VEHICLE_TYPES = [
  "P",
  "SU",
  "CITY-BUS",
  "WB-40",
  "WB-50",
  "MH",
] as const;

export type AashtoVehicleType = (typeof AASHTO_VEHICLE_TYPES)[number];

/** Vehicle types whose SVG icons need a wider bounding box in compact UI. */
export const LONG_VEHICLE_ICON_TYPES: ReadonlySet<AashtoVehicleType> = new Set([
  "CITY-BUS",
  "WB-40",
  "WB-50",
]);

export function isLongVehicleIconType(
  type: string | undefined | null,
): type is AashtoVehicleType {
  return (
    typeof type === "string" &&
    LONG_VEHICLE_ICON_TYPES.has(type as AashtoVehicleType)
  );
}

export type AashtoRef = {
  label: string;
  height: number;
  width: number;
  length: number;
  wheelbase: number | null;
  wheelbase_f: number | null;
  wheelbase_r: number | null;
  articulated: boolean;
};

/** Reference dimensions per AASHTO vehicle type. */
export const AASHTO_TABLE: Record<AashtoVehicleType, AashtoRef> = {
  P: {
    label: "Passenger Car",
    height: 1.3,
    width: 2.13,
    length: 5.79,
    wheelbase: 3.35,
    wheelbase_f: null,
    wheelbase_r: null,
    articulated: false,
  },
  SU: {
    label: "Single Unit Truck",
    height: 4.11,
    width: 2.44,
    length: 9.14,
    wheelbase: 6.1,
    wheelbase_f: null,
    wheelbase_r: null,
    articulated: false,
  },
  "CITY-BUS": {
    label: "City Transit Bus",
    height: 3.2,
    width: 2.59,
    length: 12.19,
    wheelbase: 7.62,
    wheelbase_f: null,
    wheelbase_r: null,
    articulated: false,
  },
  "WB-40": {
    label: "Intermediate Semitrailer WB-40",
    height: 4.11,
    width: 2.44,
    length: 13.87,
    wheelbase: null,
    wheelbase_f: 3.81,
    wheelbase_r: 8.38,
    articulated: true,
  },
  "WB-50": {
    label: "Intermediate Semitrailer WB-50",
    height: 4.11,
    width: 2.59,
    length: 16.76,
    wheelbase: null,
    wheelbase_f: 4.45,
    wheelbase_r: 10.79,
    articulated: true,
  },
  MH: {
    label: "Motor Home",
    height: 3.66,
    width: 2.44,
    length: 9.14,
    wheelbase: 6.1,
    wheelbase_f: null,
    wheelbase_r: null,
    articulated: false,
  },
};

const LEGACY_TYPE_MAP: Record<string, AashtoVehicleType> = {
  "S-BUS-40": "CITY-BUS",
  "A-BUS": "CITY-BUS",
};

export function isAashtoVehicleType(value: string): value is AashtoVehicleType {
  return (AASHTO_VEHICLE_TYPES as readonly string[]).includes(value);
}

export function normalizeVehicleType(
  value: string | undefined,
): AashtoVehicleType {
  if (value && isAashtoVehicleType(value)) return value;
  if (value && value in LEGACY_TYPE_MAP) return LEGACY_TYPE_MAP[value]!;
  return "P";
}

export function isArticulatedVehicleType(type: AashtoVehicleType): boolean {
  return AASHTO_TABLE[type].articulated;
}

export function aashtoTypeLabel(
  type: AashtoVehicleType,
  language: "en" | "uk",
): string {
  if (language === "en") return AASHTO_TABLE[type].label;
  const uk: Record<AashtoVehicleType, string> = {
    P: "Легковий автомобіль",
    SU: "Одиночний вантажівка",
    "CITY-BUS": "Міський автобус",
    "WB-40": "Напівпричіп WB-40",
    "WB-50": "Напівпричіп WB-50",
    MH: "Будинок на колесах",
  };
  return uk[type];
}

export type VehicleDimsPatch = {
  vehicleType: AashtoVehicleType;
  height: number;
  width: number;
  length: number;
  wheelbase: number;
  wheelbase_f: number;
  wheelbase_r: number;
};

/** Apply AASHTO reference dimensions when the vehicle type changes. */
export function applyAashtoDimensions<T extends VehicleDimsPatch>(
  params: T,
  vehicleType: AashtoVehicleType,
): T {
  const ref = AASHTO_TABLE[vehicleType];
  return {
    ...params,
    vehicleType,
    height: ref.height,
    width: ref.width,
    length: ref.length,
    wheelbase: ref.wheelbase ?? params.wheelbase,
    wheelbase_f: ref.wheelbase_f ?? params.wheelbase_f,
    wheelbase_r: ref.wheelbase_r ?? params.wheelbase_r,
  };
}

export type VehicleDimsForInfer = Pick<
  VehicleDimsPatch,
  "height" | "width" | "length" | "wheelbase" | "wheelbase_f" | "wheelbase_r"
>;

function scoreAgainstAashtoRef(
  params: VehicleDimsForInfer,
  ref: AashtoRef,
): number {
  let score =
    Math.abs(params.height - ref.height) * 1.5 +
    Math.abs(params.width - ref.width) * 1.5 +
    Math.abs(params.length - ref.length) * 2;

  const looksArticulated =
    params.wheelbase_f > 0.5 && params.wheelbase_r > 0.5;

  if (ref.articulated) {
    if (!looksArticulated) {
      score += 10;
    } else {
      score += Math.abs(params.wheelbase_f - (ref.wheelbase_f ?? 0));
      score += Math.abs(params.wheelbase_r - (ref.wheelbase_r ?? 0));
    }
  } else {
    if (looksArticulated) score += 8;
    score += Math.abs(params.wheelbase - (ref.wheelbase ?? 0));
  }

  return score;
}

/** Infer the closest AASHTO type from manually edited dimensions. */
export function inferClosestAashtoType(
  params: VehicleDimsForInfer,
  currentType?: AashtoVehicleType,
): AashtoVehicleType {
  const ranked = AASHTO_VEHICLE_TYPES.map((type) => ({
    type,
    score: scoreAgainstAashtoRef(params, AASHTO_TABLE[type]),
  })).sort((a, b) => a.score - b.score);

  const best = ranked[0]!.type;
  if (!currentType) return best;

  const currentScore =
    ranked.find((r) => r.type === currentType)?.score ?? Number.POSITIVE_INFINITY;
  const bestScore = ranked[0]!.score;

  // Keep current type when scores are nearly tied (e.g. SU vs MH with similar dims).
  if (currentScore - bestScore < 0.35) return currentType;

  return best;
}
