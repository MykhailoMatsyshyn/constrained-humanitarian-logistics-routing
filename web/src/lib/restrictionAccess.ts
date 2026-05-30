/**
 * Restriction fit analytics for the vehicle panel — same rules as map highlighting.
 */

export type FitStatus = "ok" | "warn" | "no";

export type RoadRestrictionLike = {
  maxheight: number | null;
  maxweight: number | null;
  maxwidth: number | null;
  maxaxleload?: number | null;
  isBridge: boolean;
  isTunnel: boolean;
};

export type VehicleLimitsLike = {
  height: number;
  width: number;
  mass: number;
  axle_load_t: number;
};

/** Analytics panel colors — slightly softer than map markers; helpers use brighter tones. */
export const FIT_COLOR: Record<FitStatus, string> = {
  ok: "#1FAF82",
  warn: "#E8A020",
  no: "#E85C5C",
};

export function restrictionFitsVehicle(
  r: RoadRestrictionLike,
  v: VehicleLimitsLike,
): FitStatus {
  if (r.maxheight !== null && r.maxheight < v.height) return "no";
  if (r.maxwidth !== null && r.maxwidth < v.width) return "no";
  if (r.maxweight !== null && r.maxweight < v.mass) return "no";
  const axleT = v.axle_load_t;
  const mal = r.maxaxleload;
  if (mal != null && axleT > 0 && mal < axleT) return "no";
  if (r.maxheight !== null && r.maxheight < v.height * 1.1) return "warn";
  if (r.maxwidth !== null && r.maxwidth < v.width * 1.1) return "warn";
  if (r.maxweight !== null && r.maxweight < v.mass * 1.1) return "warn";
  if (mal != null && axleT > 0 && mal < axleT * 1.1) return "warn";
  return "ok";
}

function classifyLimit(
  limit: number | null,
  value: number,
): "skip" | FitStatus {
  if (limit === null) return "skip";
  if (limit < value) return "no";
  if (limit < value * 1.1) return "warn";
  return "ok";
}

export type FitCounts = { ok: number; warn: number; no: number };

export type DimensionStat = {
  key: "height" | "width" | "mass" | "axle";
  vehicleValue: number;
  withLimit: number;
  fits: FitCounts;
};

export type InfraStat = {
  total: number;
  fits: FitCounts;
};

export type RestrictionAccessStats = {
  total: number;
  overall: FitCounts;
  dimensions: DimensionStat[];
  bridges: InfraStat;
  tunnels: InfraStat;
};

function emptyCounts(): FitCounts {
  return { ok: 0, warn: 0, no: 0 };
}

function bumpCounts(counts: FitCounts, status: FitStatus) {
  counts[status]++;
}

export function computeRestrictionAccessStats(
  restrictions: RoadRestrictionLike[],
  vehicle: VehicleLimitsLike,
): RestrictionAccessStats {
  const overall = emptyCounts();
  const bridges = { total: 0, fits: emptyCounts() };
  const tunnels = { total: 0, fits: emptyCounts() };

  const dimMap = {
    height: emptyCounts(),
    width: emptyCounts(),
    mass: emptyCounts(),
    axle: emptyCounts(),
  };
  const dimWithLimit = { height: 0, width: 0, mass: 0, axle: 0 };

  for (const r of restrictions) {
    const fit = restrictionFitsVehicle(r, vehicle);
    bumpCounts(overall, fit);

    if (r.isBridge) {
      bridges.total++;
      bumpCounts(bridges.fits, fit);
    }
    if (r.isTunnel) {
      tunnels.total++;
      bumpCounts(tunnels.fits, fit);
    }

    const h = classifyLimit(r.maxheight, vehicle.height);
    if (h !== "skip") {
      dimWithLimit.height++;
      bumpCounts(dimMap.height, h);
    }
    const w = classifyLimit(r.maxwidth, vehicle.width);
    if (w !== "skip") {
      dimWithLimit.width++;
      bumpCounts(dimMap.width, w);
    }
    const m = classifyLimit(r.maxweight, vehicle.mass);
    if (m !== "skip") {
      dimWithLimit.mass++;
      bumpCounts(dimMap.mass, m);
    }
    const mal = r.maxaxleload ?? null;
    const a =
      mal != null && vehicle.axle_load_t > 0
        ? classifyLimit(mal, vehicle.axle_load_t)
        : "skip";
    if (a !== "skip") {
      dimWithLimit.axle++;
      bumpCounts(dimMap.axle, a);
    }
  }

  const dimensions: DimensionStat[] = [
    {
      key: "height",
      vehicleValue: vehicle.height,
      withLimit: dimWithLimit.height,
      fits: dimMap.height,
    },
    {
      key: "width",
      vehicleValue: vehicle.width,
      withLimit: dimWithLimit.width,
      fits: dimMap.width,
    },
    {
      key: "mass",
      vehicleValue: vehicle.mass,
      withLimit: dimWithLimit.mass,
      fits: dimMap.mass,
    },
    {
      key: "axle",
      vehicleValue: vehicle.axle_load_t,
      withLimit: dimWithLimit.axle,
      fits: dimMap.axle,
    },
  ];

  return {
    total: restrictions.length,
    overall,
    dimensions,
    bridges,
    tunnels,
  };
}

export function fitCountsPassPct(counts: FitCounts, withTotal: number): number {
  if (withTotal <= 0) return 0;
  return (counts.ok / withTotal) * 100;
}
