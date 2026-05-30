"use client";

import type { CSSProperties } from "react";
import Image from "next/image";
import { useLanguage } from "@/components/LanguageProvider";
import { formatDistanceMeters, pickLocalizedName } from "@/components/i18n";
import type { WidthLimitWay } from "../types";
import { formatWidthSignValue } from "./metersFormat";

const WIDTH_ASPECT = 122.88 / 41.04;

/**
 * Static asset at `public/icons/restrictions/width.svg` for `next/image`.
 * `inverted` — `brightness-0 invert` for a light glyph on dark or colored badges.
 */
export function WidthIcon({
  height = 12,
  inverted = false,
  className = "",
}: {
  height?: number;
  /** Light icon glyph on purple badges. */
  inverted?: boolean;
  className?: string;
}) {
  const w = Math.round(height * WIDTH_ASPECT * 100) / 100;
  return (
    <Image
      src="/icons/restrictions/width.svg"
      width={w}
      height={height}
      alt=""
      unoptimized
      className={`h-auto max-w-none shrink-0 object-contain ${inverted ? "brightness-0 invert opacity-95" : "opacity-90"} ${className}`.trim()}
    />
  );
}

export function WidthLimitCenterMarker({
  w,
  isDark,
}: {
  w: WidthLimitWay;
  isDark: boolean;
}) {
  const { language } = useLanguage();
  const ring = isDark ? "rgba(196,181,253,0.45)" : "rgba(124,58,237,0.32)";
  return (
    <div
      style={{
        cursor: "pointer",
        lineHeight: 1.1,
        display: "inline-flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 2,
        minWidth: 40,
        minHeight: 28,
        padding: "3px 6px 4px",
        borderRadius: 12,
        background: isDark ? "#6d28d9" : "#7c3aed",
        boxShadow: `0 0 0 3px ${ring}, 0 0 0 5px rgba(255,255,255,0.9), 0 2px 8px rgba(0,0,0,0.25)`,
        color: "white",
        fontSize: 10,
        fontWeight: 700,
        fontFamily: "ui-monospace,monospace",
        letterSpacing: "0.02em",
      }}
    >
      <span style={{ color: "rgba(255,255,255,0.95)" }}>
        {w.maxwidth !== null
          ? `${formatWidthSignValue(w.maxwidth, language === "en" ? "." : ",")}${language === "en" ? "m" : "м"}`
          : "?"}
      </span>
      <span style={{ lineHeight: 0, display: "block" }}>
        <WidthIcon height={6} inverted />
      </span>
    </div>
  );
}

export function WidthLimitPopupContent({
  w,
  isDark,
  onClose,
}: {
  w: WidthLimitWay;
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
  const accent = isDark ? "#a78bfa" : "#6d28d9";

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
  const widthLabel =
    w.widthMetersFrom === "maxwidth"
      ? language === "en"
        ? "Max width (vehicles)"
        : "Макс. ширина (транспорт), maxwidth"
      : w.widthMetersFrom === "width"
        ? language === "en"
          ? "Carriageway width, width"
          : "Ширина полотна, width"
        : language === "en"
          ? "Width"
          : "Ширина";

  const kv: { label: string; value: string; highlight?: boolean }[] = [];
  if (w.maxwidth !== null) {
    const dec = language === "en" ? "." : ",";
    const num = formatWidthSignValue(w.maxwidth, dec);
    kv.push({
      label: widthLabel,
      value: language === "en" ? `${num} m` : `${num} м`,
      highlight: true,
    });
  } else if (t.maxwidth) {
    kv.push({
      label: language === "en" ? "maxwidth (raw)" : "maxwidth (OSM)",
      value: t.maxwidth,
    });
  } else if (t.width) {
    kv.push({
      label: language === "en" ? "width (raw)" : "width (OSM)",
      value: t.width,
    });
  }
  if (t.highway)
    kv.push({
      label: language === "en" ? "Road type" : "Тип дороги",
      value: t.highway,
    });
  if (t.ref)
    kv.push({ label: language === "en" ? "Ref" : "Номер", value: t.ref });
  if (t.lanes)
    kv.push({ label: language === "en" ? "Lanes" : "Смуг", value: t.lanes });
  if (t.surface)
    kv.push({
      label: language === "en" ? "Surface" : "Покриття",
      value: t.surface,
    });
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
            width: 54,
            minHeight: 40,
            borderRadius: 10,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 3,
            padding: "5px 4px 6px",
            background: accent + "22",
            border: `1px solid ${accent}55`,
            color: isDark ? "#c4b5fd" : "#5b21b6",
            fontFamily: "ui-monospace,monospace",
            overflow: "hidden",
          }}
        >
          <span
            style={{
              fontSize: 12,
              fontWeight: 800,
              lineHeight: 1.1,
              textAlign: "center",
            }}
          >
            {w.maxwidth !== null
              ? `${formatWidthSignValue(w.maxwidth, language === "en" ? "." : ",")}${language === "en" ? "m" : "м"}`
              : "?"}
          </span>
          <span style={{ lineHeight: 0, display: "block" }}>
            <WidthIcon height={8} />
          </span>
          <span
            style={{
              fontSize: 9,
              fontWeight: 700,
              lineHeight: 1.1,
              textAlign: "center",
              letterSpacing: "0.02em",
            }}
          >
            {language === "en" ? "width" : "ширина"}
          </span>
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              fontSize: 13,
              fontWeight: 700,
              color: strongColor,
              lineHeight: 1.25,
            }}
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
            {w.widthMetersFrom === "width"
              ? language === "en"
                ? "Width (carriageway)"
                : "Ширина (полотно)"
              : language === "en"
                ? "Width limit"
                : "Обмеження ширини"}{" "}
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
                    ? isDark
                      ? "#c4b5fd"
                      : "#5b21b6"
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
