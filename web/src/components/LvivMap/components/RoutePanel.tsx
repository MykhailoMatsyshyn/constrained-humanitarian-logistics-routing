"use client";

import { useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { useLanguage } from "@/components/LanguageProvider";
import { SIDEBAR_PANEL_MAX_PX } from "@/components/SidebarPanelToggle";
import { restrictionFits } from "../helpers";
import {
  blockerShort,
  detourCost,
  type MapRouteBlocker,
  type RouteDetour,
} from "./RouteBlockers";
import type {
  RestrictionPoint,
  RouteInfo,
  RouteStep,
  RouteAlgorithm,
  VehicleParams,
} from "../types";

export function RoutePanel({
  step,
  info,
  algorithm,
  panelOpen,
  isDark,
  overlayStyle,
  routePickingActive,
  onClear,
  warnings,
  vehicle,
  graphRouteUsesTraffic = false,
  driveButton,
  driveControls,
  blockers = [],
  detour = null,
  detourPending = false,
  onShowBlocker,
}: {
  step: RouteStep;
  info: RouteInfo | null;
  algorithm: RouteAlgorithm;
  panelOpen: boolean;
  isDark: boolean;
  overlayStyle: CSSProperties;
  routePickingActive: boolean;
  onClear: () => void;
  warnings: RestrictionPoint[];
  vehicle: VehicleParams;
  graphRouteUsesTraffic?: boolean;
  /** Optional "drive in 3D" button shown in the metrics row. */
  driveButton?: ReactNode;
  /** Player bar shown under the metrics row while the drive view is open. */
  driveControls?: ReactNode;
  /** Restrictions near the route the vehicle does not fit (see routeBlockers.ts). */
  blockers?: MapRouteBlocker[];
  /** Comparison with the same trip for a small car (see RouteDetour). */
  detour?: RouteDetour | null;
  /** True while the car route is still loading: the reason is not known yet. */
  detourPending?: boolean;
  /** Fly to a blocker and open its card. */
  onShowBlocker?: (id: number) => void;
}) {
  const { language } = useLanguage();
  // Which blocker "Show" opens next (cycles when there are several).
  const [showIdx, setShowIdx] = useState(0);
  const color =
    algorithm === "dijkstra"
      ? isDark
        ? "#6ee7b7"
        : "#047857"
      : algorithm === "astar"
        ? isDark
          ? "#7dd3fc"
          : "#0369a1"
        : isDark
          ? "#fcd34d"
          : "#b45309";
  const label =
    algorithm === "astar" ? "A*" : algorithm === "google" ? "Google" : "Dijkstra";

  const fmtTime = (sec: number | null) => {
    if (sec === null) return "—";
    const m = Math.floor(sec / 60);
    const s = Math.round(sec % 60);
    return language === "en"
      ? m > 0
        ? `${m} min ${s} s`
        : `${s} s`
      : m > 0
        ? `${m} хв ${s} с`
        : `${s} с`;
  };
  const fmtDist = (m: number | null) => {
    if (m === null) return "—";
    return language === "en"
      ? m >= 1000
        ? `${(m / 1000).toFixed(2)} km`
        : `${Math.round(m)} m`
      : m >= 1000
        ? `${(m / 1000).toFixed(2)} км`
        : `${Math.round(m)} м`;
  };
  const fmtDelay = (sec: number) => {
    const rounded = Math.round(sec);
    if (rounded <= 0) return language === "en" ? "fastest" : "найшвидший";
    const m = Math.floor(rounded / 60);
    const s = rounded % 60;
    return language === "en"
      ? `+${m > 0 ? `${m} min ` : ""}${s} s`
      : `+${m > 0 ? `${m} хв ` : ""}${s} с`;
  };
  const panelShift = panelOpen
    ? `translate(calc(-50% - ${SIDEBAR_PANEL_MAX_PX / 2}px), 0)`
    : "translate(-50%, 0)";
  const altAccent = (idx: number) => {
    if (idx === 0) return isDark ? "#93c5fd" : "#1d4ed8";
    if (idx === 1) return isDark ? "#a5b4fc" : "#4338ca";
    if (idx === 2) return isDark ? "#86efac" : "#166534";
    return isDark ? "#f9a8d4" : "#be185d";
  };
  const visibleGoogleAlternatives =
    info?.google_alternatives?.filter((alt) => Number(alt.delay_sec ?? 0) > 0) ?? [];

  if (step === "idle" && routePickingActive) {
    return (
      <div
        className="absolute bottom-20 left-1/2 z-10 px-4 py-2 rounded-full text-base select-none pointer-events-none transition-transform duration-300 ease-out"
        style={{ ...overlayStyle, transform: panelShift }}
      >
        <span className="opacity-60">
          {language === "en"
            ? "Click on the map to choose the start point"
            : "Клікніть на мапі, щоб вибрати точку старту"}
        </span>
      </div>
    );
  }

  if (step === "idle") return null;

  if (step === "start-set") {
    return (
      <div
        className="absolute bottom-20 left-1/2 z-10 flex items-center gap-3 px-4 py-2.5 rounded-2xl text-base select-none transition-transform duration-300 ease-out"
        style={{ ...overlayStyle, transform: panelShift }}
      >
        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
        <span className="opacity-70">
          {language === "en"
            ? "Choose destination point"
            : "Виберіть кінцеву точку"}
        </span>
        <button
          onClick={onClear}
          className="ml-1 opacity-40 hover:opacity-70 transition-opacity cursor-pointer"
          title={language === "en" ? "Cancel" : "Скасувати"}
        >
          ✕
        </button>
      </div>
    );
  }

  if (step === "loading") {
    return (
      <div
        className="absolute bottom-20 left-1/2 z-10 flex items-center gap-3 px-4 py-2.5 rounded-2xl text-base select-none transition-transform duration-300 ease-out"
        style={{ ...overlayStyle, transform: panelShift }}
      >
        <span
          className="px-3 py-1 rounded-full text-sm font-semibold tracking-wide"
          style={{
            background: `${color}22`,
            color,
            border: `1px solid ${color}44`,
          }}
        >
          {label}
        </span>
        <span className="w-3.5 h-3.5 rounded-full border-2 border-current border-t-transparent animate-spin opacity-60" />
        <span className="opacity-70">
          {graphRouteUsesTraffic
            ? language === "en"
              ? "Building route with traffic"
              : "Будуємо маршрут з урахуванням заторів"
            : language === "en"
              ? "Building route"
              : "Будуємо маршрут"}
        </span>
      </div>
    );
  }

  const en = language === "en";
  const onRoute = blockers.filter((b) => b.onRoute);
  // Real reasons of the detour, and places that are only near the route.
  const causes = blockers.filter((b) => !b.onRoute && b.cause);
  const nearby = blockers.filter((b) => !b.onRoute && !b.cause);
  const cost = detourCost(detour, en);
  const warnOnly = warnings.filter(
    (r) => restrictionFits(r, vehicle) === "warn",
  );
  const showNext = (list: MapRouteBlocker[]) => {
    if (!onShowBlocker || list.length === 0) return;
    const b = list[showIdx % list.length];
    setShowIdx((i) => i + 1);
    onShowBlocker(b.r.id);
  };
  const plural = (n: number) => (n === 1 ? "" : "s");
  // 1 / 2–4 / 5+ обмеження / обмеження / обмежень
  const ukMany = (n: number) =>
    n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20)
      ? "обмеження"
      : n % 10 === 1 && n % 100 !== 11
        ? "обмеження"
        : "обмежень";

  return (
    <div
      className="absolute bottom-20 left-1/2 z-10 flex flex-col items-center gap-2 text-base select-none transition-transform duration-300 ease-out"
      style={{ transform: panelShift }}
    >
      {onRoute.length > 0 && (
        <button
          type="button"
          onClick={() => showNext(onRoute)}
          className="flex items-center gap-2.5 px-3.5 py-2 rounded-2xl cursor-pointer text-left"
          title={en ? "Show on the map" : "Показати на карті"}
          style={{
            ...overlayStyle,
            background: isDark
              ? "linear-gradient(180deg, rgba(127,29,29,0.30) 0%, rgba(69,10,10,0.22) 100%)"
              : "linear-gradient(180deg, rgba(254,226,226,0.82) 0%, rgba(254,202,202,0.72) 100%)",
            border: isDark
              ? "1px solid rgba(248,113,113,0.42)"
              : "1px solid rgba(239,68,68,0.40)",
            color: isDark ? "#fca5a5" : "#b91c1c",
          }}
        >
          <BanIcon />
          <span className="font-semibold">
            {en
              ? `${onRoute.length} restriction${plural(onRoute.length)} on the route block your vehicle`
              : `${onRoute.length} ${ukMany(onRoute.length)} на маршруті не пропуска${onRoute.length === 1 ? "є" : "ють"} твою машину`}
          </span>
          <span className="opacity-70">· {blockerShort(onRoute[showIdx % onRoute.length], en)}</span>
          <ShowChip en={en} />
        </button>
      )}
      {onRoute.length === 0 && causes.length > 0 && (
        <button
          type="button"
          onClick={() => showNext(causes)}
          className="flex items-center gap-2.5 px-3.5 py-2 rounded-2xl cursor-pointer text-left"
          title={en ? "Show on the map" : "Показати на карті"}
          style={{
            ...overlayStyle,
            background: isDark
              ? "linear-gradient(180deg, rgba(6,78,59,0.32) 0%, rgba(2,44,34,0.22) 100%)"
              : "linear-gradient(180deg, rgba(209,250,229,0.85) 0%, rgba(167,243,208,0.7) 100%)",
            border: isDark
              ? "1px solid rgba(52,211,153,0.4)"
              : "1px solid rgba(5,150,105,0.35)",
            color: isDark ? "#6ee7b7" : "#047857",
          }}
        >
          <DetourIcon />
          <span className="font-semibold">
            {en
              ? `Route goes around ${causes.length} restriction${plural(causes.length)}`
              : `Маршрут обʼїжджає ${causes.length} ${ukMany(causes.length)}`}
          </span>
          <span className="opacity-70">· {blockerShort(causes[showIdx % causes.length], en)}</span>
          {cost && (
            <span
              className="rounded-full px-2 py-0.5 text-[13px] font-semibold tabular-nums whitespace-nowrap"
              style={{
                background: isDark ? "rgba(52,211,153,0.16)" : "rgba(5,150,105,0.12)",
              }}
              title={en ? "Compared with a small car" : "Порівняно з легковиком"}
            >
              {cost}
            </span>
          )}
          <ShowChip en={en} />
        </button>
      )}
      {onRoute.length === 0 && causes.length === 0 && nearby.length > 0 && !detourPending && (
        <button
          type="button"
          onClick={() => showNext(nearby)}
          className="flex items-center gap-2.5 px-3.5 py-2 rounded-2xl cursor-pointer text-left"
          title={en ? "Show on the map" : "Показати на карті"}
          style={{
            ...overlayStyle,
            color: isDark ? "#cbd5e1" : "#475569",
          }}
        >
          <WarnIcon />
          <span>
            {en
              ? `${nearby.length} restriction${plural(nearby.length)} for your vehicle near the route`
              : `Поруч із маршрутом ${nearby.length} ${ukMany(nearby.length)} для твоєї машини`}
          </span>
          <span className="opacity-70">· {blockerShort(nearby[showIdx % nearby.length], en)}</span>
          <ShowChip en={en} />
        </button>
      )}
      {warnOnly.length > 0 && blockers.length === 0 && (
        <div
          className="flex items-center gap-2.5 px-3.5 py-2 rounded-2xl"
          style={{
            ...overlayStyle,
            background: isDark
              ? "linear-gradient(180deg, rgba(120,53,15,0.30) 0%, rgba(69,26,3,0.20) 100%)"
              : "linear-gradient(180deg, rgba(254,243,199,0.85) 0%, rgba(253,230,138,0.72) 100%)",
            border: isDark
              ? "1px solid rgba(251,191,36,0.42)"
              : "1px solid rgba(217,119,6,0.38)",
            color: isDark ? "#fcd34d" : "#b45309",
          }}
        >
          <WarnIcon />
          <span>
            {language === "en"
              ? `Route passes near ${warnOnly.length} restriction${warnOnly.length === 1 ? "" : "s"}`
              : `Маршрут проходить поряд з ${warnOnly.length} обмеженням`}
          </span>
        </div>
      )}

      {info?.traffic_unavailable && (
        <div
          className="flex items-center gap-2.5 px-3.5 py-2 rounded-2xl max-w-[min(92vw,980px)]"
          style={{
            ...overlayStyle,
            background: isDark
              ? "linear-gradient(180deg, rgba(120,53,15,0.30) 0%, rgba(69,26,3,0.20) 100%)"
              : "linear-gradient(180deg, rgba(254,243,199,0.85) 0%, rgba(253,230,138,0.72) 100%)",
            border: isDark
              ? "1px solid rgba(251,191,36,0.42)"
              : "1px solid rgba(217,119,6,0.38)",
            color: isDark ? "#fcd34d" : "#b45309",
          }}
        >
          <WarnIcon />
          <span className="text-sm">
            {language === "en"
              ? "Traffic requested but backend has no TOMTOM_API_KEY — route built without jam penalties."
              : "Затори увімкнено, але на бекенді немає TOMTOM_API_KEY — маршрут без штрафів за затори."}
          </span>
        </div>
      )}

      <div
        className="flex items-center gap-3 px-3 py-2 rounded-2xl whitespace-nowrap max-w-[min(92vw,980px)]"
        style={{
          ...overlayStyle,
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
        >
          {label}
        </span>
        <div className="flex items-center gap-2.5 flex-nowrap">
          <Metric icon={<TimeIcon />} value={fmtTime(info?.total_time_sec ?? null)} />
          <Sep />
          <Metric icon={<DistanceIcon />} value={fmtDist(info?.total_dist_m ?? null)} />
          {info?.nodes_explored != null && (
            <>
              <Sep />
              <Metric
                icon={<NodesIcon />}
                value={`${info.nodes_explored} ${language === "en" ? "nodes" : "вузлів"}`}
              />
            </>
          )}
          {info?.elapsed_ms != null && (
            <>
              <Sep />
              <Metric
                icon={<SpeedIcon />}
                value={`${info.elapsed_ms.toFixed(1)} ${language === "en" ? "ms" : "мс"}`}
              />
            </>
          )}
        </div>
        {driveButton}
        <button
          onClick={onClear}
          className="ml-1 text-lg opacity-45 hover:opacity-80 transition-opacity shrink-0 cursor-pointer"
          title={language === "en" ? "Clear route" : "Очистити маршрут"}
        >
          ✕
        </button>
      </div>
      {driveControls}
      {algorithm === "google" && visibleGoogleAlternatives.length > 0 && (
          <div
            className="flex items-center gap-2.5 px-3 py-2 rounded-2xl max-w-[min(92vw,980px)] overflow-x-auto"
            style={{
              ...overlayStyle,
              border: isDark
                ? "1px solid rgba(255,255,255,0.14)"
                : "1px solid rgba(255,255,255,0.92)",
            }}
          >
            <span className="text-sm opacity-65 whitespace-nowrap font-medium">
              {language === "en" ? "Alternatives:" : "Альтернативи:"}
            </span>
            {visibleGoogleAlternatives.map((alt, idx) => (
              <span
                key={`${alt.label}-${idx}`}
                className="px-2.5 py-1.5 rounded-xl text-sm whitespace-nowrap inline-flex items-center gap-1.5"
                style={{
                  color: isDark ? "#e5e7eb" : "#1f2937",
                  background: isDark
                    ? "linear-gradient(180deg, rgba(39,39,42,0.75) 0%, rgba(24,24,27,0.68) 100%)"
                    : "linear-gradient(180deg, rgba(255,255,255,0.9) 0%, rgba(255,255,255,0.78) 100%)",
                  border: isDark
                    ? `1px solid ${altAccent(idx)}4A`
                    : `1px solid ${altAccent(idx)}3D`,
                }}
              >
                <span
                  className="inline-block w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ background: altAccent(idx) }}
                />
                <span className="font-medium opacity-90">{alt.label}</span>
                <span className="opacity-50">·</span>
                <span className="tabular-nums">{fmtTime(alt.duration_sec)}</span>
                <span className="opacity-65">({fmtDelay(alt.delay_sec)})</span>
              </span>
            ))}
          </div>
        )}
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
      <path
        d="M10 6.5V10L12.8 11.6"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function DistanceIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" className="w-4 h-4">
      <path
        d="M10 17.2s4.5-4.8 4.5-7.8A4.5 4.5 0 1 0 5.5 9.4c0 3 4.5 7.8 4.5 7.8Z"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <circle cx="10" cy="9.2" r="1.7" fill="currentColor" />
    </svg>
  );
}

function NodesIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" className="w-4 h-4">
      <circle cx="4.5" cy="5" r="2" fill="currentColor" />
      <circle cx="15.5" cy="6" r="2" fill="currentColor" />
      <circle cx="10" cy="15" r="2" fill="currentColor" />
      <path
        d="M6.2 5.8 8.6 13.4M13.8 6.8 11.4 13.4M6.3 5.4h7.4"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

function SpeedIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" className="w-4 h-4">
      <path
        d="M3.8 13.6A6.7 6.7 0 1 1 16.2 13.6"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="m10 10 3-2.2"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <circle cx="10" cy="10" r="1.3" fill="currentColor" />
    </svg>
  );
}

function ShowChip({ en }: { en: boolean }) {
  return (
    <span className="ml-0.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold bg-current/10">
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10z" />
        <circle cx="12" cy="11" r="2" />
      </svg>
      {en ? "Show" : "Показати"}
    </span>
  );
}

function DetourIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 20V9a5 5 0 0 1 5-5h0a5 5 0 0 1 5 5v6a5 5 0 0 0 5 5h1" />
      <path d="M17 17l3 3-3 3" />
    </svg>
  );
}

function BanIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" className="w-4 h-4 shrink-0">
      <circle cx="10" cy="10" r="7" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M6.2 13.8 13.8 6.2"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function WarnIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" className="w-4 h-4 shrink-0">
      <path
        d="M10.8 4.9a1 1 0 0 0-1.6 0L4 12.8A1 1 0 0 0 4.8 14.4h10.4a1 1 0 0 0 .8-1.6L10.8 4.9Z"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <path
        d="M10 8v2.8M10 12.8v.2"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}
