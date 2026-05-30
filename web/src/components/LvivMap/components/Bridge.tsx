"use client";

import { useLanguage } from "@/components/LanguageProvider";
import { formatDistanceMeters, pickLocalizedName } from "@/components/i18n";
import { defaultWeightByHighway } from "../helpers";
import type { BridgeWay } from "../types";

export function BridgeCenterMarker({ isDark }: { isDark: boolean }) {
  const color = isDark ? "#f97316" : "#ea580c";
  const ring = isDark ? "rgba(249,115,22,0.35)" : "rgba(234,88,12,0.25)";
  return (
    <div
      style={{
        width: 22,
        height: 22,
        borderRadius: "50%",
        cursor: "pointer",
        background: color,
        boxShadow: `0 0 0 3px ${ring}, 0 0 0 5px rgba(255,255,255,0.9), 0 2px 8px rgba(0,0,0,0.25)`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        transition: "transform 0.15s",
      }}
    >
      <svg
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill="none"
        stroke="white"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M2 12h20" />
        <path d="M6 12V8a4 4 0 0 1 4-4" />
        <path d="M18 12V8a4 4 0 0 0-4-4" />
      </svg>
    </div>
  );
}

export function BridgePopupContent({
  b,
  isDark,
  onClose,
}: {
  b: BridgeWay;
  isDark: boolean;
  onClose: () => void;
}) {
  const { language } = useLanguage();
  const t = b.tags;
  const name = pickLocalizedName(
    t,
    language,
    language === "en" ? "Unnamed bridge" : "Міст (без назви)",
  );
  const dividerColor = isDark ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.06)";
  const subColor = isDark ? "#a1a1aa" : "#71717a";
  const strongColor = isDark ? "#fafafa" : "#18181b";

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

  const kv: { label: string; value: string }[] = [];
  if (t.highway)
    kv.push({
      label: language === "en" ? "Road type" : "Тип дороги",
      value: highwayLabels[t.highway] ?? t.highway,
    });
  if (t.ref)
    kv.push({ label: language === "en" ? "Road ref" : "Номер дороги", value: t.ref });
  if (t.lanes) kv.push({ label: language === "en" ? "Lanes" : "Смуг", value: t.lanes });
  if (t.oneway)
    kv.push({
      label: language === "en" ? "One-way" : "Односторонній",
      value:
        t.oneway === "yes"
          ? language === "en"
            ? "yes"
            : "так"
          : t.oneway,
    });
  if (t.surface) kv.push({ label: language === "en" ? "Surface" : "Покриття", value: t.surface });
  if (t.maxspeed)
    kv.push({
      label: language === "en" ? "Max speed" : "Макс. швидкість",
      value: language === "en" ? `${t.maxspeed} km/h` : `${t.maxspeed} км/год`,
    });
  if (t.maxheight)
    kv.push({
      label: language === "en" ? "Max height" : "Макс. висота",
      value: language === "en" ? `${t.maxheight} m` : `${t.maxheight} м`,
    });
  if (t.maxweight) {
    kv.push({
      label: language === "en" ? "Max weight" : "Макс. маса",
      value: language === "en" ? `${t.maxweight} t` : `${t.maxweight} т`,
    });
  } else {
    const defaultWeight = defaultWeightByHighway(t.highway);
    if (defaultWeight != null) {
      kv.push({
        label: language === "en" ? "Max weight" : "Макс. маса",
        value:
          language === "en"
            ? `${defaultWeight} t (DSTU default)`
            : `${defaultWeight} т (ДСТУ, за типом дороги)`,
      });
    }
  }
  if (t.maxwidth)
    kv.push({
      label: language === "en" ? "Max width" : "Макс. ширина",
      value: language === "en" ? `${t.maxwidth} m` : `${t.maxwidth} м`,
    });
  if (t["bridge:structure"])
    kv.push({
      label: language === "en" ? "Structure" : "Конструкція",
      value: t["bridge:structure"],
    });
  if (t["bridge:movable"])
    kv.push({
      label: language === "en" ? "Movable" : "Рухомий",
      value: t["bridge:movable"],
    });
  if (t.material)
    kv.push({ label: language === "en" ? "Material" : "Матеріал", value: t.material });
  if (t.layer) kv.push({ label: language === "en" ? "Layer" : "Рівень (layer)", value: t.layer });
  if (t.access) kv.push({ label: language === "en" ? "Access" : "Доступ", value: t.access });
  if (b.segmentIds.length > 1)
    kv.push({ label: language === "en" ? "OSM segments" : "Сегментів OSM", value: String(b.segmentIds.length) });

  const lenStr = formatDistanceMeters(b.length_m, language);
  const waysLabel =
    b.segmentIds.length > 1
      ? language === "en"
        ? `${b.segmentIds.length} segments`
        : `${b.segmentIds.length} сегментів`
      : `OSM #${b.segmentIds[0] ?? b.id}`;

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
            width: 34,
            height: 34,
            borderRadius: 10,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: isDark
              ? "rgba(249,115,22,0.18)"
              : "rgba(234,88,12,0.12)",
            border: `1px solid ${isDark ? "rgba(249,115,22,0.35)" : "rgba(234,88,12,0.3)"}`,
            color: isDark ? "#fb923c" : "#c2410c",
            flexShrink: 0,
          }}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M2 12h20" />
            <path d="M6 12V8a4 4 0 0 1 4-4" />
            <path d="M18 12V8a4 4 0 0 0-4-4" />
            <path d="M6 12v8" />
            <path d="M18 12v8" />
          </svg>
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
            {language === "en" ? "Bridge" : "Міст"} · {lenStr} · {waysLabel}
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
                  color: strongColor,
                  fontSize: 11,
                  fontWeight: 600,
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

      {kv.length === 0 && (
        <div
          style={{
            marginTop: 10,
            padding: "8px 0",
            fontSize: 11,
            color: subColor,
            fontStyle: "italic",
            borderTop: `1px solid ${dividerColor}`,
          }}
        >
          {language === "en"
            ? "No additional OSM tags available."
            : "Додаткові теги у OSM відсутні."}
        </div>
      )}
    </div>
  );
}
