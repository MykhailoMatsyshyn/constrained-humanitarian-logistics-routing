"use client";

import { useMemo } from "react";
import type { CSSProperties } from "react";
import type { GaInitMode, VrpSolver } from "@/lib/api/vrp";
import { formatVrpRunLabel } from "../vrpRunLabels";
import { layerSectionSurface } from "./sidebarLayerUi";

export type VrpComparisonRun = {
  id: string;
  name: string;
  createdAt: string;
  solver: VrpSolver;
  routingAlg: "dijkstra" | "astar";
  gaInitMode?: GaInitMode;
  totalCostSec: number;
  hospitalsCovered: number;
  hospitalsTotal: number;
  uncoveredCount: number;
  elapsedMs: number;
  routes: Array<{ stops: number; costSec: number }>;
};

type Props = {
  runs: VrpComparisonRun[];
  isDark: boolean;
  language: "en" | "uk";
  fleetName?: string;
  onDeleteRun?: (runId: string) => void;
};

type Row = VrpComparisonRun & {
  label: string;
  coveragePct: number;
  routeMin: number;
  solveSec: number;
  totalStops: number;
  color: string;
};

const SOLVER_COLORS: Record<string, string> = {
  greedy: "#10b981",
  "greedy+2opt": "#059669",
  ga: "#3b82f6",
  "ga+2opt": "#2563eb",
  aco: "#f59e0b",
  "aco+2opt": "#d97706",
  mmas: "#a855f7",
  "mmas+2opt": "#9333ea",
  hybrid_mmas: "#f43f5e",
  "hybrid_mmas+2opt": "#e11d48",
  hybrid_aco: "#ec4899",
  "hybrid_aco+2opt": "#db2777",
};

const FALLBACK_COLORS = [
  "#10b981",
  "#3b82f6",
  "#f59e0b",
  "#a855f7",
  "#f43f5e",
  "#06b6d4",
  "#84cc16",
];

function runColor(solver: string, index: number): string {
  return SOLVER_COLORS[solver] ?? FALLBACK_COLORS[index % FALLBACK_COLORS.length]!;
}

function formatDate(iso: string, language: "en" | "uk"): string {
  try {
    return new Date(iso).toLocaleString(language === "uk" ? "uk-UA" : "en-GB", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function cardSurface(isDark: boolean): CSSProperties {
  return {
    ...layerSectionSurface(isDark),
    padding: 12,
  };
}

function MetricBarChart({
  title,
  unit,
  rows,
  isDark,
  uk,
}: {
  title: string;
  unit?: string;
  rows: Array<{ id: string; label: string; value: number; display: string; color: string; isBest: boolean }>;
  isDark: boolean;
  uk: boolean;
}) {
  const max = Math.max(...rows.map((r) => r.value), 1);

  return (
    <div style={cardSurface(isDark)} className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2 px-0.5">
        <span className="text-sm font-semibold uppercase tracking-wider opacity-70">
          {title}
        </span>
        {unit ? (
          <span className="text-xs opacity-50 tabular-nums">{unit}</span>
        ) : null}
      </div>
      <div className="flex flex-col gap-1.5">
        {rows.map((row) => {
          const pct = Math.max(4, (row.value / max) * 100);
          return (
            <div key={row.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 items-center">
              <div className="min-w-0">
                <div className="flex items-center justify-between gap-2 mb-0.5">
                  <span
                    className="text-[13px] font-medium truncate leading-snug"
                    style={{ color: row.color }}
                    title={row.label}
                  >
                    {row.label}
                  </span>
                  <span className="text-xs tabular-nums opacity-75 shrink-0">
                    {row.display}
                  </span>
                </div>
                <div
                  className="h-2.5 rounded-full overflow-hidden"
                  style={{
                    background: isDark
                      ? "rgba(255,255,255,0.08)"
                      : "rgba(0,0,0,0.06)",
                  }}
                >
                  <div
                    className="h-full rounded-full transition-[width] duration-500 ease-out"
                    style={{
                      width: `${pct}%`,
                      background: `linear-gradient(90deg, ${row.color}cc, ${row.color})`,
                      boxShadow: row.isBest
                        ? `0 0 0 1px ${row.color}55`
                        : undefined,
                    }}
                  />
                </div>
              </div>
              {row.isBest ? (
                <span
                  className="text-[11px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded shrink-0"
                  style={{
                    color: row.color,
                    background: `${row.color}22`,
                    border: `1px solid ${row.color}44`,
                  }}
                >
                  {uk ? "кращий" : "best"}
                </span>
              ) : (
                <span className="w-10 shrink-0" aria-hidden />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function DeleteRunButton({
  runId,
  isDark,
  uk,
  onDeleteRun,
}: {
  runId: string;
  isDark: boolean;
  uk: boolean;
  onDeleteRun: (runId: string) => void;
}) {
  return (
    <button
      type="button"
      className="w-7 h-7 flex items-center justify-center rounded-lg opacity-80 hover:opacity-100 transition-opacity cursor-pointer shrink-0"
      style={{
        color: isDark ? "#fca5a5" : "#b91c1c",
      }}
      onClick={() => onDeleteRun(runId)}
      title={uk ? "Видалити запуск" : "Delete run"}
      aria-label={uk ? "Видалити запуск" : "Delete run"}
    >
      <svg
        width="13"
        height="13"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <polyline points="3 6 5 6 21 6" />
        <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
        <path d="M10 11v6M14 11v6" />
        <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
      </svg>
    </button>
  );
}

export function VrpAlgorithmsComparison({
  runs,
  isDark,
  language,
  fleetName,
  onDeleteRun,
}: Props) {
  const uk = language === "uk";
  const ink = isDark ? "#e4e4e7" : "#3f3f46";
  const muted = isDark ? "#a1a1aa" : "#71717a";

  const rows: Row[] = useMemo(
    () =>
      [...runs]
        .sort(
          (a, b) =>
            b.hospitalsCovered - a.hospitalsCovered ||
            a.totalCostSec - b.totalCostSec ||
            a.elapsedMs - b.elapsedMs,
        )
        .map((run, index) => ({
          ...run,
          label: formatVrpRunLabel(run.solver, run.routingAlg, run.gaInitMode),
          coveragePct:
            run.hospitalsTotal > 0
              ? (run.hospitalsCovered / run.hospitalsTotal) * 100
              : 0,
          routeMin: run.totalCostSec / 60,
          solveSec: run.elapsedMs / 1000,
          totalStops: run.routes.reduce((s, r) => s + r.stops, 0),
          color: runColor(run.solver, index),
        })),
    [runs],
  );

  const bestCoverageId = useMemo(() => {
    if (rows.length === 0) return null;
    const best = [...rows].sort(
      (a, b) =>
        b.coveragePct - a.coveragePct ||
        a.uncoveredCount - b.uncoveredCount ||
        a.routeMin - b.routeMin,
    )[0];
    return best?.id ?? null;
  }, [rows]);

  const bestRouteId = useMemo(() => {
    if (rows.length === 0) return null;
    const best = [...rows].sort(
      (a, b) => a.totalCostSec - b.totalCostSec || b.coveragePct - a.coveragePct,
    )[0];
    return best?.id ?? null;
  }, [rows]);

  const bestSolveId = useMemo(() => {
    if (rows.length === 0) return null;
    const best = [...rows].sort(
      (a, b) => a.elapsedMs - b.elapsedMs || b.coveragePct - a.coveragePct,
    )[0];
    return best?.id ?? null;
  }, [rows]);

  if (rows.length === 0) {
    return (
      <div className="px-3 py-8 flex items-center justify-center min-h-[120px]">
        <p className="text-[14px] text-center opacity-55 max-w-[280px] leading-snug">
          {uk
            ? "У цьому флоті ще немає збережених запусків для порівняння. Збережіть результат після VRP."
            : "This fleet has no saved runs yet. Save a result after solving VRP to compare algorithms."}
        </p>
      </div>
    );
  }

  const coverageChart = rows.map((r) => ({
    id: r.id,
    label: r.label,
    value: r.coveragePct,
    display: `${r.hospitalsCovered}/${r.hospitalsTotal} (${r.coveragePct.toFixed(0)}%)`,
    color: r.color,
    isBest: r.id === bestCoverageId,
  }));

  const routeChart = rows.map((r) => ({
    id: r.id,
    label: r.label,
    value: r.routeMin,
    display: `${r.routeMin.toFixed(1)} ${uk ? "хв" : "min"}`,
    color: r.color,
    isBest: r.id === bestRouteId,
  }));

  const solveChart = rows.map((r) => ({
    id: r.id,
    label: r.label,
    value: r.solveSec,
    display: `${r.solveSec.toFixed(1)} ${uk ? "с" : "s"}`,
    color: r.color,
    isBest: r.id === bestSolveId,
  }));

  const thStyle: CSSProperties = {
    color: muted,
    fontWeight: 600,
    fontSize: 12,
    textTransform: "uppercase",
    letterSpacing: "0.06em",
  };

  const tdStyle: CSSProperties = {
    color: ink,
    fontSize: 14,
  };

  return (
    <div className="px-3 pb-3 flex flex-col gap-2.5">
      {fleetName ? (
        <div className="flex flex-wrap items-center gap-2 px-0.5 shrink-0">
          <span className="text-[15px] font-semibold truncate">{fleetName}</span>
          <span
            className="text-xs px-2 py-0.5 rounded-full tabular-nums"
            style={{
              background: isDark ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.07)",
              color: muted,
            }}
          >
            {rows.length} {uk ? "запусків" : "runs"}
          </span>
        </div>
      ) : null}

      <div className="grid grid-cols-3 gap-1.5 shrink-0">
        {[
          {
            label: uk ? "Покриття" : "Coverage",
            value: rows.find((r) => r.id === bestCoverageId)?.label ?? "—",
            accent: rows.find((r) => r.id === bestCoverageId)?.color ?? ink,
          },
          {
            label: uk ? "Маршрут" : "Route time",
            value: rows.find((r) => r.id === bestRouteId)?.label ?? "—",
            accent: rows.find((r) => r.id === bestRouteId)?.color ?? ink,
          },
          {
            label: uk ? "Розрахунок" : "Solve time",
            value: rows.find((r) => r.id === bestSolveId)?.label ?? "—",
            accent: rows.find((r) => r.id === bestSolveId)?.color ?? ink,
          },
        ].map((kpi) => (
          <div key={kpi.label} style={cardSurface(isDark)} className="min-w-0">
            <div className="text-[11px] uppercase tracking-wider opacity-60 mb-1">
              {kpi.label}
            </div>
            <div
              className="text-[13px] font-semibold leading-snug line-clamp-2"
              style={{ color: kpi.accent }}
              title={kpi.value}
            >
              {kpi.value}
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-2 shrink-0">
        <MetricBarChart
          title={uk ? "Покриття лікарень" : "Hospital coverage"}
          unit="%"
          rows={coverageChart}
          isDark={isDark}
          uk={uk}
        />
        <MetricBarChart
          title={uk ? "Час маршруту" : "Route duration"}
          unit={uk ? "хв" : "min"}
          rows={routeChart}
          isDark={isDark}
          uk={uk}
        />
        <MetricBarChart
          title={uk ? "Час розрахунку" : "Solve duration"}
          unit={uk ? "с" : "s"}
          rows={solveChart}
          isDark={isDark}
          uk={uk}
        />
      </div>

      <div style={cardSurface(isDark)} className="overflow-hidden">
        <div className="text-sm font-semibold uppercase tracking-wider opacity-70 mb-2 px-0.5">
          {uk ? "Детальна таблиця" : "Detailed table"}
        </div>
        <div className="overflow-x-auto -mx-1 px-1">
          <table className="w-full border-collapse min-w-[560px]">
            <thead>
              <tr
                style={{
                  borderBottom: isDark
                    ? "1px solid rgba(255,255,255,0.1)"
                    : "1px solid rgba(0,0,0,0.08)",
                }}
              >
                {[
                  uk ? "Алгоритм" : "Algorithm",
                  uk ? "Покриття" : "Coverage",
                  uk ? "Маршрут" : "Route",
                  uk ? "Розрах." : "Solve",
                  uk ? "Недост." : "Missed",
                  uk ? "Зупинки" : "Stops",
                  uk ? "Дата" : "Date",
                  ...(onDeleteRun ? [""] : []),
                ].map((h, i) => (
                  <th
                    key={h || `action-${i}`}
                    className={`py-2 pr-2.5 ${h ? "text-left" : "text-right w-9"}`}
                    style={thStyle}
                    aria-hidden={!h}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const isCoverageBest = row.id === bestCoverageId;
                const isRouteBest = row.id === bestRouteId;
                const isSolveBest = row.id === bestSolveId;
                return (
                  <tr
                    key={row.id}
                    style={{
                      borderBottom: isDark
                        ? "1px solid rgba(255,255,255,0.06)"
                        : "1px solid rgba(0,0,0,0.05)",
                      background: isCoverageBest
                        ? isDark
                          ? `${row.color}12`
                          : `${row.color}0d`
                        : undefined,
                    }}
                  >
                    <td className="py-2.5 pr-2.5 max-w-[160px]" style={tdStyle}>
                      <span
                        className="font-semibold text-[13px] leading-snug block truncate"
                        style={{ color: row.color }}
                        title={row.label}
                      >
                        {row.label}
                      </span>
                      {row.name ? (
                        <span className="text-[11px] opacity-55 block truncate">
                          {row.name}
                        </span>
                      ) : null}
                    </td>
                    <td className="py-2.5 pr-2.5 tabular-nums" style={tdStyle}>
                      <span className={isCoverageBest ? "font-semibold" : ""}>
                        {row.hospitalsCovered}/{row.hospitalsTotal}
                      </span>
                      <span className="text-xs opacity-60 ml-1">
                        ({row.coveragePct.toFixed(0)}%)
                      </span>
                    </td>
                    <td
                      className={`py-2.5 pr-2.5 tabular-nums ${isRouteBest ? "font-semibold" : ""}`}
                      style={tdStyle}
                    >
                      {row.routeMin.toFixed(1)} {uk ? "хв" : "min"}
                    </td>
                    <td
                      className={`py-2.5 pr-2.5 tabular-nums ${isSolveBest ? "font-semibold" : ""}`}
                      style={tdStyle}
                    >
                      {row.solveSec.toFixed(1)} {uk ? "с" : "s"}
                    </td>
                    <td className="py-2.5 pr-2.5 tabular-nums" style={tdStyle}>
                      <span
                        style={{
                          color:
                            row.uncoveredCount > 0
                              ? isDark
                                ? "#fca5a5"
                                : "#b91c1c"
                              : isDark
                                ? "#86efac"
                                : "#047857",
                        }}
                      >
                        {row.uncoveredCount}
                      </span>
                    </td>
                    <td className="py-2.5 pr-2.5 tabular-nums" style={tdStyle}>
                      {row.totalStops}
                    </td>
                    <td
                      className="py-2.5 pr-2.5 text-xs tabular-nums whitespace-nowrap opacity-75"
                      style={tdStyle}
                    >
                      {formatDate(row.createdAt, language)}
                    </td>
                    {onDeleteRun ? (
                      <td className="py-2.5 pr-0 text-right">
                        <DeleteRunButton
                          runId={row.id}
                          isDark={isDark}
                          uk={uk}
                          onDeleteRun={onDeleteRun}
                        />
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
