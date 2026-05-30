"use client";

import { useId } from "react";
import type { VrpFleetVehicle } from "../vrpFleet";
import { HUB_PIN_PATH, HubPinHeartGlyph } from "./InfraIcons";
import {
  hospitalDotPx,
  hubMarkerSize,
  hubPinWidth,
  infraMarkerTheme,
} from "./infraMarkerTheme";

function fleetChipPx(count: number): number {
  if (count >= 5) return 22;
  if (count >= 3) return 24;
  return 26;
}

function HubPinMarker({
  zoom,
  isDark,
  highlighted,
  fleetCount,
}: {
  zoom: number;
  isDark: boolean;
  highlighted?: boolean;
  fleetCount: number;
}) {
  const t = infraMarkerTheme("hub", isDark);
  const mode = hubMarkerSize(zoom);

  if (mode === "dot") {
    const d = hospitalDotPx(zoom);
    return (
      <div className="relative flex flex-col items-center" aria-hidden>
        <div
          style={{
            width: d + 6,
            height: d + 6,
            borderRadius: "50%",
            background: t.pinFill,
            border: `2.5px solid ${t.ring}`,
            boxShadow: isDark
              ? "0 2px 6px rgba(0,0,0,0.45)"
              : "0 1px 4px rgba(30,64,175,0.35), 0 0 0 1px rgba(255,255,255,0.85)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <svg width={d * 0.55} height={d * 0.55} viewBox="0 0 24 24" aria-hidden>
            <path
              d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
              fill="#fff"
            />
          </svg>
        </div>
        {fleetCount > 0 ? (
          <span
            className="absolute -top-1 -right-1 min-w-[14px] h-[14px] px-0.5 rounded-full text-[9px] font-bold flex items-center justify-center tabular-nums"
            style={{
              background: "#0f172a",
              color: "#fff",
              border: "1.5px solid #fff",
              boxShadow: "0 1px 4px rgba(0,0,0,0.35)",
            }}
          >
            {fleetCount}
          </span>
        ) : null}
      </div>
    );
  }

  const size = hubPinWidth(zoom);
  const h = Math.round(size * 1.2);
  const shadowId = useId().replace(/:/g, "");

  return (
    <div
      className="relative flex flex-col items-center pointer-events-none"
      style={{
        width: size + 10,
        height: h + 4,
      }}
      aria-hidden
    >
      {highlighted ? (
        <div
          className="infra-hub-pulse-ring absolute rounded-full pointer-events-none"
          style={{
            width: size + 14,
            height: size + 14,
            bottom: 1,
            left: "50%",
            transform: "translateX(-50%)",
            background: t.halo,
          }}
        />
      ) : null}
      <svg
        width={size}
        height={h}
        viewBox="0 0 40 48"
        className="relative z-1"
        style={{ overflow: "visible" }}
      >
        <defs>
          <filter id={shadowId} x="-20%" y="-15%" width="140%" height="140%">
            <feDropShadow
              dx="0"
              dy="2"
              stdDeviation="1.5"
              floodColor="#0f172a"
              floodOpacity={isDark ? 0.4 : 0.22}
            />
          </filter>
        </defs>
        <path
          d={HUB_PIN_PATH}
          fill={t.pinFill}
          stroke={t.ring}
          strokeWidth="2.25"
          strokeLinejoin="round"
          filter={`url(#${shadowId})`}
        />
        <HubPinHeartGlyph fill={t.icon} />
      </svg>
      {fleetCount > 0 ? (
        <span
          className="absolute z-[2] min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold flex items-center justify-center tabular-nums pointer-events-none"
          style={{
            top: 2,
            right: 0,
            background: "linear-gradient(145deg, #0f172a 0%, #334155 100%)",
            color: "#f8fafc",
            border: "2px solid #fff",
            boxShadow: "0 2px 6px rgba(0,0,0,0.35)",
          }}
        >
          {fleetCount}
        </span>
      ) : null}
    </div>
  );
}

function FleetChip({
  vehicle,
  isDark,
  selected,
  solving,
  chipPx,
  stopLabel,
  onClick,
}: {
  vehicle: VrpFleetVehicle;
  isDark: boolean;
  selected: boolean;
  solving: boolean;
  chipPx: number;
  stopLabel: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={vehicle.name}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={`relative shrink-0 flex flex-col items-center gap-0.5 rounded-xl cursor-pointer transition-transform duration-150 hover:scale-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 ${
        solving ? "vrp-fleet-marker-solving" : ""
      }`}
      style={{
        width: chipPx,
        padding: "3px 2px 2px",
        background: isDark
          ? "linear-gradient(180deg, rgba(30,30,36,0.92) 0%, rgba(18,18,24,0.88) 100%)"
          : "linear-gradient(180deg, #ffffff 0%, #f1f5f9 100%)",
        border: selected
          ? `2.5px solid ${vehicle.color}`
          : isDark
            ? "1.5px solid rgba(255,255,255,0.28)"
            : "1.5px solid rgba(15,23,42,0.14)",
        boxShadow: selected
          ? `0 0 0 2px ${vehicle.color}55, 0 4px 12px rgba(0,0,0,0.35)`
          : isDark
            ? "0 2px 8px rgba(0,0,0,0.45)"
            : "0 2px 8px rgba(15,23,42,0.12)",
      }}
    >
      <span
        className="vrp-fleet-marker-body flex items-center justify-center rounded-full overflow-hidden"
        style={{
          width: chipPx - 6,
          height: chipPx - 6,
          background: `linear-gradient(145deg, ${vehicle.color} 0%, ${vehicle.color}cc 100%)`,
          color: "#fff",
          fontSize: 10,
          fontWeight: 800,
          lineHeight: 1,
          textShadow: "0 1px 2px rgba(0,0,0,0.35)",
        }}
      >
        {stopLabel}
      </span>
    </button>
  );
}

export function HubFleetMapStack({
  zoom,
  isDark,
  highlighted,
  fleet,
  selectedFleetId,
  fleetSolving,
  fleetIndexById,
  onFleetClick,
}: {
  zoom: number;
  isDark: boolean;
  highlighted?: boolean;
  fleet: VrpFleetVehicle[];
  selectedFleetId: string | null;
  fleetSolving?: boolean;
  /** Global vehicle index on the VRP route (chip label). */
  fleetIndexById: Record<string, number>;
  onFleetClick: (vehicleId: string) => void;
}) {
  const showFleetRow =
    fleet.length > 0 && hubMarkerSize(zoom) === "full";
  const chipPx = fleetChipPx(fleet.length);

  return (
    <div
      className="flex flex-col items-center"
      style={{ gap: 0 }}
    >
      <HubPinMarker
        zoom={zoom}
        isDark={isDark}
        highlighted={highlighted}
        fleetCount={fleet.length}
      />
      {showFleetRow ? (
        <div
          className="flex flex-wrap items-end justify-center max-w-[min(148px,38vw)]"
          style={{
            marginTop: -2,
            gap: 3,
            padding: "4px 5px",
            borderRadius: 12,
            background: isDark
              ? "rgba(15,23,42,0.55)"
              : "rgba(255,255,255,0.72)",
            border: isDark
              ? "1px solid rgba(255,255,255,0.12)"
              : "1px solid rgba(255,255,255,0.85)",
            boxShadow: isDark
              ? "0 4px 14px rgba(0,0,0,0.4)"
              : "0 4px 12px rgba(15,23,42,0.1)",
            backdropFilter: "blur(8px)",
            WebkitBackdropFilter: "blur(8px)",
          }}
        >
          {fleet.map((v) => (
            <FleetChip
              key={v.id}
              vehicle={v}
              isDark={isDark}
              selected={selectedFleetId === v.id}
              solving={!!fleetSolving}
              chipPx={chipPx}
              stopLabel={(fleetIndexById[v.id] ?? 0) + 1}
              onClick={() => onFleetClick(v.id)}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
