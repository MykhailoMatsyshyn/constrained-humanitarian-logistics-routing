"use client";

import { useLanguage } from "@/components/LanguageProvider";
import { FIT_COLOR, FIT_LABEL, restrictionFits } from "../helpers";
import type { FitStatus, RestrictionPoint, VehicleParams } from "../types";
import { HeightLimitSign } from "./HeightLimitSign";

function IconHeight({ color }: { color: string }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
      <path
        d="M7 1v12"
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M4 3.5L7 1l3 2.5"
        fill={color}
        stroke={color}
        strokeWidth="0.5"
        strokeLinejoin="round"
      />
      <path
        d="M4 10.5L7 13l3-2.5"
        fill={color}
        stroke={color}
        strokeWidth="0.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconWeight({ color }: { color: string }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
      <circle cx="7" cy="3.5" r="2" stroke={color} strokeWidth="1.5" />
      <path
        d="M2 12h10L10 6H4L2 12z"
        stroke={color}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconWidth({ color }: { color: string }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
      <path
        d="M1 7h12"
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M3.5 4L1 7l2.5 3"
        fill={color}
        stroke={color}
        strokeWidth="0.5"
        strokeLinejoin="round"
      />
      <path
        d="M10.5 4L13 7l-2.5 3"
        fill={color}
        stroke={color}
        strokeWidth="0.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconTunnel({ color }: { color: string }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
      <path
        d="M2 12 L2 6 Q2 1 7 1 Q12 1 12 6 L12 12"
        stroke={color}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <line
        x1="5"
        y1="12"
        x2="5"
        y2="7"
        stroke={color}
        strokeWidth="1"
        strokeLinecap="round"
        strokeDasharray="1.5 1.5"
        opacity="0.7"
      />
      <line
        x1="9"
        y1="12"
        x2="9"
        y2="7"
        stroke={color}
        strokeWidth="1"
        strokeLinecap="round"
        strokeDasharray="1.5 1.5"
        opacity="0.7"
      />
    </svg>
  );
}

function TunnelTypeIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
    >
      <path d="M3 12 Q3 4 12 4 Q21 4 21 12" />
      <line x1="3" y1="12" x2="3" y2="20" />
      <line x1="21" y1="12" x2="21" y2="20" />
      <line x1="3" y1="20" x2="21" y2="20" />
    </svg>
  );
}

function HeightTypeIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
    >
      <rect x="3" y="8" width="18" height="8" rx="2" />
      <line x1="3" y1="12" x2="21" y2="12" />
    </svg>
  );
}

function RestrictionRow({
  label,
  limit,
  value,
  unit,
  subColor,
  dividerColor,
}: {
  label: string;
  limit: number | null;
  value: number;
  unit: string;
  subColor: string;
  dividerColor: string;
}) {
  const { language } = useLanguage();
  if (limit === null) return null;
  const blocked = limit < value;
  const warned = !blocked && limit < value * 1.1;
  const rowColor = blocked ? "#ef4444" : warned ? "#f59e0b" : "#10b981";
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        padding: "5px 0",
        borderBottom: `1px solid ${dividerColor}`,
      }}
    >
      <span style={{ fontSize: 11, color: subColor }}>{label}</span>
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <span
          style={{
            fontSize: 11,
            color: subColor,
            fontFamily: "ui-monospace,monospace",
          }}
        >
          {language === "en" ? "vehicle" : "авто"}: {value}
          {unit}
        </span>
        <span
          style={{
            fontSize: 11,
            fontWeight: 700,
            fontFamily: "ui-monospace,monospace",
            background: rowColor + "22",
            color: rowColor,
            border: `1px solid ${rowColor}44`,
            borderRadius: 6,
            padding: "1px 6px",
          }}
        >
          ≤ {limit}
          {unit}
        </span>
      </div>
    </div>
  );
}

export function RestrictionMarker({
  r,
  fits,
  zoom,
}: {
  r: RestrictionPoint;
  fits: FitStatus;
  zoom: number;
}) {
  const { language } = useLanguage();
  const color = FIT_COLOR[fits];
  const detailed = zoom >= 13.5;

  if (!detailed) {
    return (
      <div
        style={{
          width: 10,
          height: 10,
          borderRadius: "50%",
          cursor: "pointer",
          background: color,
          boxShadow: `0 0 0 2px white, 0 0 0 3px ${color}88`,
          transition: "all 0.2s",
        }}
      />
    );
  }

  const pinW = 38,
    pinH = 48;
  const mainVal = r.maxheight ?? r.maxweight ?? r.maxwidth;
  const mainUnit = r.maxheight != null ? "м" : r.maxweight != null ? "т" : "м";

  const IconComp = r.isTunnel
    ? IconTunnel
    : r.maxheight != null
      ? IconHeight
      : r.maxweight != null
        ? IconWeight
        : IconWidth;

  const gradLight =
    fits === "no" ? "#ff6b6b" : fits === "warn" ? "#ffd93d" : "#6bcb77";
  const gradDark =
    fits === "no" ? "#c0392b" : fits === "warn" ? "#f39c12" : "#27ae60";
  const iconColor = "white";
  const textColor = "white";

  return (
    <div
      style={{
        cursor: "pointer",
        userSelect: "none",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        transition: "transform 0.15s",
        filter: "drop-shadow(0 3px 6px rgba(0,0,0,0.35))",
      }}
    >
      <svg
        width={pinW}
        height={pinH}
        viewBox={`0 0 ${pinW} ${pinH}`}
        fill="none"
        style={{ overflow: "visible" }}
      >
        <defs>
          <radialGradient id={`pg-${r.id}`} cx="40%" cy="30%" r="65%">
            <stop offset="0%" stopColor={gradLight} />
            <stop offset="100%" stopColor={gradDark} />
          </radialGradient>
          <radialGradient id={`shine-${r.id}`} cx="35%" cy="25%" r="50%">
            <stop offset="0%" stopColor="rgba(255,255,255,0.45)" />
            <stop offset="100%" stopColor="rgba(255,255,255,0)" />
          </radialGradient>
        </defs>
        <path
          d={`M${pinW / 2} ${pinH - 2} C${pinW / 2} ${pinH - 2} 2 ${pinW * 0.7} 2 ${pinW / 2 - 1} A${pinW / 2 - 2} ${pinW / 2 - 2} 0 1 1 ${pinW - 2} ${pinW / 2 - 1} C${pinW - 2} ${pinW * 0.7} ${pinW / 2} ${pinH - 2} ${pinW / 2} ${pinH - 2}Z`}
          fill={`url(#pg-${r.id})`}
        />
        <path
          d={`M${pinW / 2} ${pinH - 2} C${pinW / 2} ${pinH - 2} 2 ${pinW * 0.7} 2 ${pinW / 2 - 1} A${pinW / 2 - 2} ${pinW / 2 - 2} 0 1 1 ${pinW - 2} ${pinW / 2 - 1} C${pinW - 2} ${pinW * 0.7} ${pinW / 2} ${pinH - 2} ${pinW / 2} ${pinH - 2}Z`}
          fill={`url(#shine-${r.id})`}
        />
        <circle
          cx={pinW / 2}
          cy={pinW / 2 - 1}
          r={pinW / 2 - 8}
          fill="rgba(0,0,0,0.18)"
        />
        <foreignObject
          x={r.maxheight != null && !r.isTunnel ? pinW / 2 - 11 : pinW / 2 - 7}
          y={r.maxheight != null && !r.isTunnel ? pinW / 2 - 12 : pinW / 2 - 8}
          width={r.maxheight != null && !r.isTunnel ? 22 : 14}
          height={r.maxheight != null && !r.isTunnel ? 22 : 14}
        >
          {r.maxheight != null && !r.isTunnel ? (
            <div
              style={{
                width: 22,
                height: 22,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <HeightLimitSign
                meters={r.maxheight}
                size={22}
                decimal={language === "en" ? "." : ","}
                unitChar={language === "en" ? "m" : "м"}
              />
            </div>
          ) : (
            <IconComp color={iconColor} />
          )}
        </foreignObject>
      </svg>
      <div
        style={{
          marginTop: -4,
          background: `linear-gradient(135deg, ${gradLight}, ${gradDark})`,
          color: textColor,
          fontSize: 10,
          fontWeight: 800,
          fontFamily: "ui-monospace,monospace",
          padding: "1px 6px",
          borderRadius: 6,
          boxShadow:
            "0 1px 4px rgba(0,0,0,0.25), inset 0 1px 0 rgba(255,255,255,0.3)",
          letterSpacing: "0.02em",
          border: "1px solid rgba(255,255,255,0.25)",
        }}
      >
        {mainVal}
        {mainUnit}
      </div>
    </div>
  );
}

export function RestrictionPopupContent({
  r,
  vehicle,
  isDark,
  onClose,
}: {
  r: RestrictionPoint;
  vehicle: VehicleParams;
  isDark: boolean;
  onClose: () => void;
}) {
  const { language } = useLanguage();
  const fits = restrictionFits(r, vehicle);

  const glassStyle: React.CSSProperties = isDark
    ? {
        background: "rgba(24,24,27,0.82)",
        border: "1px solid rgba(255,255,255,0.1)",
        backdropFilter: "blur(24px)",
        WebkitBackdropFilter: "blur(24px)",
        color: "#e4e4e7",
      }
    : {
        background:
          "linear-gradient(160deg, rgba(255,255,255,0.82) 0%, rgba(255,255,255,0.65) 100%)",
        border: "1px solid rgba(255,255,255,0.9)",
        backdropFilter: "blur(24px) saturate(1.8)",
        WebkitBackdropFilter: "blur(24px) saturate(1.8)",
        boxShadow:
          "0 8px 32px rgba(0,0,0,0.12), inset 0 1px 0 rgba(255,255,255,1)",
        color: "#3f3f46",
      };

  const subColor = isDark ? "#71717a" : "#a1a1aa";
  const dividerColor = isDark ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.06)";

  const fitLabel =
    language === "en"
      ? fits === "ok"
        ? "Passable"
        : fits === "warn"
          ? "Limited clearance"
          : "Blocked"
      : FIT_LABEL[fits];
  const typeLabel = r.isTunnel
    ? language === "en"
      ? "Tunnel"
      : "Тунель"
    : language === "en"
      ? "Height restriction"
      : "Обмеження висоти";

  const arrowBorder = isDark
    ? "rgba(255,255,255,0.1)"
    : "rgba(255,255,255,0.9)";
  const arrowBg = isDark ? "rgba(24,24,27,0.82)" : "rgba(255,255,255,0.82)";

  return (
    <div
      style={{ display: "flex", flexDirection: "column", alignItems: "center" }}
    >
      <div
        style={{
          ...glassStyle,
          borderRadius: 14,
          padding: "12px 14px",
          minWidth: 240,
          maxWidth: 290,
          fontSize: 12,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            marginBottom: 10,
          }}
        >
          <div style={{ color: FIT_COLOR[fits], opacity: 0.85, lineHeight: 0 }}>
            {r.isTunnel ? (
              <TunnelTypeIcon />
            ) : r.maxheight != null ? (
              <HeightLimitSign
                meters={r.maxheight}
                size={50}
                decimal={language === "en" ? "." : ","}
                unitChar={language === "en" ? "m" : "м"}
              />
            ) : (
              <HeightTypeIcon />
            )}
          </div>
          <div style={{ flex: 1 }}>
            <div
              style={{ fontWeight: 700, fontSize: 13, color: FIT_COLOR[fits] }}
            >
              {fitLabel}
            </div>
            <div style={{ fontSize: 11, color: subColor, marginTop: 1 }}>
              {typeLabel}
              {r.name ? ` · ${r.name}` : ""}
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              width: 22,
              height: 22,
              borderRadius: 6,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: subColor,
              fontSize: 13,
              background: isDark
                ? "rgba(255,255,255,0.06)"
                : "rgba(0,0,0,0.05)",
              border: "none",
              cursor: "pointer",
              flexShrink: 0,
            }}
          >
            ✕
          </button>
        </div>

        <div style={{ borderTop: `1px solid ${dividerColor}` }}>
          <RestrictionRow
            label={language === "en" ? "Height" : "Висота"}
            limit={r.maxheight}
            value={vehicle.height}
            unit={language === "en" ? "m" : "м"}
            subColor={subColor}
            dividerColor={dividerColor}
          />
          <RestrictionRow
            label={language === "en" ? "Width" : "Ширина"}
            limit={r.maxwidth}
            value={vehicle.width}
            unit={language === "en" ? "m" : "м"}
            subColor={subColor}
            dividerColor={dividerColor}
          />
          <RestrictionRow
            label={language === "en" ? "Weight" : "Маса"}
            limit={r.maxweight}
            value={vehicle.mass}
            unit={language === "en" ? "t" : "т"}
            subColor={subColor}
            dividerColor={dividerColor}
          />
        </div>
      </div>
      <svg
        width="20"
        height="10"
        viewBox="0 0 20 10"
        style={{ display: "block", marginTop: -1 }}
      >
        <path
          d="M0 0 L10 10 L20 0"
          fill={arrowBg}
          stroke={arrowBorder}
          strokeWidth="1"
          strokeLinejoin="round"
        />
        <path d="M0 0 L10 10 L20 0" fill={arrowBg} />
      </svg>
    </div>
  );
}
