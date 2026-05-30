"use client";

import type { CSSProperties, ReactNode } from "react";
import { SIDEBAR_PANEL_MAX_PX } from "@/components/SidebarPanelToggle";

type VrpResultPanelProps = {
  solverLabel: string;
  routingAlg: "dijkstra" | "astar";
  hospitalsCovered: number;
  hospitalsTotal: number;
  totalCostSec: number;
  elapsedMs: number;
  uncoveredCount: number;
  isDark: boolean;
  language: "en" | "uk";
  overlayStyle: CSSProperties;
  panelOpen: boolean;
  onClear: () => void;
};

export function VrpResultPanel({
  solverLabel,
  routingAlg,
  hospitalsCovered,
  hospitalsTotal,
  totalCostSec,
  elapsedMs,
  uncoveredCount,
  isDark,
  language,
  overlayStyle,
  panelOpen,
  onClear,
}: VrpResultPanelProps) {
  const color =
    routingAlg === "astar"
      ? isDark
        ? "#7dd3fc"
        : "#0369a1"
      : isDark
        ? "#6ee7b7"
        : "#047857";
  const algLabel = routingAlg === "astar" ? "A*" : "Dijkstra";
  const routeMin = totalCostSec > 0 ? totalCostSec / 60 : 0;
  const elapsedSec = elapsedMs > 0 ? elapsedMs / 1000 : 0;

  const panelShift = panelOpen
    ? `translate(calc(-50% - ${SIDEBAR_PANEL_MAX_PX / 2}px), 0)`
    : "translate(-50%, 0)";

  return (
    <div
      className="absolute bottom-20 left-1/2 z-10 flex items-center gap-3 px-3 py-2 rounded-2xl whitespace-nowrap max-w-[min(92vw,980px)] text-base select-none transition-transform duration-300 ease-out"
      style={{
        ...overlayStyle,
        transform: panelShift,
        border: isDark
          ? "1px solid rgba(255,255,255,0.14)"
          : "1px solid rgba(255,255,255,0.92)",
      }}
    >
      <span
        className="px-3 py-1 rounded-full text-sm font-semibold tracking-wide"
        style={{
          background: `${color}22`,
          color,
          border: `1px solid ${color}44`,
        }}
      >{`${solverLabel} (${algLabel})`}</span>
      <div className="flex items-center gap-2.5 flex-nowrap">
        <Metric
          icon={<HospitalsIcon />}
          value={`${hospitalsCovered}/${hospitalsTotal} ${language === "en" ? "hospitals" : "лікарень"}`}
        />
        <Sep />
        <Metric
          icon={<TimeIcon />}
          value={`${routeMin.toFixed(1)} ${language === "en" ? "min" : "хв"}`}
        />
        <Sep />
        <Metric
          icon={<SpeedIcon />}
          value={`${elapsedSec.toFixed(1)} ${language === "en" ? "s" : "с"}`}
        />
        {uncoveredCount > 0 && (
          <>
            <Sep />
            <Metric
              icon={<WarnIcon />}
              value={
                language === "en"
                  ? `unreachable ${uncoveredCount}`
                  : `недоступно ${uncoveredCount}`
              }
            />
          </>
        )}
      </div>
      <button
        onClick={onClear}
        className="ml-1 text-lg opacity-45 hover:opacity-80 transition-opacity shrink-0 cursor-pointer"
        title={language === "en" ? "Clear VRP routes" : "Прибрати VRP маршрути"}
      >
        ✕
      </button>
    </div>
  );
}

function Metric({ icon, value }: { icon: ReactNode; value: string }) {
  return (
    <span className="flex items-center gap-1.5 whitespace-nowrap">
      <span className="w-4 h-4 leading-none opacity-85">{icon}</span>
      <span className="font-medium tabular-nums text-base">{value}</span>
    </span>
  );
}

function Sep() {
  return <span className="opacity-20">·</span>;
}

function TimeIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" className="w-4 h-4">
      <circle cx="10" cy="10" r="7" stroke="currentColor" strokeWidth="1.8" />
      <path d="M10 6.5V10L12.8 11.6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function SpeedIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" className="w-4 h-4">
      <path d="M3.8 13.6A6.7 6.7 0 1 1 16.2 13.6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="m10 10 3-2.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="10" cy="10" r="1.3" fill="currentColor" />
    </svg>
  );
}

function HospitalsIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" className="w-4 h-4">
      <path d="M5.5 5.5h9v9h-9z" stroke="currentColor" strokeWidth="1.6" />
      <path d="M10 7.2v5.6M7.2 10h5.6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function WarnIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" className="w-4 h-4">
      <path d="M10.8 4.9a1 1 0 0 0-1.6 0L4 12.8A1 1 0 0 0 4.8 14.4h10.4a1 1 0 0 0 .8-1.6L10.8 4.9Z" stroke="currentColor" strokeWidth="1.6" />
      <path d="M10 8v2.8M10 12.8v.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}
