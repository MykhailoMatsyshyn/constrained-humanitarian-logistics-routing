"use client";

import { useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import type { GaInitMode, VrpSolver } from "@/lib/api/vrp";
import {
  buildHospitalLookup,
  legMinutesFromVisitOrder,
  type HospitalPoint,
} from "@/lib/vrpRouteLegs";
import demoHospitalsJson from "@/data/demoVrpHospitals.json";
import { formatVrpRunLabel, formatVrpSolverLabel } from "../vrpRunLabels";
import { hubById, type VrpFleetVehicle } from "../vrpFleet";
import { layerSectionSurface } from "./sidebarLayerUi";

export type VrpComparisonRoute = {
  fleetId: string;
  stops: number;
  costSec: number;
  hospitalIds: string[];
  coordinates: [number, number][];
  color?: string;
};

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
  routes: VrpComparisonRoute[];
};

type Props = {
  runs: VrpComparisonRun[];
  fleet?: VrpFleetVehicle[];
  hospitals?: HospitalPoint[];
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

type TableRow = Row & {
  stopSpread: number;
  stopsMin: number;
  stopsMax: number;
  minPerStop: number;
  maxVehicleMin: number;
  vehicleTimeSpread: number;
  deltaRouteMin: number;
  deltaRoutePct: number;
  deltaSolveSec: number;
};

const VEHICLE_COLORS = ["#e74c3c", "#27ae60", "#3498db", "#e67e22"];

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
];

function runColor(solver: string, index: number): string {
  return SOLVER_COLORS[solver] ?? FALLBACK_COLORS[index % FALLBACK_COLORS.length]!;
}

function cardSurface(isDark: boolean): CSSProperties {
  return { ...layerSectionSurface(isDark), padding: 16 };
}

const DEMO_HOSPITALS = demoHospitalsJson as HospitalPoint[];

/** Matched body height for side-by-side fleet charts (stops vs time). */
const FLEET_PAIR_BODY_MIN_H = 212;

function segmentShade(base: string, index: number, count: number): string {
  if (count <= 1) return base;
  const t = 1 - (index / (count - 1)) * 0.38;
  return `color-mix(in srgb, ${base} ${Math.round(t * 100)}%, #000 8%)`;
}

function formatLegMin(minutes: number, uk: boolean): string {
  const unit = uk ? "хв" : "min";
  if (minutes < 10) return `${minutes.toFixed(1)} ${unit}`;
  return `${minutes.toFixed(1)} ${unit}`;
}

function mergeHospitalMaps(extra?: HospitalPoint[]): Map<string, HospitalPoint> {
  const m = buildHospitalLookup(DEMO_HOSPITALS);
  for (const h of extra ?? []) m.set(h.id, h);
  return m;
}

function findRun(
  runs: VrpComparisonRun[],
  solver: VrpSolver,
  routingAlg: "dijkstra" | "astar",
): VrpComparisonRun | undefined {
  return runs.find((r) => r.solver === solver && r.routingAlg === routingAlg);
}

function stopsPerVehicle(
  run: VrpComparisonRun | undefined,
  slots: Array<{ fleetId: string }>,
): number[] {
  return slots.map(
    (s) => run?.routes.find((r) => r.fleetId === s.fleetId)?.stops ?? 0,
  );
}

/** How evenly hospitals are split across the fleet (lower spread = fairer). */
function fleetBalanceMetrics(stops: number[]) {
  const total = stops.reduce((a, b) => a + b, 0);
  if (stops.length === 0 || total === 0) {
    return { min: 0, max: 0, spread: 0, avg: 0, shares: stops.map(() => 0) };
  }
  const min = Math.min(...stops);
  const max = Math.max(...stops);
  return {
    min,
    max,
    spread: max - min,
    avg: total / stops.length,
    shares: stops.map((s) => (s / total) * 100),
  };
}

function vehicleRouteTimeMetrics(run: VrpComparisonRun) {
  const mins = run.routes.map((r) => r.costSec / 60).filter((m) => m > 0);
  if (mins.length === 0) return { maxVehicleMin: 0, vehicleTimeSpread: 0 };
  const max = Math.max(...mins);
  const min = Math.min(...mins);
  return { maxVehicleMin: max, vehicleTimeSpread: max - min };
}

function routingAlgLabel(alg: "dijkstra" | "astar"): string {
  return alg === "astar" ? "A*" : "Dijk.";
}

function escapeCsv(value: string | number): string {
  const s = String(value);
  if (/[,"\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function exportTableRowsToCsv(tableRows: TableRow[], uk: boolean, fleetName?: string) {
  const headers = [
    uk ? "Алгоритм" : "Algorithm",
    uk ? "Маршрутизація" : "Routing",
    uk ? "Маршрут (хв)" : "Route (min)",
    uk ? "Δ (хв)" : "Δ (min)",
    uk ? "Δ%" : "Δ%",
    uk ? "Розрах. (с)" : "Solve (s)",
    uk ? "Δ с" : "Δ s",
    uk ? "Покриття (%)" : "Coverage (%)",
    uk ? "Покрито/Всього" : "Covered/Total",
    uk ? "Розкид зупинок" : "Stop spread",
    uk ? "Мін зупинок" : "Min stops",
    uk ? "Макс зупинок" : "Max stops",
    uk ? "Макс ТЗ (хв)" : "Max vehicle (min)",
    uk ? "Розкид ТЗ" : "Vehicle spread",
    uk ? "хв/зупинку" : "min/stop",
    uk ? "Недостатньо" : "Missed",
  ];

  const csvRows = tableRows.map((row) =>
    [
      formatVrpSolverLabel(row.solver, row.gaInitMode),
      routingAlgLabel(row.routingAlg),
      row.routeMin.toFixed(2),
      row.deltaRouteMin.toFixed(2),
      row.deltaRoutePct.toFixed(2),
      row.solveSec.toFixed(3),
      row.deltaSolveSec.toFixed(3),
      row.coveragePct.toFixed(1),
      `${row.hospitalsCovered}/${row.hospitalsTotal}`,
      row.stopSpread,
      row.stopsMin,
      row.stopsMax,
      row.maxVehicleMin > 0 ? row.maxVehicleMin.toFixed(2) : "",
      row.vehicleTimeSpread > 0 ? row.vehicleTimeSpread.toFixed(2) : "",
      row.minPerStop > 0 ? row.minPerStop.toFixed(2) : "",
      row.uncoveredCount,
    ]
      .map(escapeCsv)
      .join(","),
  );

  const bom = "\uFEFF";
  const content = [bom, headers.map(escapeCsv).join(","), ...csvRows].join("\n");
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const ts = new Date()
    .toISOString()
    .replace(/[:.]/g, "-")
    .slice(0, 16);
  const baseName = fleetName
    ? `${fleetName.replace(/[^\w\u0400-\u04FF]/g, "_")}_vrp_${ts}`
    : `vrp_comparison_${ts}`;
  a.href = url;
  a.download = `${baseName}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function fleetVehicleSlots(
  fleet: VrpFleetVehicle[] | undefined,
  runs: VrpComparisonRun[],
): Array<{ fleetId: string; label: string; shortLabel: string; color: string }> {
  const hubOrder = ["hub-1", "hub-2", "hub-3", "hub-4"];
  if (fleet?.length) {
    return [...fleet]
      .sort((a, b) => hubOrder.indexOf(a.hubId) - hubOrder.indexOf(b.hubId))
      .map((v, i) => ({
        fleetId: v.id,
        label: `V${i} (${v.vehicle.vehicleType ?? "?"})`,
        shortLabel: `V${i}`,
        color: VEHICLE_COLORS[i % VEHICLE_COLORS.length]!,
      }));
  }
  const ids = [...new Set(runs.flatMap((r) => r.routes.map((x) => x.fleetId)))];
  return ids.map((id, i) => ({
    fleetId: id,
    label: `V${i}`,
    shortLabel: `V${i}`,
    color: VEHICLE_COLORS[i % VEHICLE_COLORS.length]!,
  }));
}

function ChartHeader({
  title,
  subtitle,
  isDark,
}: {
  title: string;
  subtitle?: string;
  isDark: boolean;
}) {
  return (
    <div className="mb-3 px-0.5">
      <div
        className="text-[12px] uppercase tracking-wider font-semibold opacity-85"
        style={{ color: isDark ? "#e4e4e7" : "#3f3f46" }}
      >
        {title}
      </div>
      {subtitle ? (
        <div className="text-[13px] mt-1 opacity-55 leading-snug">{subtitle}</div>
      ) : null}
    </div>
  );
}

/** Horizontal bars — same visual language as the original metric charts. */
function MetricBarChart({
  title,
  unit,
  rows,
  isDark,
  uk,
}: {
  title: string;
  unit?: string;
  rows: Array<{
    id: string;
    label: string;
    value: number;
    display: string;
    color: string;
    isBest: boolean;
  }>;
  isDark: boolean;
  uk: boolean;
}) {
  const max = Math.max(...rows.map((r) => r.value), 1e-6);
  const trackBg = isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.06)";

  return (
    <div style={cardSurface(isDark)} className="flex flex-col min-w-0">
      <ChartHeader title={title} isDark={isDark} />
      <div className="flex flex-col gap-2">
        {rows.map((row) => {
          const pct = Math.max(6, (row.value / max) * 100);
          return (
            <div key={row.id} className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2 min-w-0">
                <span
                  className="text-[13px] font-medium truncate"
                  style={{ color: row.color }}
                  title={row.label}
                >
                  {row.label}
                </span>
                <span className="text-[13px] tabular-nums opacity-80 shrink-0">
                  {row.display}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div
                  className="flex-1 h-3.5 rounded-full overflow-hidden"
                  style={{ background: trackBg }}
                >
                  <div
                    className="h-full rounded-full transition-[width] duration-500 ease-out"
                    style={{
                      width: `${pct}%`,
                      background: `linear-gradient(90deg, ${row.color}bb, ${row.color})`,
                      boxShadow: row.isBest
                        ? `0 0 0 1px ${row.color}66`
                        : undefined,
                    }}
                  />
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
                  <span className="w-[52px] shrink-0" aria-hidden />
                )}
              </div>
            </div>
          );
        })}
      </div>
      {unit ? (
        <div className="text-[12px] opacity-45 mt-2 px-0.5">{unit}</div>
      ) : null}
    </div>
  );
}

function FleetStopsChart({
  run,
  slots,
  isDark,
  uk,
}: {
  run: VrpComparisonRun | undefined;
  slots: Array<{ fleetId: string; label: string; shortLabel: string; color: string }>;
  isDark: boolean;
  uk: boolean;
}) {
  const stops = stopsPerVehicle(run, slots);
  const bal = fleetBalanceMetrics(stops);
  const total = stops.reduce((a, b) => a + b, 0);
  const max = Math.max(...stops, 1);
  const avg = stops.length > 0 ? total / stops.length : 0;
  const trackBg = isDark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.035)";
  const barAreaH = 140;
  const yTicks = useMemo(() => {
    const step = max <= 8 ? 2 : max <= 16 ? 4 : 5;
    const ticks: number[] = [];
    for (let v = 0; v <= max; v += step) ticks.push(v);
    if (ticks[ticks.length - 1] !== max) ticks.push(max);
    return [...new Set(ticks)].sort((a, b) => a - b);
  }, [max]);

  const spreadColor =
    bal.spread <= 2
      ? isDark
        ? "#86efac"
        : "#059669"
      : bal.spread <= 5
        ? isDark
          ? "#fcd34d"
          : "#d97706"
        : isDark
          ? "#fca5a5"
          : "#dc2626";

  return (
    <div style={cardSurface(isDark)} className="flex flex-col min-w-0 h-full">
      <ChartHeader
        title={uk ? "Лікарні на транспортний засіб" : "Hospitals per vehicle"}
        subtitle={
          run
            ? uk
              ? "Зупинки на ТЗ · той самий запуск, що в «Сегментах»"
              : "Stops per vehicle · same run as Route segments"
            : uk
              ? "Оберіть запуск у панелі зверху"
              : "Select a run in the toolbar above"
        }
        isDark={isDark}
      />

      {!run ? (
        <p className="text-[14px] py-10 text-center opacity-50">—</p>
      ) : (
        <div
          className="flex flex-col flex-1 min-h-0"
          style={{ minHeight: FLEET_PAIR_BODY_MIN_H }}
        >
          <div className="flex flex-wrap items-center gap-2 mb-2.5 px-0.5 shrink-0">
            <span
              className="text-[14px] font-semibold tabular-nums px-2.5 py-1 rounded-lg"
              style={{
                color: spreadColor,
                background: `${spreadColor}18`,
                border: `1px solid ${spreadColor}40`,
              }}
            >
              {uk ? "Розкид" : "Spread"} {bal.spread} ({bal.min}–{bal.max})
            </span>
            <span className="text-[14px] opacity-55 tabular-nums ml-auto font-medium">
              {uk ? "Разом" : "Total"} {total} · Ø {avg.toFixed(1)}
            </span>
          </div>

          <div
            className="grid gap-0 rounded-2xl border overflow-hidden flex-1 min-h-[168px]"
            style={{
              gridTemplateColumns: "32px 1fr",
              background: trackBg,
              borderColor: isDark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.05)",
            }}
          >
            <div className="flex flex-col justify-between py-2 pl-1.5 text-[13px] tabular-nums opacity-55 font-medium h-full">
              {[...yTicks].reverse().map((t) => (
                <span key={t}>{t}</span>
              ))}
            </div>

            <div className="relative pr-2 pt-2 pb-1 flex-1 min-h-0 flex flex-col">
              {yTicks.map((t) =>
                t > 0 ? (
                  <div
                    key={t}
                    className="absolute left-0 right-2 border-t border-dashed pointer-events-none"
                    style={{
                      bottom: `${44 + (t / max) * barAreaH}px`,
                      borderColor: isDark
                        ? "rgba(255,255,255,0.07)"
                        : "rgba(0,0,0,0.06)",
                    }}
                  />
                ) : null,
              )}
              {avg > 0 ? (
                <div
                  className="absolute left-0 right-2 border-t-2 border-dashed pointer-events-none z-0"
                  style={{
                    bottom: `${44 + (avg / max) * barAreaH}px`,
                    borderColor: isDark
                      ? "rgba(255,255,255,0.2)"
                      : "rgba(0,0,0,0.12)",
                  }}
                />
              ) : null}

              <div
                className="grid grid-cols-4 gap-2 items-end shrink-0"
                style={{ height: barAreaH, marginBottom: 44 }}
              >
                {slots.map((slot, i) => {
                  const n = stops[i] ?? 0;
                  const pct = (n / max) * 100;
                  return (
                    <div
                      key={slot.fleetId}
                      className="flex flex-col items-center h-full min-w-0"
                    >
                      <span className="text-[16px] font-bold tabular-nums mb-1 leading-none shrink-0">
                        {n > 0 ? n : "—"}
                      </span>
                      <div className="flex-1 w-full max-w-[48px] flex flex-col justify-end min-h-[4px]">
                        <div
                          className="w-full rounded-t-lg"
                          style={{
                            height: `${Math.max(pct, n > 0 ? 10 : 0)}%`,
                            minHeight: n > 0 ? 6 : 0,
                            background: `linear-gradient(180deg, ${slot.color}ee, ${slot.color})`,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-4 gap-2 absolute left-0 right-2 bottom-1 shrink-0">
                {slots.map((slot, i) => {
                  const share = total > 0 ? (stops[i]! / total) * 100 : 0;
                  return (
                    <div key={slot.fleetId} className="text-center min-w-0 px-0.5">
                      <div
                        className="text-[15px] font-bold truncate"
                        style={{ color: slot.color }}
                        title={slot.label}
                      >
                        {slot.shortLabel}
                      </div>
                      <div className="text-[14px] opacity-60 tabular-nums font-semibold">
                        {share > 0 ? `${share.toFixed(0)}%` : "—"}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Route minutes per vehicle + donut share of fleet driving time. */
function FleetTimeShareChart({
  run,
  slots,
  isDark,
  uk,
}: {
  run: VrpComparisonRun | undefined;
  slots: Array<{ fleetId: string; label: string; shortLabel: string; color: string }>;
  isDark: boolean;
  uk: boolean;
}) {
  const trackBg = isDark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.035)";

  const items = slots.map((slot) => {
    const route = run?.routes.find((r) => r.fleetId === slot.fleetId);
    const minutes = route ? route.costSec / 60 : 0;
    return { ...slot, minutes };
  });

  const total = items.reduce((s, x) => s + x.minutes, 0);
  const max = Math.max(...items.map((x) => x.minutes), 1e-6);
  const avg = items.length > 0 ? total / items.length : 0;

  const donutGradient = useMemo(() => {
    if (total <= 0) return isDark ? "#3f3f46" : "#e4e4e7";
    let acc = 0;
    const parts = items
      .filter((x) => x.minutes > 0)
      .map((x) => {
        const pct = (x.minutes / total) * 100;
        const start = acc;
        acc += pct;
        return `${x.color} ${start}% ${acc}%`;
      });
    return `conic-gradient(${parts.join(", ")})`;
  }, [items, total, isDark]);

  return (
    <div style={cardSurface(isDark)} className="flex flex-col min-w-0 h-full">
      <ChartHeader
        title={uk ? "Час маршруту по ТЗ" : "Route time per vehicle"}
        subtitle={
          run
            ? uk
              ? "Частка загального часу в дорозі · той самий запуск"
              : "Share of total driving time · same run"
            : uk
              ? "Оберіть запуск у панелі зверху"
              : "Select a run in the toolbar above"
        }
        isDark={isDark}
      />

      {!run ? (
        <p className="text-[14px] py-10 text-center opacity-50 flex-1">—</p>
      ) : (
        <div
          className="flex flex-col flex-1 min-h-0"
          style={{ minHeight: FLEET_PAIR_BODY_MIN_H }}
        >
        <div
          className="rounded-2xl border p-3 flex flex-col sm:flex-row gap-3 items-stretch flex-1 min-h-0 h-full"
          style={{
            minHeight: FLEET_PAIR_BODY_MIN_H,
            background: trackBg,
            borderColor: isDark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.05)",
          }}
        >
          <div className="flex items-center justify-center shrink-0 w-[46%] min-w-[7.5rem] max-w-[11.5rem] sm:max-w-[12.5rem] py-1 self-stretch">
            <div className="relative w-full max-w-[152px] aspect-square">
              <div
                className="w-full h-full rounded-full"
                style={{
                  background: donutGradient,
                  boxShadow: isDark
                    ? "0 4px 20px rgba(0,0,0,0.35)"
                    : "0 4px 16px rgba(0,0,0,0.08)",
                }}
              />
              <div
                className="absolute inset-[20%] rounded-full flex flex-col items-center justify-center text-center"
                style={{
                  background: isDark
                    ? "rgba(20,20,22,0.92)"
                    : "rgba(255,255,255,0.94)",
                }}
              >
                <span className="text-[24px] font-bold tabular-nums leading-none">
                  {total.toFixed(0)}
                </span>
                <span className="text-[14px] opacity-55 mt-0.5 font-medium">
                  {uk ? "хв разом" : "min total"}
                </span>
              </div>
            </div>
          </div>

          <div className="flex-1 w-full flex flex-col gap-3 min-w-0 justify-center py-0.5">
            {items.map((item) => {
              const pct = total > 0 ? (item.minutes / total) * 100 : 0;
              const barPct = (item.minutes / max) * 100;
              const vsAvg =
                avg > 0 && item.minutes > 0
                  ? item.minutes - avg
                  : 0;
              return (
                <div key={item.fleetId} className="min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span
                      className="text-[15px] font-bold inline-flex items-center gap-1.5"
                      style={{ color: item.color }}
                    >
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ background: item.color }}
                      />
                      {item.shortLabel}
                    </span>
                    <span className="text-[15px] font-bold tabular-nums shrink-0">
                      {item.minutes > 0 ? item.minutes.toFixed(1) : "—"}
                      <span className="text-[14px] font-medium opacity-55 ml-1">
                        {uk ? "хв" : "m"}
                      </span>
                      <span
                        className="text-[14px] font-semibold ml-2"
                        style={{ color: item.color }}
                      >
                        {pct > 0 ? `${pct.toFixed(0)}%` : ""}
                      </span>
                    </span>
                  </div>
                  <div
                    className="h-3.5 rounded-full overflow-hidden"
                    style={{
                      background: isDark
                        ? "rgba(255,255,255,0.08)"
                        : "rgba(0,0,0,0.06)",
                    }}
                  >
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${Math.max(barPct, item.minutes > 0 ? 6 : 0)}%`,
                        background: `linear-gradient(90deg, ${item.color}99, ${item.color})`,
                      }}
                    />
                  </div>
                  {vsAvg !== 0 && item.minutes > 0 ? (
                    <div className="text-[13px] opacity-55 mt-0.5 tabular-nums font-medium">
                      {vsAvg > 0 ? "+" : ""}
                      {vsAvg.toFixed(1)} {uk ? "хв vs сер." : "m vs avg"}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
        </div>
      )}
    </div>
  );
}

/** All algorithms: share of hospitals per vehicle + balance spread. */
function FleetDistributionChart({
  rows,
  slots,
  isDark,
  uk,
}: {
  rows: Row[];
  slots: Array<{ fleetId: string; label: string; shortLabel: string; color: string }>;
  isDark: boolean;
  uk: boolean;
}) {
  const trackBg = isDark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.035)";
  const borderCard = isDark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.05)";

  const chartRows = useMemo(() => {
    return rows
      .map((row) => {
        const stops = stopsPerVehicle(row, slots);
        const bal = fleetBalanceMetrics(stops);
        return { ...row, stops, ...bal };
      })
      .sort((a, b) => a.spread - b.spread || a.totalCostSec - b.totalCostSec);
  }, [rows, slots]);

  const balanceLabel = (spread: number) => {
    if (spread <= 2) return uk ? "рівномірно" : "even";
    if (spread <= 5) return uk ? "помірно" : "moderate";
    return uk ? "перекіс" : "skewed";
  };

  const balanceColor = (spread: number) => {
    if (spread <= 2) return isDark ? "#86efac" : "#059669";
    if (spread <= 5) return isDark ? "#fcd34d" : "#d97706";
    return isDark ? "#fca5a5" : "#dc2626";
  };

  const thMuted = isDark ? "rgba(255,255,255,0.45)" : "rgba(0,0,0,0.45)";

  return (
    <div style={cardSurface(isDark)} className="flex flex-col min-w-0">
      <ChartHeader
        title={uk ? "Розподіл лікарень по флоту" : "Hospital split across fleet"}
        subtitle={
          uk
            ? "Усі алгоритми · ширина смуги = частка зупинок на ТЗ · ~25% на авто = рівномірно"
            : "All algorithms · bar width = stop share · ~25% per vehicle = even"
        }
        isDark={isDark}
      />

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mb-3 px-1 text-[14px] opacity-70 font-medium">
        {slots.map((slot) => (
          <span key={slot.fleetId} className="inline-flex items-center gap-1.5">
            <span
              className="w-3.5 h-3.5 rounded-sm shrink-0"
              style={{ background: slot.color }}
            />
            {slot.shortLabel}
          </span>
        ))}
      </div>

      <div
        className="rounded-2xl border overflow-hidden"
        style={{ borderColor: borderCard, background: trackBg }}
      >
        <div
          className="hidden sm:grid gap-2 px-3 py-2 border-b text-[12px] uppercase tracking-wide font-semibold"
          style={{
            gridTemplateColumns: "minmax(9rem, 28%) minmax(0, 1.6fr) 5.5rem",
            borderColor: isDark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.05)",
            color: thMuted,
          }}
        >
          <span>{uk ? "Алгоритм" : "Algorithm"}</span>
          <span>{uk ? "Частка зупинок" : "Stop share"}</span>
          <span className="text-right">{uk ? "Розкид" : "Spread"}</span>
        </div>

        <div
          className="overflow-y-auto overflow-x-hidden max-h-[min(440px,55vh)]"
          style={{ scrollbarWidth: "thin" }}
        >
          {chartRows.map((row) => {
            const bColor = balanceColor(row.spread);
            const bLabel = balanceLabel(row.spread);
            const routeLabel = `${row.routeMin.toFixed(1)} ${uk ? "хв" : "min"}`;
            const ink = isDark ? "#e4e4e7" : "#27272a";
            return (
              <div
                key={row.id}
                className="grid gap-2 sm:gap-3 px-3 py-3 border-b last:border-b-0 items-center"
                style={{
                  gridTemplateColumns: "minmax(0,1fr)",
                  borderColor: isDark
                    ? "rgba(255,255,255,0.05)"
                    : "rgba(0,0,0,0.04)",
                }}
              >
                <div
                  className="grid gap-2 sm:gap-3 items-center min-w-0"
                  style={{
                    gridTemplateColumns: "minmax(9rem, 28%) minmax(0, 1.6fr) 5.5rem",
                  }}
                >
                  <div className="min-w-0 flex gap-2">
                    <span
                      className="w-1.5 shrink-0 rounded-full self-stretch"
                      style={{ background: row.color }}
                    />
                    <div className="min-w-0 flex-1">
                      <div
                        className="text-[16px] font-semibold leading-snug break-words"
                        style={{ color: row.color }}
                        title={row.label}
                      >
                        {row.label}
                      </div>
                      <div className="text-[13px] opacity-55 tabular-nums mt-0.5 font-medium">
                        {routeLabel}
                      </div>
                      <div className="flex flex-nowrap items-baseline gap-x-2.5 mt-1.5 tabular-nums">
                        {row.stops.map((n, i) => (
                          <span
                            key={slots[i]!.fleetId}
                            className="inline-flex items-baseline gap-1 shrink-0 whitespace-nowrap"
                            title={`${slots[i]!.shortLabel}: ${n}`}
                          >
                            <span
                              className="text-[12px] font-semibold"
                              style={{ color: slots[i]!.color }}
                            >
                              {slots[i]!.shortLabel}
                            </span>
                            <span
                              className="text-[14px] font-semibold"
                              style={{ color: ink }}
                            >
                              {n}
                            </span>
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="min-w-0 flex flex-col gap-1">
                    <div
                      className="relative flex h-8 rounded-xl overflow-hidden ring-1 ring-black/5"
                      style={{
                        background: isDark
                          ? "rgba(0,0,0,0.15)"
                          : "rgba(255,255,255,0.5)",
                      }}
                    >
                      {[25, 50, 75].map((mark) => (
                        <div
                          key={mark}
                          className="absolute top-0 bottom-0 w-px pointer-events-none opacity-25"
                          style={{
                            left: `${mark}%`,
                            background: isDark ? "#fff" : "#000",
                          }}
                        />
                      ))}
                      {row.shares.map((pct, i) =>
                        pct > 0 ? (
                          <div
                            key={slots[i]!.fleetId}
                            className="h-full flex items-center justify-center min-w-[3px]"
                            style={{
                              width: `${pct}%`,
                              background: slots[i]!.color,
                            }}
                            title={`${slots[i]!.shortLabel}: ${row.stops[i]} (${pct.toFixed(0)}%)`}
                          >
                            {pct >= 10 ? (
                              <span className="text-[13px] font-bold text-white drop-shadow-sm px-0.5">
                                {pct.toFixed(0)}%
                              </span>
                            ) : null}
                          </div>
                        ) : null,
                      )}
                    </div>
                    <div className="flex min-w-0 gap-0.5 h-4">
                      {row.shares.map((pct, i) =>
                        pct > 0 && pct < 10 ? (
                          <span
                            key={slots[i]!.fleetId}
                            className="text-[11px] font-semibold tabular-nums truncate text-center"
                            style={{
                              width: `${pct}%`,
                              color: slots[i]!.color,
                              minWidth: 14,
                            }}
                          >
                            {pct.toFixed(0)}%
                          </span>
                        ) : null,
                      )}
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <div
                      className="text-[18px] font-bold tabular-nums leading-none"
                      style={{ color: bColor }}
                    >
                      {row.spread}
                    </div>
                    <div className="text-[13px] opacity-55 tabular-nums mt-1 font-medium">
                      {row.min}–{row.max}
                    </div>
                    <span
                      className="inline-block mt-1.5 text-[12px] font-semibold px-2 py-0.5 rounded-full"
                      style={{
                        color: bColor,
                        background: `${bColor}20`,
                        border: `1px solid ${bColor}44`,
                      }}
                    >
                      {bLabel}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <p className="text-[13px] opacity-50 mt-2.5 px-0.5 leading-snug">
        {uk
          ? "Пунктирні лінії на 25 / 50 / 75% — орієнтир для рівного розподілу. Одна широка смуга ≈ одне авто забрало майже всі лікарні."
          : "Guides at 25 / 50 / 75% mark an even split. One wide segment ≈ one vehicle took nearly all hospitals."}
      </p>
    </div>
  );
}

function RunPicker({
  runs,
  value,
  onChange,
  isDark,
  uk,
}: {
  runs: VrpComparisonRun[];
  value: string;
  onChange: (id: string) => void;
  isDark: boolean;
  uk: boolean;
}) {
  const border = isDark ? "rgba(255,255,255,0.14)" : "rgba(0,0,0,0.1)";
  return (
    <label className="flex items-center gap-2 text-[11px] opacity-70 shrink-0">
      <span className="uppercase tracking-wide font-semibold">
        {uk ? "Запуск" : "Run"}
      </span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="text-[13px] font-medium rounded-lg px-2.5 py-1.5 max-w-[220px] truncate cursor-pointer"
        style={{
          border: `1px solid ${border}`,
          background: isDark ? "rgba(0,0,0,0.25)" : "rgba(255,255,255,0.9)",
          color: isDark ? "#e4e4e7" : "#27272a",
        }}
      >
        {runs.map((r) => (
          <option key={r.id} value={r.id}>
            {formatVrpRunLabel(r.solver, r.routingAlg, r.gaInitMode)}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Horizontal timelines: hub → hospitals, time on every segment. */
function FleetSegmentsChart({
  run,
  fleet,
  slots,
  hospitalById,
  isDark,
  uk,
}: {
  run: VrpComparisonRun | undefined;
  fleet: VrpFleetVehicle[] | undefined;
  slots: Array<{ fleetId: string; label: string; shortLabel: string; color: string }>;
  hospitalById: Map<string, HospitalPoint>;
  isDark: boolean;
  uk: boolean;
}) {
  const trackBg = isDark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.035)";
  const borderCard = isDark ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.06)";

  const vehicles = slots.map((slot) => {
    const route = run?.routes.find((r) => r.fleetId === slot.fleetId);
    const vehicle = fleet?.find((v) => v.id === slot.fleetId);
    const hub = vehicle ? hubById(vehicle.hubId) : undefined;
    const legs = route
      ? legMinutesFromVisitOrder(route, hub ?? null, hospitalById)
      : [];
    const total = legs.reduce((s, l) => s + l.minutes, 0);
    return { ...slot, legs, total, stops: route?.stops ?? 0 };
  });

  const fleetTotalMin = vehicles.reduce((s, v) => s + v.total, 0);

  return (
    <div
      style={cardSurface(isDark)}
      className="flex flex-col min-w-0 lg:col-span-2"
    >
      <ChartHeader
        title={uk ? "Сегменти маршруту" : "Route segments"}
        subtitle={
          run
            ? uk
              ? `Штаб → лікарні · сума флоту ${fleetTotalMin.toFixed(1)} хв`
              : `Hub → hospitals · fleet total ${fleetTotalMin.toFixed(1)} min`
            : uk
              ? "Оберіть запуск у панелі зверху"
              : "Select a run in the toolbar above"
        }
        isDark={isDark}
      />

      {!run ? (
        <p className="text-[14px] py-12 text-center opacity-50">—</p>
      ) : (
        <div
          className={
            vehicles.length <= 1
              ? "grid grid-cols-1 gap-3"
              : "grid grid-cols-1 md:grid-cols-2 gap-3"
          }
        >
          {vehicles.map((v) => {
            const perStop =
              v.stops > 0 ? (v.total / v.stops).toFixed(1) : "—";
            return (
              <div
                key={v.fleetId}
                className="rounded-2xl p-3.5 border"
                style={{
                  background: isDark
                    ? "rgba(255,255,255,0.03)"
                    : "rgba(255,255,255,0.55)",
                  borderColor: borderCard,
                }}
              >
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mb-2.5">
                  <span
                    className="inline-flex items-center gap-1.5 text-[16px] font-bold"
                    style={{ color: v.color }}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ background: v.color }}
                    />
                    {v.shortLabel}
                  </span>
                  <span
                    className="text-[14px] opacity-50 truncate max-w-[160px]"
                    title={v.label}
                  >
                    {v.label.replace(v.shortLabel, "").replace(/[()]/g, "").trim()}
                  </span>
                  <span
                    className="text-[18px] font-bold tabular-nums ml-auto"
                    style={{ color: v.color }}
                  >
                    {v.total > 0 ? formatLegMin(v.total, uk) : "—"}
                  </span>
                </div>

                <div className="flex flex-wrap gap-2 text-[15px] opacity-65 mb-2.5 tabular-nums font-medium">
                  <span>
                    {v.stops} {uk ? "зупинок" : "stops"}
                  </span>
                  <span>·</span>
                  <span>
                    {perStop} {uk ? "хв/зуп." : "m/stop"}
                  </span>
                  {v.legs.length > 0 ? (
                    <>
                      <span>·</span>
                      <span>
                        {v.legs.length} {uk ? "сегм." : "legs"}
                      </span>
                    </>
                  ) : null}
                </div>

                {v.legs.length === 0 ? (
                  <p className="text-[13px] opacity-40 py-2">—</p>
                ) : (
                  <>
                    <div
                      className="flex h-12 rounded-xl overflow-hidden ring-1 ring-black/5"
                      style={{ background: trackBg }}
                    >
                      {v.legs.map((leg, j) => {
                        const w =
                          v.total > 0 ? (leg.minutes / v.total) * 100 : 0;
                        const legTag = uk ? leg.labelUk : leg.labelEn;
                        const showPct = w >= 11;
                        const showMin = w >= 7;
                        return (
                          <div
                            key={j}
                            className="h-full flex flex-col items-center justify-center min-w-[3px] px-0.5 border-r border-white/25 last:border-r-0"
                            style={{
                              width: `${Math.max(w, 2)}%`,
                              background: segmentShade(v.color, j, v.legs.length),
                            }}
                            title={[
                              legTag,
                              `${leg.minutes.toFixed(1)} ${uk ? "хв" : "min"}`,
                              leg.destinationName,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          >
                            {showMin ? (
                              <span className="text-[14px] font-bold text-white tabular-nums leading-none drop-shadow">
                                {leg.minutes.toFixed(1)}
                              </span>
                            ) : null}
                            {showPct ? (
                              <span className="text-[13px] font-semibold text-white/90 leading-none mt-0.5">
                                {((leg.minutes / v.total) * 100).toFixed(0)}%
                              </span>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>

                    <div
                      className="grid grid-cols-1 gap-2 mt-2.5 overflow-y-auto pr-0.5"
                      style={{ scrollbarWidth: "thin", maxHeight: "160px" }}
                    >
                      {v.legs.map((leg, j) => {
                        const legTag = uk ? leg.labelUk : leg.labelEn;
                        const pct =
                          v.total > 0
                            ? ((leg.minutes / v.total) * 100).toFixed(0)
                            : "0";
                        const dest = leg.destinationName;
                        return (
                          <div
                            key={j}
                            className="flex items-center gap-2.5 rounded-xl px-3 py-3 text-[15px]"
                            style={{
                              background: isDark
                                ? "rgba(255,255,255,0.05)"
                                : "rgba(0,0,0,0.04)",
                            }}
                          >
                            <span
                              className="shrink-0 w-12 font-bold tabular-nums text-center rounded-md py-1 text-[14px]"
                              style={{
                                color: v.color,
                                background: `${v.color}22`,
                              }}
                            >
                              {legTag}
                            </span>
                            <span
                              className="min-w-0 flex-1 truncate opacity-75 leading-snug text-[15px]"
                              title={dest ?? undefined}
                            >
                              {dest ?? (uk ? "переїзд" : "leg")}
                            </span>
                            <span className="shrink-0 tabular-nums text-right">
                              <span
                                className="font-bold text-[18px]"
                                style={{ color: v.color }}
                              >
                                {leg.minutes.toFixed(1)}
                              </span>
                              <span className="opacity-55 ml-0.5 text-[16px]">
                                {uk ? "хв" : "m"}
                              </span>
                              <span
                                className="block text-[15px] font-semibold opacity-60 text-right mt-0.5"
                              >
                                {pct}%
                              </span>
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function FleetChartsToolbar({
  runs,
  segmentRunId,
  onSegmentRunId,
  run,
  isDark,
  uk,
}: {
  runs: VrpComparisonRun[];
  segmentRunId: string;
  onSegmentRunId: (id: string) => void;
  run: VrpComparisonRun | undefined;
  isDark: boolean;
  uk: boolean;
}) {
  const label = run
    ? formatVrpRunLabel(run.solver, run.routingAlg, run.gaInitMode)
    : "—";
  return (
    <div
      className="lg:col-span-2 flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3 py-2.5 border"
      style={{
        ...layerSectionSurface(isDark),
        padding: "10px 14px",
        borderColor: isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.06)",
      }}
    >
      <div className="min-w-0">
        <div className="text-[11px] uppercase tracking-wider font-semibold opacity-55">
          {uk ? "Запуск для графіків флоту" : "Run for fleet charts"}
        </div>
        <div className="text-[14px] font-semibold truncate opacity-90 mt-0.5">
          {label}
        </div>
      </div>
      {runs.length > 0 ? (
        <RunPicker
          runs={runs}
          value={segmentRunId}
          onChange={onSegmentRunId}
          isDark={isDark}
          uk={uk}
        />
      ) : null}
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
      style={{ color: isDark ? "#fca5a5" : "#b91c1c" }}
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
  fleet,
  hospitals,
  isDark,
  language,
  fleetName,
  onDeleteRun,
}: Props) {
  const uk = language === "uk";
  const hospitalById = useMemo(
    () => mergeHospitalMaps(hospitals),
    [hospitals],
  );
  const ink = isDark ? "#e4e4e7" : "#3f3f46";
  const muted = isDark ? "#a1a1aa" : "#71717a";
  const border = isDark ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.08)";

  const rows: Row[] = useMemo(
    () =>
      [...runs]
        .sort(
          (a, b) =>
            a.totalCostSec - b.totalCostSec ||
            b.hospitalsCovered - a.hospitalsCovered ||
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

  const bestRouteId = useMemo(() => {
    if (rows.length === 0) return null;
    return [...rows].sort((a, b) => a.totalCostSec - b.totalCostSec)[0]?.id ?? null;
  }, [rows]);

  const bestSolveId = useMemo(() => {
    if (rows.length === 0) return null;
    return [...rows].sort((a, b) => a.elapsedMs - b.elapsedMs)[0]?.id ?? null;
  }, [rows]);

  const vehicleSlots = useMemo(
    () => fleetVehicleSlots(fleet, runs),
    [fleet, runs],
  );

  const tableRows: TableRow[] = useMemo(() => {
    if (rows.length === 0) return [];
    const bestRouteMin = Math.min(...rows.map((r) => r.routeMin));
    const bestSolveSec = Math.min(...rows.map((r) => r.solveSec));
    return rows.map((row) => {
      const stops = stopsPerVehicle(row, vehicleSlots);
      const bal = fleetBalanceMetrics(stops);
      const vehicleTimes = vehicleRouteTimeMetrics(row);
      return {
        ...row,
        stopSpread: bal.spread,
        stopsMin: bal.min,
        stopsMax: bal.max,
        minPerStop: row.totalStops > 0 ? row.routeMin / row.totalStops : 0,
        maxVehicleMin: vehicleTimes.maxVehicleMin,
        vehicleTimeSpread: vehicleTimes.vehicleTimeSpread,
        deltaRouteMin: row.routeMin - bestRouteMin,
        deltaRoutePct:
          bestRouteMin > 0
            ? ((row.routeMin - bestRouteMin) / bestRouteMin) * 100
            : 0,
        deltaSolveSec: row.solveSec - bestSolveSec,
      };
    });
  }, [rows, vehicleSlots]);

  const bestSpreadId = useMemo(() => {
    if (tableRows.length === 0) return null;
    const minSpread = Math.min(...tableRows.map((r) => r.stopSpread));
    return tableRows.find((r) => r.stopSpread === minSpread)?.id ?? null;
  }, [tableRows]);

  const bestMaxVehicleId = useMemo(() => {
    if (tableRows.length === 0) return null;
    const minMax = Math.min(
      ...tableRows.map((r) => r.maxVehicleMin).filter((m) => m > 0),
    );
    if (!Number.isFinite(minMax)) return null;
    return tableRows.find((r) => r.maxVehicleMin === minMax)?.id ?? null;
  }, [tableRows]);

  const greedyDijkstra = useMemo(
    () => findRun(runs, "greedy", "dijkstra"),
    [runs],
  );
  const defaultSegmentRunId = useMemo(() => {
    const preferred =
      greedyDijkstra ??
      [...runs].sort((a, b) => a.totalCostSec - b.totalCostSec)[0];
    return preferred?.id ?? runs[0]?.id ?? "";
  }, [runs, greedyDijkstra]);

  const [segmentRunId, setSegmentRunId] = useState(defaultSegmentRunId);

  useEffect(() => {
    if (!runs.some((r) => r.id === segmentRunId)) {
      setSegmentRunId(defaultSegmentRunId);
    }
  }, [runs, segmentRunId, defaultSegmentRunId]);

  const segmentRun = useMemo(
    () => runs.find((r) => r.id === segmentRunId) ?? greedyDijkstra,
    [runs, segmentRunId, greedyDijkstra],
  );

  if (rows.length === 0) {
    return (
      <div className="px-3 py-8 flex items-center justify-center min-h-[120px]">
        <p className="text-[14px] text-center opacity-55 max-w-[280px] leading-snug">
          {uk
            ? "У цьому флоті ще немає збережених запусків для порівняння."
            : "This fleet has no saved runs yet. Save a result after solving VRP."}
        </p>
      </div>
    );
  }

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
    letterSpacing: "0.05em",
  };

  return (
    <div className="px-3 pb-3 flex flex-col gap-3 text-[14px] leading-snug">
      {fleetName ? (
        <div className="flex flex-wrap items-center gap-2 px-0.5 shrink-0 mb-0.5">
          <span className="text-[17px] font-semibold truncate">{fleetName}</span>
          <span
            className="text-[13px] px-2.5 py-0.5 rounded-full tabular-nums opacity-70"
            style={{
              background: isDark ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.06)",
            }}
          >
            {rows.length} {uk ? "запусків" : "runs"}
          </span>
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5 shrink-0">
        <MetricBarChart
          title={uk ? "Час маршруту" : "Route duration"}
          unit={uk ? "хвилини · менше = краще" : "minutes · lower is better"}
          rows={routeChart}
          isDark={isDark}
          uk={uk}
        />
        <MetricBarChart
          title={uk ? "Час розрахунку" : "Solve duration"}
          unit={uk ? "секунди · менше = краще" : "seconds · lower is better"}
          rows={solveChart}
          isDark={isDark}
          uk={uk}
        />
      </div>

      <FleetDistributionChart
        rows={rows}
        slots={vehicleSlots}
        isDark={isDark}
        uk={uk}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5 shrink-0 items-stretch">
        <FleetChartsToolbar
          runs={runs}
          segmentRunId={segmentRunId || defaultSegmentRunId}
          onSegmentRunId={setSegmentRunId}
          run={segmentRun}
          isDark={isDark}
          uk={uk}
        />
        <FleetTimeShareChart
          run={segmentRun}
          slots={vehicleSlots}
          isDark={isDark}
          uk={uk}
        />
        <FleetStopsChart
          run={segmentRun}
          slots={vehicleSlots}
          isDark={isDark}
          uk={uk}
        />
        <FleetSegmentsChart
          run={segmentRun}
          fleet={fleet}
          slots={vehicleSlots}
          hospitalById={hospitalById}
          isDark={isDark}
          uk={uk}
        />
      </div>

      <div style={cardSurface(isDark)} className="overflow-hidden">
        <div className="flex items-center justify-between gap-3 mb-2 px-0.5 min-w-0">
          <div className="text-[12px] uppercase tracking-wider font-semibold opacity-70">
            {uk ? "Детальна таблиця" : "Detailed table"}
          </div>
          <button
            type="button"
            title={uk ? "Завантажити CSV" : "Download CSV"}
            onClick={() => exportTableRowsToCsv(tableRows, uk, fleetName)}
            className="flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider transition-[background,opacity] duration-150 hover:opacity-90 active:scale-95 cursor-pointer"
            style={{
              background: isDark ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.06)",
              color: isDark ? "#d4d4d8" : "#3f3f46",
              border: isDark
                ? "1px solid rgba(255,255,255,0.14)"
                : "1px solid rgba(0,0,0,0.1)",
            }}
          >
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            CSV
          </button>
        </div>
        <div className="overflow-x-auto -mx-1 px-1">
          <table className="w-full border-collapse min-w-[800px]">
            <thead>
              <tr style={{ borderBottom: `1px solid ${border}` }}>
                {[
                  uk ? "Алгоритм" : "Algorithm",
                  uk ? "Маршр." : "Routing",
                  uk ? "Маршрут" : "Route",
                  uk ? "Δ" : "Δ",
                  uk ? "Δ%" : "Δ%",
                  uk ? "Розрах." : "Solve",
                  uk ? "Δ с" : "Δ s",
                  uk ? "Покриття" : "Coverage",
                  uk ? "Розкид" : "Spread",
                  uk ? "Max ТЗ" : "Max V",
                  uk ? "хв/зуп." : "m/stop",
                  uk ? "Недост." : "Missed",
                  ...(onDeleteRun ? [""] : []),
                ].map((h, i) => (
                  <th
                    key={h || `act-${i}`}
                    className={`py-2 pr-2 text-left whitespace-nowrap ${i === 0 ? "pl-3" : ""} ${h ? "" : "text-right w-9"}`}
                    style={thStyle}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tableRows.map((row) => {
                const isRouteBest = row.id === bestRouteId;
                const isSolveBest = row.id === bestSolveId;
                const isSpreadBest = row.id === bestSpreadId;
                const isMaxVehicleBest = row.id === bestMaxVehicleId;
                const deltaRoute =
                  Math.abs(row.deltaRouteMin) < 0.05
                    ? "—"
                    : `${row.deltaRouteMin > 0 ? "+" : ""}${row.deltaRouteMin.toFixed(1)}`;
                const deltaRoutePct =
                  Math.abs(row.deltaRoutePct) < 0.05
                    ? "—"
                    : `${row.deltaRoutePct > 0 ? "+" : ""}${row.deltaRoutePct.toFixed(1)}%`;
                const deltaSolve =
                  Math.abs(row.deltaSolveSec) < 0.05
                    ? "—"
                    : `${row.deltaSolveSec > 0 ? "+" : ""}${row.deltaSolveSec.toFixed(1)}`;
                const deltaWarm = isDark ? "#fdba74" : "#c2410c";
                const deltaColor = (v: string) => (v === "—" ? muted : deltaWarm);
                return (
                  <tr
                    key={row.id}
                    style={{
                      borderBottom: isDark
                        ? "1px solid rgba(255,255,255,0.06)"
                        : "1px solid rgba(0,0,0,0.05)",
                      background: isRouteBest
                        ? isDark
                          ? `${row.color}14`
                          : `${row.color}0c`
                        : undefined,
                    }}
                  >
                    <td className="py-2 pr-3 pl-3 max-w-[148px]">
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-1.5 h-1.5 rounded-sm shrink-0"
                          style={{ background: row.color }}
                        />
                        <span
                          className="font-semibold text-[13px] truncate"
                          style={{ color: ink }}
                          title={row.label}
                        >
                          {formatVrpSolverLabel(row.solver, row.gaInitMode)}
                        </span>
                      </span>
                    </td>
                    <td
                      className="py-2 pr-2 tabular-nums text-[12px] whitespace-nowrap"
                      style={{ color: muted }}
                    >
                      {routingAlgLabel(row.routingAlg)}
                    </td>
                    <td
                      className={`py-2 pr-2 tabular-nums text-[13px] whitespace-nowrap ${isRouteBest ? "font-semibold" : ""}`}
                      style={{ color: ink }}
                    >
                      {row.routeMin.toFixed(1)}
                    </td>
                    <td
                      className="py-2 pr-2 tabular-nums text-[12px] whitespace-nowrap"
                      style={{ color: deltaColor(deltaRoute) }}
                    >
                      {deltaRoute}
                    </td>
                    <td
                      className="py-2 pr-2 tabular-nums text-[12px] whitespace-nowrap"
                      style={{ color: deltaColor(deltaRoutePct) }}
                    >
                      {deltaRoutePct}
                    </td>
                    <td
                      className={`py-2 pr-2 tabular-nums text-[13px] whitespace-nowrap ${isSolveBest ? "font-semibold" : ""}`}
                      style={{ color: ink }}
                    >
                      {row.solveSec.toFixed(1)} {uk ? "с" : "s"}
                    </td>
                    <td
                      className="py-2 pr-2 tabular-nums text-[12px] whitespace-nowrap"
                      style={{ color: deltaColor(deltaSolve) }}
                    >
                      {deltaSolve}
                    </td>
                    <td className="py-2 pr-2 tabular-nums whitespace-nowrap">
                      <div className="text-[13px] font-medium" style={{ color: ink }}>
                        {row.coveragePct.toFixed(0)}%
                      </div>
                      <div className="text-[11px] opacity-55">
                        {row.hospitalsCovered}/{row.hospitalsTotal}
                      </div>
                    </td>
                    <td className="py-2 pr-2 tabular-nums whitespace-nowrap">
                      <div
                        className={`text-[13px] ${isSpreadBest ? "font-semibold" : ""}`}
                        style={{ color: ink }}
                      >
                        {row.stopSpread}
                      </div>
                      <div className="text-[11px] opacity-55">
                        {row.stopsMin}–{row.stopsMax}
                      </div>
                    </td>
                    <td className="py-2 pr-2 tabular-nums whitespace-nowrap">
                      <div
                        className={`text-[13px] ${isMaxVehicleBest ? "font-semibold" : ""}`}
                        style={{ color: ink }}
                      >
                        {row.maxVehicleMin > 0 ? row.maxVehicleMin.toFixed(1) : "—"}
                      </div>
                      {row.vehicleTimeSpread > 0 ? (
                        <div className="text-[11px] opacity-55">
                          Δ {row.vehicleTimeSpread.toFixed(1)}
                        </div>
                      ) : null}
                    </td>
                    <td
                      className="py-2 pr-2 tabular-nums text-[13px] whitespace-nowrap"
                      style={{ color: muted }}
                    >
                      {row.minPerStop > 0 ? row.minPerStop.toFixed(1) : "—"}
                    </td>
                    <td className="py-2 pr-2 tabular-nums text-[13px] whitespace-nowrap">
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
                    {onDeleteRun ? (
                      <td className="py-2 text-right">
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
