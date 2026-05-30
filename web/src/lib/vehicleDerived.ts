/** Fields used to derive gross mass (`mass`) and per-axle load (`axle_load_t`). */
export type VehicleDerivedMassFields = {
  mass: number;
  tareMass: number;
  payloadMass: number;
  axleCount: number;
  axle_load_t: number;
};

/** Estimate max axle load as gross mass divided by axle count. */
export function deriveAxleLoadT(mass: number, axleCount: number): number {
  const axles = Math.max(1, Math.round(axleCount) || 1);
  if (!Number.isFinite(mass) || mass <= 0) return 0;
  return Math.round((mass / axles) * 10) / 10;
}

/** Gross mass = tare + payload; axle load is derived automatically. */
export function withDerivedVehicleFields<T extends VehicleDerivedMassFields>(
  p: T,
): T {
  const mass = Math.round((p.tareMass + p.payloadMass) * 10) / 10;
  const axle_load_t = deriveAxleLoadT(mass, p.axleCount);
  return { ...p, mass, axle_load_t };
}

/** Format tonnes without a trailing ".0" (e.g. `2` or `3.5`). */
export function formatCompactTon(tons: number): string {
  const m = Math.round(tons * 10) / 10;
  return Number.isInteger(m) ? String(m) : m.toFixed(1);
}

/** Axle load — always one decimal place (e.g. `0.2`, `1.5`). */
export function formatAxleLoadTon(tons: number): string {
  return (Math.round(Math.max(0, tons) * 10) / 10).toFixed(1);
}

/** Formula label, e.g. `2 t ÷ 9`. */
export function formatAxleLoadFormula(mass: number, axleCount: number): string {
  const axles = Math.max(1, Math.round(axleCount) || 1);
  return `${formatCompactTon(mass)} t ÷ ${axles}`;
}
