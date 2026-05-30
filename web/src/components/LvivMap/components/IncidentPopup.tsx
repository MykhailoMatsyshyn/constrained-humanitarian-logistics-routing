"use client";

import {
  TOMTOM_ICON_CATEGORIES,
  tomtomCategoryLabel,
} from "../constants";

interface IncidentPopupProps {
  p: {
    iconCategory: number;
    magnitudeOfDelay: number;
    from: string;
    to: string;
    startTime: string;
    endTime: string | null;
    length: number;
  };
  isDark: boolean;
  language: "en" | "uk";
  onClose: () => void;
}

export function IncidentPopupContent({
  p,
  isDark,
  language,
  onClose,
}: IncidentPopupProps) {
  const cat =
    TOMTOM_ICON_CATEGORIES[p.iconCategory] ?? TOMTOM_ICON_CATEGORIES[0];
  const delayLabels =
    language === "en"
      ? ["", "Minor", "Moderate", "Major", "Blocked"]
      : ["", "Незначний", "Помірний", "Значний", "Перекрито"];
  const delay = delayLabels[p.magnitudeOfDelay] ?? "";

  const fmtTime = (iso: string) => {
    if (!iso) return "";
    const d = new Date(iso);
    return d.toLocaleString("uk-UA", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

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

  const sub = isDark ? "#71717a" : "#a1a1aa";
  const arrowBg = isDark ? "rgba(24,24,27,0.82)" : "rgba(255,255,255,0.82)";
  const arrowBorder = isDark
    ? "rgba(255,255,255,0.1)"
    : "rgba(255,255,255,0.9)";

  return (
    <div
      style={{ display: "flex", flexDirection: "column", alignItems: "center" }}
    >
      <div
        style={{
          ...glassStyle,
          borderRadius: 14,
          padding: "12px 14px",
          minWidth: 220,
          maxWidth: 280,
          fontSize: 12,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            marginBottom: 8,
          }}
        >
          <div
            style={{
              width: 28,
              height: 28,
              borderRadius: 8,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background: cat.color + "22",
              border: `1px solid ${cat.color}44`,
              fontSize: 15,
            }}
          >
            {cat.icon}
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 700, fontSize: 13, color: cat.color }}>
              {tomtomCategoryLabel(cat, language)}
            </div>
            {delay && (
              <div style={{ fontSize: 10, color: sub, marginTop: 1 }}>
                {delay}{" "}
                {language === "en" ? "impact" : "вплив"}
              </div>
            )}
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
              color: sub,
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

        {(p.from || p.to) && (
          <div
            style={{
              marginBottom: 8,
              lineHeight: 1.5,
              borderTop: `1px solid ${isDark ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.06)"}`,
              paddingTop: 8,
            }}
          >
            {p.from && (
              <div style={{ fontWeight: 600, fontSize: 12 }}>{p.from}</div>
            )}
            {p.to && <div style={{ color: sub, fontSize: 11 }}>→ {p.to}</div>}
          </div>
        )}

        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "3px 10px",
            color: sub,
            fontSize: 11,
          }}
        >
          {p.length > 0 && (
            <span>
              {p.length < 1000
                ? `${Math.round(p.length)} м`
                : `${(p.length / 1000).toFixed(1)} км`}
            </span>
          )}
          {p.startTime && <span>з {fmtTime(p.startTime)}</span>}
          {p.endTime && <span>до {fmtTime(p.endTime)}</span>}
          {!p.endTime && (
            <span style={{ color: "#f97316", fontWeight: 600 }}>
              безстроково
            </span>
          )}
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
