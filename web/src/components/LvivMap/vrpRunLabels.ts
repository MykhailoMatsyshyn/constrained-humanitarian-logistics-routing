import type { GaInitMode, VrpSolver } from "@/lib/api/vrp";

const GA_INIT_LABELS: Record<GaInitMode, string> = {
  seeded: "Seeded",
  perturbed: "Perturbed",
  random: "Random",
};

function isGaSolver(solver: string): boolean {
  return solver === "ga" || solver === "ga+2opt";
}

export function formatGaInitMode(mode?: GaInitMode | string | null): string {
  if (!mode) return GA_INIT_LABELS.seeded;
  const key = mode as GaInitMode;
  return GA_INIT_LABELS[key] ?? String(mode);
}

/** Full label for comparison tables and charts. */
export function formatVrpRunLabel(
  solver: VrpSolver | string,
  routingAlg: string,
  gaInitMode?: GaInitMode | string | null,
): string {
  const s = solver.replace(/\+/g, " + ").toUpperCase();
  const r = routingAlg === "astar" ? "A*" : "Dijkstra";
  if (isGaSolver(solver)) {
    return `${s} (${formatGaInitMode(gaInitMode)}) · ${r}`;
  }
  return `${s} · ${r}`;
}

/** Solver-only label for the on-map result badge (no routing suffix). */
export function formatVrpSolverLabel(
  solver: string,
  gaInitMode?: GaInitMode | string | null,
): string {
  const s = solver.replace(/\+/g, " + ").toUpperCase();
  if (isGaSolver(solver)) {
    return `${s} (${formatGaInitMode(gaInitMode)})`;
  }
  return s;
}

/** Short tag for fleet catalog entries. */
export function formatVrpRunTag(
  solver: string,
  routingAlg: string,
  gaInitMode?: GaInitMode | string | null,
): string {
  const s = solver.replace(/\+/g, " + ").toUpperCase();
  const r = routingAlg === "astar" ? "A*" : routingAlg.toUpperCase();
  if (isGaSolver(solver)) {
    return `${s} (${formatGaInitMode(gaInitMode)}) + ${r}`;
  }
  return `${s} + ${r}`;
}
