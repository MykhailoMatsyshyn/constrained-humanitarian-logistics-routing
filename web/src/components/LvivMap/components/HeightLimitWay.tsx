"use client";

import type { CSSProperties } from "react";
import Image from "next/image";
import { useLanguage } from "@/components/LanguageProvider";
import { formatDistanceMeters, pickLocalizedName } from "@/components/i18n";
import type { HeightLimitWay } from "../types";
import { formatWidthSignValue } from "./metersFormat";

/**
 * Teal badge color — distinct from weight-layer orange (3–7 t) and width-layer purple.
 */
const H_BG_DARK = "#0f7669";
const H_BG_LIGHT = "#0d9488";
const H_ACCENT_DARK = "#2dd4bf";
const H_ACCENT_LIGHT = "#0f7669";
const H_MUTED_DARK = "#99f6e4";
const H_MUTED_LIGHT = "#115e59";

const TUNNEL_SVG = "/icons/infra/tunnel.svg";

/**
 * Tunnel pictogram — only for `tunnel=yes` / `tunnel=building_passage` (see `w.isTunnel`).
 * `inverted` — light silhouette on the teal badge.
 */
export function HeightTunnelIcon({
  size = 12,
  inverted = false,
  className = "",
}: {
  size?: number;
  inverted?: boolean;
  className?: string;
}) {
  return (
    <Image
      src={TUNNEL_SVG}
      width={size}
      height={size}
      alt=""
      unoptimized
      className={`h-auto max-w-none shrink-0 object-contain ${
        inverted ? "brightness-0 invert opacity-95" : "opacity-90"
      } ${className}`.trim()}
    />
  );
}

export function HeightLimitCenterMarker({
  w,
  isDark,
}: {
  w: HeightLimitWay;
  isDark: boolean;
}) {
  const { language } = useLanguage();
  const ring = isDark
    ? "rgba(45, 212, 191, 0.5)"
    : "rgba(20, 184, 166, 0.4)";
  const valueText =
    w.maxheight !== null
      ? `${formatWidthSignValue(w.maxheight, language === "en" ? "." : ",")}${language === "en" ? "m" : "м"}`
      : "?";
  return (
    <div
      style={{
        cursor: "pointer",
        lineHeight: 1.1,
        display: "inline-flex",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: w.isTunnel ? 3 : 0,
        minWidth: w.isTunnel ? 48 : 36,
        minHeight: 26,
        padding: w.isTunnel ? "2px 7px 2px 4px" : "2px 7px",
        borderRadius: 12,
        background: isDark ? H_BG_DARK : H_BG_LIGHT,
        boxShadow: `0 0 0 3px ${ring}, 0 0 0 5px rgba(255,255,255,0.9), 0 2px 8px rgba(0,0,0,0.25)`,
        color: "white",
        fontSize: 10,
        fontWeight: 700,
        fontFamily: "ui-monospace,monospace",
        letterSpacing: "0.02em",
      }}
    >
      {w.isTunnel && (
        <span style={{ lineHeight: 0, display: "flex", alignItems: "center" }}>
          <HeightTunnelIcon size={15} inverted />
        </span>
      )}
      <span style={{ color: "rgba(255,255,255,0.95)" }}>{valueText}</span>
    </div>
  );
}

export function HeightLimitPopupContent({
  w,
  isDark,
  onClose,
}: {
  w: HeightLimitWay;
  isDark: boolean;
  onClose: () => void;
}) {
  const { language } = useLanguage();
  const t = w.tags;
  const name = pickLocalizedName(
    t,
    language,
    language === "en" ? "Unnamed road" : "Дорога (без назви)",
  );
  const dividerColor = isDark ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.06)";
  const subColor = isDark ? "#a1a1aa" : "#71717a";
  const strongColor = isDark ? "#fafafa" : "#18181b";
  const accent = isDark ? H_ACCENT_DARK : H_ACCENT_LIGHT;
  const accentMuted = isDark ? H_MUTED_DARK : H_MUTED_LIGHT;

  const glassStyle: CSSProperties = isDark
    ? {
        background: "rgba(24,24,27,0.88)",
        border: "1px solid rgba(255,255,255,0.1)",
        backdropFilter: "blur(24px)",
        WebkitBackdropFilter: "blur(24px)",
        color: "#e4e4e7",
      }
    : {
        background:
          "linear-gradient(160deg, rgba(255,255,255,0.88) 0%, rgba(255,255,255,0.72) 100%)",
        border: "1px solid rgba(255,255,255,0.95)",
        backdropFilter: "blur(24px) saturate(1.8)",
        WebkitBackdropFilter: "blur(24px) saturate(1.8)",
        boxShadow: "0 8px 32px rgba(0,0,0,0.12)",
        color: "#3f3f46",
      };

  const lenStr = formatDistanceMeters(w.length_m, language);
  const kv: { label: string; value: string; highlight?: boolean }[] = [];
  if (w.maxheight !== null) {
    const dec = language === "en" ? "." : ",";
    const num = formatWidthSignValue(w.maxheight, dec);
    kv.push({
      label: language === "en" ? "Max height" : "Макс. висота",
      value: language === "en" ? `${num} m` : `${num} м`,
      highlight: true,
    });
  } else if (t.maxheight) {
    kv.push({
      label: language === "en" ? "maxheight (raw)" : "maxheight (OSM)",
      value: t.maxheight,
    });
  }
  if (w.isTunnel)
    kv.push({
      label: language === "en" ? "Tunnel" : "Тунель",
      value: t.tunnel ?? (language === "en" ? "yes" : "так"),
    });
  if (t.highway)
    kv.push({
      label: language === "en" ? "Road type" : "Тип дороги",
      value: t.highway,
    });
  if (t.ref) kv.push({ label: language === "en" ? "Ref" : "Номер", value: t.ref });
  if (t.lanes) kv.push({ label: language === "en" ? "Lanes" : "Смуг", value: t.lanes });
  if (t.surface) kv.push({ label: language === "en" ? "Surface" : "Покриття", value: t.surface });
  if (t.maxspeed)
    kv.push({
      label: language === "en" ? "Max speed" : "Макс. швидкість",
      value: language === "en" ? `${t.maxspeed} km/h` : `${t.maxspeed} км/год`,
    });
  if (t.layer)
    kv.push({
      label: language === "en" ? "Layer" : "Рівень (layer)",
      value: t.layer,
    });

  return (
    <div
      style={{
        position: "relative",
        minWidth: 280,
        maxWidth: 340,
        padding: 14,
        borderRadius: 16,
        fontSize: 12,
        ...glassStyle,
      }}
    >
      <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
        <div
          style={{
            flexShrink: 0,
            width: 64,
            minHeight: 44,
            borderRadius: 10,
            display: "flex",
            flexDirection: "column",
            alignItems: "stretch",
            justifyContent: "center",
            gap: 4,
            padding: "6px 5px 6px",
            background: accent + "22",
            border: `1px solid ${accent}55`,
            color: accentMuted,
            fontFamily: "ui-monospace,monospace",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: w.isTunnel ? 4 : 0,
              minHeight: 22,
            }}
          >
            {w.isTunnel && (
              <span style={{ lineHeight: 0, display: "flex", flexShrink: 0 }}>
                <HeightTunnelIcon size={18} />
              </span>
            )}
            <span
              style={{
                fontSize: 12,
                fontWeight: 800,
                lineHeight: 1.1,
                textAlign: w.isTunnel ? "left" : "center",
                flex: w.isTunnel ? "1 1 auto" : "none",
                minWidth: 0,
                width: w.isTunnel ? undefined : "100%",
              }}
            >
              {w.maxheight !== null
                ? `${formatWidthSignValue(w.maxheight, language === "en" ? "." : ",")}${language === "en" ? "m" : "м"}`
                : "?"}
            </span>
          </div>
          <span
            style={{
              fontSize: 9,
              fontWeight: 700,
              lineHeight: 1.1,
              textAlign: "center",
              letterSpacing: "0.02em",
            }}
          >
            {w.isTunnel
              ? language === "en"
                ? "tunnel"
                : "тунель"
              : language === "en"
                ? "height"
                : "висота"}
          </span>
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{ fontSize: 13, fontWeight: 700, color: strongColor, lineHeight: 1.25 }}
          >
            {name}
          </div>
          <div
            style={{
              fontSize: 10,
              fontWeight: 600,
              textTransform: "uppercase",
              letterSpacing: "0.08em",
              color: subColor,
              marginTop: 2,
            }}
          >
            {w.isTunnel
              ? language === "en"
                ? "Tunnel height limit"
                : "Тунель · обмеження висоти"
              : language === "en"
                ? "Height limit"
                : "Обмеження висоти"}{" "}
            · {lenStr} · OSM #{w.id}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={language === "en" ? "Close" : "Закрити"}
          style={{
            background: isDark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.05)",
            border: "none",
            width: 22,
            height: 22,
            borderRadius: 6,
            cursor: "pointer",
            color: subColor,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <svg
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
          >
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>
      {kv.length > 0 && (
        <div style={{ marginTop: 10, borderTop: `1px solid ${dividerColor}` }}>
          {kv.map((row, i) => (
            <div
              key={`${row.label}-${i}`}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "5px 0",
                borderBottom: `1px solid ${dividerColor}`,
                gap: 10,
              }}
            >
              <span style={{ color: subColor, fontSize: 11 }}>{row.label}</span>
              <span
                style={{
                  color: row.highlight
                    ? accent
                    : strongColor,
                  fontSize: 11,
                  fontWeight: row.highlight ? 700 : 600,
                  fontFamily: "ui-monospace,monospace",
                  textAlign: "right",
                }}
              >
                {row.value}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

