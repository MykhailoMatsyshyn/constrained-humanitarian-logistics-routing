"use client";

import { useLanguage } from "@/components/LanguageProvider";
import { infraTypeLabel } from "../constants";
import type { InfraPoint } from "../types";
import { InfraSidebarIcon } from "./InfraIcons";
import { HubFleetMapStack } from "./HubFleetMapStack";
import type { VrpFleetVehicle } from "../vrpFleet";
import {
  hospitalDotPx,
  hospitalFullPx,
  hospitalMarkerSize,
  hospitalVisitDotPx,
  hospitalVisitFullPx,
  hubMarkerSize,
  infraMarkerTheme,
} from "./infraMarkerTheme";

function HospitalMapMarker({
  zoom,
  visitStop,
}: {
  zoom: number;
  visitStop?: { stop: number; color: string };
}) {
  const t = infraMarkerTheme("hospital", false);
  const mode = hospitalMarkerSize(zoom);

  if (mode === "dot") {
    const d = visitStop ? hospitalVisitDotPx(zoom) : hospitalDotPx(zoom);

    if (visitStop) {
      return (
        <div
          style={{
            width: d + 4,
            height: d + 4,
            borderRadius: "50%",
            background: visitStop.color,
            border: "2.5px solid #ffffff",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: `0 2px 8px rgba(0,0,0,0.28), 0 0 0 1px ${visitStop.color}55`,
          }}
          aria-hidden
        >
          <span
            style={{
              fontSize: Math.max(11, Math.round(d * 0.58)),
              fontWeight: 800,
              lineHeight: 1,
              color: "#ffffff",
            }}
          >
            {visitStop.stop}
          </span>
        </div>
      );
    }

    return (
      <div
        style={{
          width: d + 6,
          height: d + 6,
          borderRadius: "50%",
          background: t.ring,
          border: `2px solid ${t.cross}`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          boxShadow: "0 1px 4px rgba(0,0,0,0.18)",
        }}
        aria-hidden
      >
        <div
          style={{
            width: d - 2,
            height: d - 2,
            borderRadius: "50%",
            background: t.dot,
          }}
        />
      </div>
    );
  }

  const size = visitStop ? hospitalVisitFullPx(zoom) : hospitalFullPx(zoom);
  const crossSize = size * 0.62;

  if (visitStop) {
    return (
      <div
        style={{
          width: size,
          height: size,
          borderRadius: "50%",
          background: visitStop.color,
          border: "2.5px solid #ffffff",
          boxShadow: `0 2px 10px rgba(0,0,0,0.25), 0 0 0 1px ${visitStop.color}66`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
        aria-hidden
      >
        <span
          style={{
            fontSize: visitStop.stop >= 10 ? size * 0.38 : size * 0.48,
            fontWeight: 800,
            lineHeight: 1,
            color: "#ffffff",
            letterSpacing: "-0.02em",
          }}
        >
          {visitStop.stop}
        </span>
      </div>
    );
  }

  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        background: t.pinFill,
        border: `2px solid ${t.cross}`,
        boxShadow: "0 0 0 1px rgba(0,0,0,0.06), 0 2px 10px rgba(225,29,72,0.2)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
      aria-hidden
    >
      <svg width={crossSize} height={crossSize} viewBox="0 0 24 24">
        <path
          d="M12 5v14M5 12h14"
          stroke={t.cross}
          strokeWidth="3.6"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

export function InfraMarker({
  point,
  zoom,
  isDark,
  hubHighlighted,
  visitStop,
  fleetAtHub = [],
  selectedFleetId = null,
  fleetSolving = false,
  fleetIndexById,
  onFleetVehicleClick,
}: {
  point: InfraPoint;
  zoom: number;
  isDark: boolean;
  hubHighlighted?: boolean;
  visitStop?: { stop: number; color: string };
  fleetAtHub?: VrpFleetVehicle[];
  selectedFleetId?: string | null;
  fleetSolving?: boolean;
  fleetIndexById?: Record<string, number>;
  onFleetVehicleClick?: (vehicleId: string) => void;
}) {
  const hub = point.type === "hub";
  const hubFull = hub && hubMarkerSize(zoom) === "full";

  return (
    <div
      style={{
        cursor: "pointer",
        userSelect: "none",
        display: "flex",
        alignItems: hubFull ? "flex-end" : "center",
        justifyContent: "center",
        transition: "transform 0.18s ease",
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.transform = "scale(1.06)";
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.transform = "scale(1)";
      }}
    >
      {hub ? (
        <HubFleetMapStack
          zoom={zoom}
          isDark={isDark}
          highlighted={hubHighlighted}
          fleet={fleetAtHub}
          selectedFleetId={selectedFleetId}
          fleetSolving={fleetSolving}
          fleetIndexById={fleetIndexById ?? {}}
          onFleetClick={(id) => onFleetVehicleClick?.(id)}
        />
      ) : (
        <HospitalMapMarker zoom={zoom} visitStop={visitStop} />
      )}
    </div>
  );
}

export function InfraPopupContent({
  p,
  isDark,
  onClose,
}: {
  p: InfraPoint;
  isDark: boolean;
  onClose: () => void;
}) {
  const { language } = useLanguage();
  const theme = infraMarkerTheme(p.type, isDark);
  const hub = p.type === "hub";

  const glassStyle: React.CSSProperties = isDark
    ? {
        background:
          "linear-gradient(165deg, rgba(39,39,42,0.94) 0%, rgba(24,24,27,0.88) 100%)",
        border: "1px solid rgba(255,255,255,0.12)",
        backdropFilter: "blur(20px)",
        color: "#e4e4e7",
        boxShadow: "0 12px 40px rgba(0,0,0,0.45)",
      }
    : {
        background:
          "linear-gradient(165deg, rgba(255,255,255,0.96) 0%, rgba(248,250,252,0.9) 100%)",
        border: "1px solid rgba(0,0,0,0.08)",
        backdropFilter: "blur(16px)",
        boxShadow: "0 10px 32px rgba(15,23,42,0.12)",
        color: "#27272a",
      };

  const sub = isDark ? "#a1a1aa" : "#71717a";
  const accent = hub
    ? isDark
      ? "#7dd3fc"
      : "#2563eb"
    : isDark
      ? "#fda4af"
      : "#dc2626";

  return (
    <div
      style={{ display: "flex", flexDirection: "column", alignItems: "center" }}
    >
      <div
        style={{
          ...glassStyle,
          borderRadius: 16,
          padding: "14px 16px",
          minWidth: 220,
          maxWidth: 300,
          fontSize: 12,
        }}
      >
        <div className="flex items-start gap-3">
          <span
            className="flex shrink-0 items-center justify-center rounded-xl"
            style={{
              width: 40,
              height: 40,
              background: theme.pinFill,
              border: `2px solid ${hub ? "rgba(255,255,255,0.55)" : theme.pinStroke}`,
              color: hub ? "#fff" : theme.cross,
              boxShadow: `0 0 0 3px ${theme.halo}`,
            }}
            aria-hidden
          >
            <InfraSidebarIcon type={p.type} size={hub ? 20 : 18} />
          </span>
          <div className="min-w-0 flex-1">
            <div
              className="text-[10px] font-bold uppercase tracking-[0.14em]"
              style={{ color: accent }}
            >
              {infraTypeLabel(p.type, language)}
            </div>
            <div className="font-semibold text-[14px] leading-snug mt-1">
              {p.name}
            </div>
            {p.address && (
              <div
                className="text-[11px] mt-2 leading-relaxed"
                style={{ color: sub }}
              >
                {p.address}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-lg px-2 py-1 text-[13px] hover:opacity-80"
            style={{ color: sub }}
            aria-label={language === "en" ? "Close" : "Закрити"}
          >
            ✕
          </button>
        </div>
      </div>
    </div>
  );
}
