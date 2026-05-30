"use client";

import Image from "next/image";
import { useLanguage } from "@/components/LanguageProvider";
import { formatDistanceMeters, pickLocalizedName } from "@/components/i18n";
import { weightColorByTons, weightWayColor } from "../helpers";
import type { WeightWay } from "../types";
import { BridgeCenterMarker } from "./Bridge";

function AxleIcon({
  color = "currentColor",
  size = 11,
}: {
  color?: string;
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <rect x="1.6" y="5.5" width="3.6" height="13" rx="1.2" fill={color} />
      <rect x="18.8" y="5.5" width="3.6" height="13" rx="1.2" fill={color} />
      <line
        x1="5.2"
        y1="12"
        x2="18.8"
        y2="12"
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="12" cy="12" r="2.2" fill={color} />
    </svg>
  );
}

function DualLimitBadge({
  top,
  bottom,
  base,
  ring,
  isDark,
}: {
  top: string;
  bottom: string;
  base: string;
  ring: string;
  isDark: boolean;
}) {
  return (
    <div
      style={{
        minWidth: 52,
        height: 34,
        padding: "3px 7px",
        borderRadius: 12,
        cursor: "pointer",
        background: base,
        boxShadow: `0 0 0 3px ${ring}, 0 0 0 5px rgba(255,255,255,0.9), 0 2px 8px rgba(0,0,0,0.25)`,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        color: "white",
        fontFamily: "ui-monospace,monospace",
        letterSpacing: "0.02em",
        lineHeight: 1.05,
      }}
    >
      <span style={{ fontSize: 10, fontWeight: 800, textAlign: "center" }}>
        {top}
      </span>
      <span
        style={{
          display: "block",
          height: 1,
          margin: "2px 0",
          background: isDark
            ? "rgba(255,255,255,0.75)"
            : "rgba(255,255,255,0.82)",
        }}
      />
      <span
        style={{
          fontSize: 9,
          fontWeight: 700,
          textAlign: "center",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 3,
        }}
      >
        <AxleIcon size={12} color="rgba(255,255,255,0.95)" />
        {bottom}
      </span>
    </div>
  );
}

export function WeightBadgeMarker({
  tons,
  isDark,
  dashed = false,
  variant = "plain",
}: {
  tons: number | null;
  isDark: boolean;
  dashed?: boolean;
  variant?: "plain" | "bridge";
}) {
  const { base } = weightColorByTons(tons, isDark);
  const ring = base + "55";
  const label = tons !== null ? `${tons}t` : "?";
  if (variant === "bridge") {
    return (
      <div
        style={{
          minWidth: 48,
          height: 24,
          padding: "0 8px",
          borderRadius: 12,
          cursor: "pointer",
          background: base,
          boxShadow: `0 0 0 3px ${ring}, 0 0 0 5px rgba(255,255,255,0.9), 0 2px 8px rgba(0,0,0,0.25)`,
          display: "inline-flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 3,
          color: "white",
          fontFamily: "ui-monospace,monospace",
          letterSpacing: "0.02em",
          border: "none",
        }}
      >
        <Image
          src="/icons/infra/bridge.svg"
          width={16}
          height={16}
          alt=""
          className="h-4 w-4 opacity-95 brightness-0 invert"
        />
        <span style={{ fontSize: 10, fontWeight: 800, lineHeight: 1, flexShrink: 0 }}>
          {label}
        </span>
      </div>
    );
  }
  return (
    <div
      style={{
        minWidth: 28,
        height: 22,
        padding: "0 6px",
        borderRadius: 12,
        cursor: "pointer",
        background: base,
        boxShadow: `0 0 0 3px ${ring}, 0 0 0 5px rgba(255,255,255,0.9), 0 2px 8px rgba(0,0,0,0.25)`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        color: "white",
        fontSize: 10,
        fontWeight: 700,
        fontFamily: "ui-monospace,monospace",
        letterSpacing: "0.02em",
        border: dashed ? "1.5px dashed rgba(255,255,255,0.85)" : "none",
      }}
    >
      {label}
    </div>
  );
}

export function WeightWayCenterMarker({
  w,
  isDark,
  /** When bridges layer is on: weight-layer bridges use `BridgeCenterMarker` like standalone bridges. */
  bridgeViewActive = false,
}: {
  w: WeightWay;
  isDark: boolean;
  bridgeViewActive?: boolean;
}) {
  const { base } = weightWayColor(w, isDark);
  const ring = base + "55";
  const hasDualLimits = w.maxweight !== null && w.maxaxleload !== null;
  const axleOnly = w.maxweight === null && w.maxaxleload !== null;
  const tonsLabel =
    w.maxweight !== null
      ? `${w.maxweight}t`
      : w.maxaxleload !== null
        ? `${w.maxaxleload}t`
        : "?";

  if (bridgeViewActive && w.isBridge) {
    return <BridgeCenterMarker isDark={isDark} />;
  }

  if (hasDualLimits) {
    return (
      <div
        style={{
          display: "inline-flex",
          flexDirection: "row",
          alignItems: "center",
          gap: w.isBridge ? 3 : 0,
        }}
      >
        {w.isBridge && (
          <Image
            src="/icons/infra/bridge.svg"
            width={16}
            height={16}
            alt=""
            className="h-4 w-4 shrink-0 opacity-95 brightness-0 invert"
          />
        )}
        <DualLimitBadge
          top={`${w.maxweight}t`}
          bottom={`${w.maxaxleload}t`}
          base={base}
          ring={ring}
          isDark={isDark}
        />
      </div>
    );
  }

  if (axleOnly) {
    return (
      <div
        style={{
          minWidth: w.isBridge ? 50 : 40,
          height: 24,
          padding: "0 6px",
          borderRadius: 12,
          cursor: "pointer",
          background: base,
          boxShadow: `0 0 0 3px ${ring}, 0 0 0 5px rgba(255,255,255,0.9), 0 2px 8px rgba(0,0,0,0.25)`,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 4,
          color: "white",
          fontSize: 10,
          fontWeight: 700,
          fontFamily: "ui-monospace,monospace",
          letterSpacing: "0.02em",
        }}
      >
        {w.isBridge && (
          <Image
            src="/icons/infra/bridge.svg"
            width={14}
            height={14}
            alt=""
            className="h-3.5 w-3.5 shrink-0 opacity-95 brightness-0 invert"
          />
        )}
        <AxleIcon size={12} color="rgba(255,255,255,0.95)" />
        {w.maxaxleload}t
      </div>
    );
  }

  if (w.isBridge && w.maxweight !== null) {
    return (
      <WeightBadgeMarker
        tons={w.maxweight}
        isDark={isDark}
        variant="bridge"
        dashed={false}
      />
    );
  }

  return (
    <div
      style={{
        minWidth: 28,
        height: 22,
        padding: "0 6px",
        borderRadius: 12,
        cursor: "pointer",
        background: base,
        boxShadow: `0 0 0 3px ${ring}, 0 0 0 5px rgba(255,255,255,0.9), 0 2px 8px rgba(0,0,0,0.25)`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        color: "white",
        fontSize: 10,
        fontWeight: 700,
        fontFamily: "ui-monospace,monospace",
        letterSpacing: "0.02em",
      }}
    >
      {tonsLabel}
    </div>
  );
}

export function WeightWayPopupContent({
  w,
  isDark,
  onClose,
}: {
  w: WeightWay;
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
  const { base } = weightWayColor(w, isDark);
  const hasDualLimits = w.maxweight !== null && w.maxaxleload !== null;
  const axleOnly = w.maxweight === null && w.maxaxleload !== null;
  const isBridgeMaxOnly =
    w.isBridge && w.maxweight !== null && w.maxaxleload === null;

  const glassStyle: React.CSSProperties = isDark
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

  const highwayLabels: Record<string, string> = {
    motorway: language === "en" ? "motorway" : "автомагістраль",
    motorway_link: language === "en" ? "motorway link" : "з’їзд автомагістралі",
    trunk: language === "en" ? "trunk road" : "автодорога",
    primary: language === "en" ? "primary" : "магістральна",
    secondary: language === "en" ? "secondary" : "другорядна",
    tertiary: language === "en" ? "tertiary" : "третинна",
    residential: language === "en" ? "residential" : "місцева",
    service: language === "en" ? "service" : "службова",
    unclassified: language === "en" ? "unclassified" : "некласифікована",
    living_street: language === "en" ? "living street" : "житлова зона",
  };

  const kv: { label: string; value: string; highlight?: boolean }[] = [];
  if (w.maxweight !== null)
    kv.push({
      label: language === "en" ? "Max weight" : "Макс. маса",
      value: language === "en" ? `${w.maxweight} t` : `${w.maxweight} т`,
      highlight: true,
    });
  if (w.maxaxleload !== null)
    kv.push({
      label: language === "en" ? "Max axle load" : "Макс. на вісь",
      value: language === "en" ? `${w.maxaxleload} t` : `${w.maxaxleload} т`,
      highlight: true,
    });
  if (t.highway)
    kv.push({
      label: language === "en" ? "Road type" : "Тип дороги",
      value: highwayLabels[t.highway] ?? t.highway,
    });
  if (t.ref)
    kv.push({
      label: language === "en" ? "Road ref" : "Номер дороги",
      value: t.ref,
    });
  if (t.lanes)
    kv.push({ label: language === "en" ? "Lanes" : "Смуг", value: t.lanes });
  if (t.oneway)
    kv.push({
      label: language === "en" ? "One-way" : "Односторонній",
      value:
        t.oneway === "yes" ? (language === "en" ? "yes" : "так") : t.oneway,
    });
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
  if (t.maxheight)
    kv.push({
      label: language === "en" ? "Max height" : "Макс. висота",
      value: language === "en" ? `${t.maxheight} m` : `${t.maxheight} м`,
    });
  if (t.maxwidth)
    kv.push({
      label: language === "en" ? "Max width" : "Макс. ширина",
      value: language === "en" ? `${t.maxwidth} m` : `${t.maxwidth} м`,
    });
  if (t.access)
    kv.push({
      label: language === "en" ? "Access" : "Доступ",
      value: t.access,
    });
  if (w.segmentIds.length > 1)
    kv.push({
      label: language === "en" ? "OSM segments" : "Сегментів OSM",
      value: String(w.segmentIds.length),
    });

  const lenStr = formatDistanceMeters(w.length_m, language);
  const waysLabel =
    w.segmentIds.length > 1
      ? language === "en"
        ? `${w.segmentIds.length} segments`
        : `${w.segmentIds.length} сегментів`
      : `OSM #${w.segmentIds[0] ?? w.id}`;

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
            width: hasDualLimits ? 54 : isBridgeMaxOnly ? 50 : 34,
            height: hasDualLimits ? 40 : 34,
            borderRadius: 10,
            display: "flex",
            alignItems: hasDualLimits ? "stretch" : "center",
            justifyContent: "center",
            background: base + "22",
            border: `1px solid ${base}55`,
            color: base,
            flexShrink: 0,
            fontFamily: "ui-monospace,monospace",
            flexDirection: "column",
            overflow: "hidden",
          }}
        >
          {hasDualLimits ? (
            <>
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 800,
                  lineHeight: 1.05,
                  textAlign: "center",
                  paddingTop: 5,
                }}
              >
                {w.maxweight}t
              </span>
              <span
                style={{
                  height: 1,
                  background: base + "66",
                  margin: "2px 8px 1px",
                }}
              />
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 700,
                  lineHeight: 1.05,
                  textAlign: "center",
                  paddingBottom: 4,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 3,
                }}
              >
                <AxleIcon size={12} color={base} />
                {w.maxaxleload}t
              </span>
            </>
          ) : axleOnly ? (
            <span
              style={{
                fontSize: 12,
                fontWeight: 700,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 4,
              }}
            >
              <AxleIcon size={12} color={base} />
              {w.maxaxleload}t
            </span>
          ) : isBridgeMaxOnly ? (
            <span
              style={{
                fontSize: 13,
                fontWeight: 800,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 3,
                width: "100%",
                height: "100%",
              }}
            >
              <Image
                src="/icons/infra/bridge.svg"
                width={20}
                height={20}
                alt=""
                className={`h-5 w-5 opacity-90 ${isDark ? "brightness-0 invert" : ""}`}
              />
              {w.maxweight}t
            </span>
          ) : (
            <span style={{ fontSize: 14, fontWeight: 800 }}>
              {w.maxweight !== null
                ? `${w.maxweight}t`
                : w.maxaxleload !== null
                  ? `${w.maxaxleload}t`
                  : "?"}
            </span>
          )}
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
            {w.isBridge
              ? language === "en"
                ? "Bridge · weight limit"
                : "Міст · обмеження ваги"
              : language === "en"
                ? "Weight restriction"
                : "Обмеження по масі"}{" "}
            · {lenStr} · {waysLabel}
          </div>
        </div>
        <button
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
          {kv.map((row) => (
            <div
              key={row.label}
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
                  color: row.highlight ? base : strongColor,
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
