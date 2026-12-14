"use client";

import type { FeatureCollection } from "geojson";
import { useLanguage } from "@/components/LanguageProvider";
import {
  ButtonHeightLimit,
  ButtonRoadPriority,
  ButtonTrafficSignals,
  ButtonTurningHazards,
  ButtonWeightWays,
  ButtonWidthLimit,
} from "./Buttons";
import { DISABLE_TOMTOM_TRAFFIC_UI } from "../constants";
import {
  layerControlStyle,
  layerSectionIconWell,
  layerSectionSurface,
} from "./sidebarLayerUi";

type SidebarMapLayerGroupsProps = {
  isDark: boolean;

  showWeightWays: boolean;
  weightCount: number;
  onToggleWeightWays: () => void;

  showWidthLimitWays: boolean;
  widthCount: number;
  onToggleWidthLimitWays: () => void;

  showHeightLimitWays: boolean;
  heightCount: number;
  onToggleHeightLimitWays: () => void;

  showTurningHazards: boolean;
  turningCount: number;
  turningHasData: boolean;
  turningVehicleReady: boolean;
  turningLoading: boolean;
  turningTemporarilyOff: boolean;
  onToggleTurningHazards: () => void;

  showRoadPriority: boolean;
  onToggleRoadPriority: () => void;

  showTrafficSignals: boolean;
  trafficSignalsCount: number;
  trafficSignalsLoading: boolean;
  onToggleTrafficSignals: () => void;

  tomtomAvailable: boolean;
  trafficEnabled: boolean;
  onToggleTraffic: () => void;
  hasIncidents: boolean;
  trafficLoading: boolean;
  trafficData: FeatureCollection | null;
  lastUpdated: Date | null;
  fmt: (d: Date) => string;
};

/* ── Monochrome inline icons ────────────────────────────────────────────── */

const ICON_BASE = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.7,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

function IconTruck({ size = 16 }: { size?: number }) {
  return (
    <svg {...ICON_BASE} width={size} height={size}>
      <rect x="2" y="7" width="13" height="11" rx="1.5" />
      <path d="M15 9h4l3 4v5h-7" />
      <circle cx="6" cy="19.5" r="1.8" />
      <circle cx="17.5" cy="19.5" r="1.8" />
    </svg>
  );
}

function IconRoad({ size = 16 }: { size?: number }) {
  return (
    <svg {...ICON_BASE} width={size} height={size}>
      <path d="M5 21l3-18" />
      <path d="M19 21l-3-18" />
      <path d="M12 4v2M12 10v2M12 16v2" />
    </svg>
  );
}

function IconTrafficCone({ size = 16 }: { size?: number }) {
  return (
    <svg {...ICON_BASE} width={size} height={size}>
      <path d="M9.5 4.5l-5.5 15h16l-5.5-15z" />
      <path d="M7 15h10" />
      <path d="M8.5 10.5h7" />
    </svg>
  );
}

/* ── Section heading ────────────────────────────────────────────────────── */

function SectionHeading({
  icon,
  label,
  isDark,
  anyActive,
}: {
  icon: React.ReactNode;
  label: string;
  isDark: boolean;
  anyActive?: boolean;
}) {
  const ink = isDark ? "#e4e4e7" : "#27272a";
  const muted = isDark ? "#71717a" : "#a1a1aa";

  return (
    <div className="flex items-center gap-2.5 mb-3 px-0.5">
      <span
        className="inline-flex items-center justify-center w-8 h-8 rounded-xl shrink-0"
        style={{
          ...layerSectionIconWell(isDark, Boolean(anyActive)),
          color: anyActive ? ink : muted,
        }}
        aria-hidden
      >
        {icon}
      </span>

      <span
        className="text-[11px] font-semibold uppercase tracking-wide truncate"
        style={{ color: anyActive ? ink : muted }}
      >
        {label}
      </span>

      {anyActive && (
        <span
          className="ml-auto h-1.5 w-1.5 shrink-0 rounded-full"
          style={{ background: isDark ? "#a1a1aa" : "#71717a" }}
          aria-hidden
        />
      )}
    </div>
  );
}

/* ── Main component ─────────────────────────────────────────────────────── */

export function SidebarMapLayerGroups(props: SidebarMapLayerGroupsProps) {
  const { language } = useLanguage();
  const { isDark } = props;

  const sectionStyle = layerSectionSurface(isDark);

  const anyVehicleActive =
    props.showWeightWays ||
    props.showWidthLimitWays ||
    props.showHeightLimitWays ||
    props.showTurningHazards;

  const anyRoadActive =
    props.trafficEnabled ||
    props.showTrafficSignals ||
    props.showRoadPriority;

  return (
    <div className="flex flex-col gap-2">
      {/* ── Vehicle limits: Weight / Width / Height / Length ────────────── */}
      <div style={sectionStyle}>
        <SectionHeading
          icon={<IconTruck size={17} />}
          label={language === "en" ? "Vehicle limits" : "Обмеження ТЗ"}
          isDark={isDark}
          anyActive={anyVehicleActive}
        />
        <div className="grid grid-cols-4 gap-2">
          <ButtonWeightWays
            active={props.showWeightWays}
            isDark={isDark}
            count={props.weightCount}
            onClick={props.onToggleWeightWays}
            compact
          />
          <ButtonWidthLimit
            active={props.showWidthLimitWays}
            isDark={isDark}
            count={props.widthCount}
            onClick={props.onToggleWidthLimitWays}
            compact
          />
          <ButtonHeightLimit
            active={props.showHeightLimitWays}
            isDark={isDark}
            count={props.heightCount}
            onClick={props.onToggleHeightLimitWays}
            compact
          />
          <ButtonTurningHazards
            active={props.showTurningHazards}
            isDark={isDark}
            count={props.turningCount}
            hasData={props.turningHasData}
            vehicleReady={props.turningVehicleReady}
            loading={props.turningLoading}
            temporarilyOff={props.turningTemporarilyOff}
            onClick={props.onToggleTurningHazards}
            compact
            label={language === "en" ? "Length" : "Довжина"}
          />
        </div>
      </div>

      {/* ── Traffic & roads: Traffic / Signals / Road types ─────────────── */}
      <div style={sectionStyle}>
        <SectionHeading
          icon={<IconRoad size={17} />}
          label={language === "en" ? "Traffic & roads" : "Трафік та дороги"}
          isDark={isDark}
          anyActive={anyRoadActive}
        />
        <div
          className={`grid gap-2 ${
            DISABLE_TOMTOM_TRAFFIC_UI ? "grid-cols-2" : "grid-cols-3"
          }`}
        >
          {/* TomTom traffic tile is hidden while DISABLE_TOMTOM_TRAFFIC_UI is true. */}
          {!DISABLE_TOMTOM_TRAFFIC_UI && (
            <TrafficTileButton
              isDark={isDark}
              available={props.tomtomAvailable}
              enabled={props.trafficEnabled}
              hasIncidents={props.hasIncidents}
              loading={props.trafficLoading}
              onClick={props.onToggleTraffic}
            />
          )}
          <ButtonTrafficSignals
            active={props.showTrafficSignals}
            isDark={isDark}
            count={props.trafficSignalsCount}
            loading={props.trafficSignalsLoading}
            onClick={props.onToggleTrafficSignals}
            compact
          />
          <ButtonRoadPriority
            active={props.showRoadPriority}
            isDark={isDark}
            onClick={props.onToggleRoadPriority}
            compact
          />
        </div>

        {!DISABLE_TOMTOM_TRAFFIC_UI &&
          props.tomtomAvailable &&
          props.trafficEnabled && (
          <TrafficStatusRow
            isDark={isDark}
            loading={props.trafficLoading}
            hasIncidents={props.hasIncidents}
            count={props.trafficData?.features.length ?? 0}
            lastUpdated={props.lastUpdated}
            fmt={props.fmt}
          />
        )}
      </div>
    </div>
  );
}

/* ── Traffic tile button ────────────────────────────────────────────────── */

function TrafficTileButton({
  isDark,
  available,
  enabled,
  hasIncidents,
  loading,
  onClick,
}: {
  isDark: boolean;
  available: boolean;
  enabled: boolean;
  hasIncidents: boolean;
  loading: boolean;
  onClick: () => void;
}) {
  const { language } = useLanguage();
  const disabled = !available;
  const style = layerControlStyle(
    isDark,
    disabled ? "disabled" : enabled ? "active" : "idle",
  );
  const dotColor = isDark ? "#a1a1aa" : "#71717a";

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={disabled ? undefined : onClick}
      aria-disabled={disabled}
      className="relative h-[72px] w-full min-w-0 rounded-2xl flex flex-col items-center justify-center gap-1.5 px-1 py-2.5 text-[11px] font-semibold hover:opacity-80 disabled:hover:opacity-100 transition-all"
      style={style}
      title={
        disabled
          ? language === "en"
            ? "TomTom traffic key is not configured"
            : "Ключ TomTom для трафіку не налаштовано"
          : enabled
            ? language === "en"
              ? "Hide traffic"
              : "Вимкнути трафік"
            : language === "en"
              ? "Show traffic"
              : "Показати трафік"
      }
    >
      {/* status dot top-right */}
      {!disabled && enabled && (
        <span
          className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full"
          style={{
            background: dotColor,
            opacity: loading ? 0.45 : hasIncidents ? 1 : 0.65,
          }}
          aria-hidden
        />
      )}

      <IconTrafficCone size={20} />
      <span className="w-full text-center truncate leading-tight">
        {language === "en" ? "Traffic" : "Трафік"}
      </span>
    </button>
  );
}

/* ── Traffic status bar ─────────────────────────────────────────────────── */

function TrafficStatusRow({
  isDark,
  loading,
  hasIncidents,
  count,
  lastUpdated,
  fmt,
}: {
  isDark: boolean;
  loading: boolean;
  hasIncidents: boolean;
  count: number;
  lastUpdated: Date | null;
  fmt: (d: Date) => string;
}) {
  const { language } = useLanguage();
  const muted = isDark ? "#a1a1aa" : "#71717a";
  const ink = isDark ? "#e4e4e7" : "#3f3f46";

  return (
    <div
      className="mt-2 flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-[11px] select-none"
      style={{
        background: isDark ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.03)",
        border: `1px solid ${isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.07)"}`,
        color: loading ? muted : ink,
      }}
    >
      {loading ? (
        <>
          <span className="w-2.5 h-2.5 rounded-full border-[1.5px] border-current border-t-transparent animate-spin shrink-0" />
          <span>{language === "en" ? "Updating..." : "Оновлення…"}</span>
        </>
      ) : (
        <>
          <span
            className="h-1.5 w-1.5 shrink-0 rounded-full"
            style={{ background: muted }}
            aria-hidden
          />
          <span className="truncate font-medium">
            {hasIncidents
              ? language === "en"
                ? `${count} incident${count === 1 ? "" : "s"}`
                : `${count} інцидент${count === 1 ? "" : "ів"}`
              : language === "en"
                ? "No incidents"
                : "Інцидентів немає"}
          </span>
          {lastUpdated && (
            <span className="opacity-55 ml-auto shrink-0 tabular-nums">
              {fmt(lastUpdated)}
            </span>
          )}
        </>
      )}
    </div>
  );
}
