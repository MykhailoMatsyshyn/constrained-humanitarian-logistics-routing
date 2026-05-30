"use client";

import type { VrpFleetVehicle } from "../vrpFleet";

const MARKER_SIZE = 28;
const MARKER_SIZE_SELECTED = 32;

export function VrpFleetMarker({
  vehicle,
  index,
  selected,
  solving = false,
}: {
  vehicle: VrpFleetVehicle;
  index: number;
  selected: boolean;
  solving?: boolean;
}) {
  const size = selected ? MARKER_SIZE_SELECTED : MARKER_SIZE;

  return (
    <div
      className={solving ? "vrp-fleet-marker-solving" : undefined}
      style={{
        position: "relative",
        cursor: "pointer",
        userSelect: "none",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 2,
        transform: selected ? "scale(1.06)" : undefined,
        transition: "transform 0.15s ease",
      }}
      title={vehicle.name}
    >
      <div
        style={{
          position: "relative",
          width: size,
          height: size,
        }}
      >
        {solving && (
          <div
            aria-hidden
            className="vrp-fleet-marker-ring"
            style={{
              width: size + 14,
              height: size + 14,
              borderColor: vehicle.color,
            }}
          />
        )}
        <div
          className="vrp-fleet-marker-body"
          style={{
            width: size,
            height: size,
            borderRadius: 10,
            background: `linear-gradient(145deg, ${vehicle.color} 0%, ${vehicle.color}cc 100%)`,
            border: selected
              ? "2.5px solid #fff"
              : "2px solid rgba(255,255,255,0.92)",
            boxShadow: selected
              ? `0 0 0 2px ${vehicle.color}, 0 4px 14px rgba(0,0,0,0.35)`
              : "0 2px 10px rgba(0,0,0,0.28)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#fff",
          }}
        >
          <svg
            width={size * 0.55}
            height={size * 0.55}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
          >
            <rect x="1" y="3" width="15" height="11" rx="1.5" />
            <path d="M16 8h3l2 4v2h-5V8z" />
            <circle cx="6" cy="17" r="2" />
            <circle cx="18" cy="17" r="2" />
          </svg>
        </div>
      </div>
      <span
        style={{
          fontSize: 10,
          fontWeight: 700,
          color: "#fff",
          textShadow: "0 1px 3px rgba(0,0,0,0.65)",
          lineHeight: 1,
        }}
      >
        {index + 1}
      </span>
    </div>
  );
}
