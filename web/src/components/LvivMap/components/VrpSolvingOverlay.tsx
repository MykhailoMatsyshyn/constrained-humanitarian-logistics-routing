"use client";

import type { CSSProperties } from "react";
import { SIDEBAR_PANEL_MAX_PX } from "@/components/SidebarPanelToggle";
import type { GaInitMode, VrpSolver } from "@/lib/api/vrp";

type VrpSolveProgress = {
  covered: number;
  total: number;
  mode: "hospitals" | "generations" | "2opt";
  bestCostSec?: number;
  phaseLabel?: string;
};

type VrpSolvingOverlayProps = {
  active: boolean;
  isDark: boolean;
  language: "en" | "uk";
  overlayStyle: CSSProperties;
  panelOpen: boolean;
  fleetCount: number;
  hospitalCount: number;
  routingAlg: "dijkstra" | "astar";
  solver: VrpSolver;
  gaInitMode?: GaInitMode;
  progress: VrpSolveProgress | null;
  routesOnMap: boolean;
  onCancel: () => void;
};

export function VrpSolvingOverlay({
  active,
  isDark,
  language,
  overlayStyle,
  panelOpen,
  fleetCount,
  hospitalCount,
  routingAlg,
  solver,
  gaInitMode,
  progress,
  routesOnMap,
  onCancel,
}: VrpSolvingOverlayProps) {
  if (!active) return null;

  const uk = language === "uk";
  const panelShift = panelOpen
    ? `translate(calc(-50% - ${SIDEBAR_PANEL_MAX_PX / 2}px), 0)`
    : "translate(-50%, 0)";

  const algLabel = routingAlg === "astar" ? "A*" : uk ? "Дейкстра" : "Dijkstra";
  const solverLabel =
    solver === "ga"
      ? `GA (${gaInitMode ?? "seeded"})`
      : solver === "ga+2opt"
      ? `GA+2opt (${gaInitMode ?? "seeded"})`
      : solver === "aco"
      ? "ACO (ACS)"
      : solver === "aco+2opt"
      ? "ACO+2opt"
      : solver === "mmas"
      ? "MMAS"
      : solver === "mmas+2opt"
      ? "MMAS+2opt"
      : solver === "hybrid_mmas"
      ? "MMAS→GA"
      : solver === "hybrid_mmas+2opt"
      ? "MMAS→GA+2opt"
      : solver === "hybrid_aco"
      ? "ACO→GA"
      : solver === "hybrid_aco+2opt"
      ? "ACO→GA+2opt"
      : solver === "greedy+2opt"
      ? "Greedy + 2-opt"
      : "Greedy";

  const covered = progress?.covered ?? 0;
  const isHybrid =
    solver === "hybrid_mmas" || solver === "hybrid_mmas+2opt" ||
    solver === "hybrid_aco" || solver === "hybrid_aco+2opt";
  const total =
    progress?.total ??
    (solver === "ga" || solver === "ga+2opt"
      ? 200
      : solver === "aco" || solver === "aco+2opt" || solver === "mmas" || solver === "mmas+2opt"
      ? 100
      : isHybrid
      ? 250  // 50 phase1 + 200 GA default
      : hospitalCount);
  const pct =
    total > 0 ? Math.min(100, Math.round((covered / total) * 100)) : 0;
  const bestMin =
    progress?.bestCostSec != null && progress.bestCostSec > 0
      ? (progress.bestCostSec / 60).toFixed(1)
      : null;

  const currentPhaseLabel = progress?.phaseLabel ?? solverLabel;
  const progressLine =
    progress && total > 0
      ? progress.mode === "generations"
        ? uk
          ? `${currentPhaseLabel} · ${algLabel} · ${covered}/${total}${bestMin ? ` · ${bestMin} хв` : ""} · ${fleetCount} ТЗ`
          : `${currentPhaseLabel} · ${algLabel} · ${covered}/${total}${bestMin ? ` · ${bestMin} min` : ""} · ${fleetCount} vehicles`
        : progress.mode === "2opt"
        ? uk
          ? `2-opt · оптимізація ${covered}/${total} маршрутів`
          : `2-opt · optimising ${covered}/${total} routes`
        : uk
          ? `${solverLabel} · ${algLabel} · ${covered}/${total} лікарень · ${fleetCount} ТЗ`
          : `${solverLabel} · ${algLabel} · ${covered}/${total} hospitals · ${fleetCount} vehicles`
      : uk
        ? `${solverLabel} · ${algLabel} · ${fleetCount} ТЗ · ${hospitalCount} лікарень`
        : `${solverLabel} · ${algLabel} · ${fleetCount} vehicles · ${hospitalCount} hospitals`;

  return (
    <div
      className="absolute bottom-20 left-1/2 z-10 flex flex-col items-center gap-2 pointer-events-none select-none transition-transform duration-300 ease-out"
      style={{ transform: panelShift }}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div
        className="flex items-center gap-3.5 px-4 py-3.5 rounded-2xl text-base max-w-[min(92vw,560px)]"
        style={{
          ...overlayStyle,
          border: isDark
            ? "1px solid rgba(147,197,253,0.34)"
            : "1px solid rgba(37,99,235,0.26)",
          boxShadow: isDark
            ? "0 8px 32px rgba(0,0,0,0.45)"
            : "0 8px 28px rgba(30,64,175,0.12)",
        }}
      >
        {!routesOnMap && (
          <span
            className="w-4.5 h-4.5 rounded-full border-2 border-current border-t-transparent animate-spin shrink-0"
            style={{ color: isDark ? "#93c5fd" : "#2563eb" }}
          />
        )}
        <div className="min-w-0">
          <div className="font-semibold leading-tight text-[17px]">
            {progress?.mode === "2opt"
              ? uk
                ? "2-opt локальний пошук…"
                : "2-opt local search…"
              : routesOnMap
              ? uk
                ? "Будуємо маршрути на карті…"
                : "Drawing routes on the map…"
              : solver === "ga" || solver === "ga+2opt"
              ? uk
                ? "Генетичний алгоритм VRP"
                : "Genetic algorithm VRP"
              : solver === "aco" || solver === "aco+2opt"
              ? uk
                ? "Мурашиний алгоритм (ACS)"
                : "Ant Colony System (ACS)"
              : solver === "mmas" || solver === "mmas+2opt"
              ? uk
                ? "Max-Min Ant System (MMAS)"
                : "Max-Min Ant System (MMAS)"
              : isHybrid
              ? uk
                ? `Гібрид ${solver.startsWith("hybrid_mmas") ? "MMAS" : "ACO"}→GA`
                : `Hybrid ${solver.startsWith("hybrid_mmas") ? "MMAS" : "ACO"}→GA`
              : uk
              ? "Розрахунок маршрутів VRP"
              : "Computing VRP routes"}
          </div>
          <div className="text-[14px] opacity-75 mt-1 leading-snug">
            {progressLine}
          </div>
        </div>
      </div>

      <div
        className="h-2 w-64 max-w-[74vw] rounded-full overflow-hidden"
        style={{
          background: isDark ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.08)",
        }}
      >
        {progress && total > 0 ? (
          <div
            className="h-full rounded-full transition-[width] duration-300 ease-out"
            style={{
              width: `${pct}%`,
              background: isDark
                ? "linear-gradient(90deg, #3b82f6, #22d3ee)"
                : "linear-gradient(90deg, #2563eb, #0891b2)",
            }}
          />
        ) : (
          <div
            className="h-full w-[40%] rounded-full vrp-solving-progress-bar"
            style={{
              background: isDark
                ? "linear-gradient(90deg, transparent, #60a5fa, transparent)"
                : "linear-gradient(90deg, transparent, #3b82f6, transparent)",
            }}
          />
        )}
      </div>

      <button
        type="button"
        className="pointer-events-auto h-10 px-5 rounded-xl text-sm font-semibold transition-[filter,opacity] hover:opacity-95 hover:brightness-105 cursor-pointer"
        style={{
          ...overlayStyle,
          border: "1px solid rgba(239,68,68,0.45)",
          color: isDark ? "#fca5a5" : "#dc2626",
        }}
        onClick={onCancel}
      >
        {uk ? "Перервати розрахунок" : "Stop solving"}
      </button>
    </div>
  );
}
