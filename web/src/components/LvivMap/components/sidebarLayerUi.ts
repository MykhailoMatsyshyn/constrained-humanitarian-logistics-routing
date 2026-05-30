import type { CSSProperties } from "react";

export type LayerControlState = "idle" | "active" | "disabled";

/** Subheading style for sidebar task sections. */
export const taskSectionSubheadingClass =
  "text-sm uppercase tracking-wider font-medium opacity-75 px-1";

/** Glass surface palette shared by layer sections and toggle buttons. */
export function layerSectionSurface(isDark: boolean): CSSProperties {
  if (isDark) {
    return {
      borderRadius: 16,
      border: "1px solid rgba(255,255,255,0.1)",
      background:
        "linear-gradient(180deg, rgba(39,39,42,0.65) 0%, rgba(24,24,27,0.42) 100%)",
      boxShadow:
        "inset 0 1px 0 rgba(255,255,255,0.07), 0 1px 0 rgba(0,0,0,0.12)",
      padding: 12,
    };
  }
  return {
    borderRadius: 16,
    border: "1px solid rgba(255,255,255,0.9)",
    background:
      "linear-gradient(175deg, rgba(255,255,255,0.78) 0%, rgba(255,255,255,0.52) 55%, rgba(238,247,255,0.42) 100%)",
    boxShadow:
      "0 2px 10px rgba(15,23,42,0.05), inset 0 1px 0 rgba(255,255,255,0.95)",
    padding: 12,
  };
}

export function layerControlStyle(
  isDark: boolean,
  state: LayerControlState,
): CSSProperties {
  if (state === "disabled") {
    return {
      background: isDark ? "rgba(255,255,255,0.03)" : "rgba(0,0,0,0.025)",
      border: `1px solid ${isDark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.06)"}`,
      color: isDark ? "#52525b" : "#a1a1aa",
      cursor: "not-allowed",
      opacity: 0.7,
    };
  }
  if (state === "active") {
    return {
      background: isDark
        ? "linear-gradient(160deg, rgba(255,255,255,0.12) 0%, rgba(255,255,255,0.06) 100%)"
        : "linear-gradient(160deg, #ffffff 0%, #f4f4f5 100%)",
      border: `1px solid ${isDark ? "rgba(255,255,255,0.2)" : "rgba(0,0,0,0.1)"}`,
      boxShadow: isDark
        ? "inset 0 1px 0 rgba(255,255,255,0.08)"
        : "inset 0 1px 0 rgba(255,255,255,0.9), 0 1px 2px rgba(0,0,0,0.04)",
      color: isDark ? "#fafafa" : "#18181b",
    };
  }
  return {
    background: isDark ? "rgba(255,255,255,0.05)" : "rgba(255,255,255,0.55)",
    border: `1px solid ${isDark ? "rgba(255,255,255,0.09)" : "rgba(0,0,0,0.07)"}`,
    boxShadow: isDark
      ? "inset 0 1px 0 rgba(255,255,255,0.04)"
      : "inset 0 1px 0 rgba(255,255,255,0.7)",
    color: isDark ? "#a1a1aa" : "#52525b",
  };
}

/** Icon well in a layer section header. */
export function layerSectionIconWell(
  isDark: boolean,
  active: boolean,
): CSSProperties {
  return {
    background: active
      ? isDark
        ? "linear-gradient(145deg, #52525b 0%, #27272a 55%, #18181b 100%)"
        : "linear-gradient(145deg, #ffffff 0%, #f1f5f9 100%)"
      : isDark
        ? "rgba(255,255,255,0.06)"
        : "rgba(255,255,255,0.65)",
    border: `1px solid ${isDark ? "rgba(255,255,255,0.12)" : "rgba(15,23,42,0.1)"}`,
    boxShadow: active
      ? isDark
        ? "inset 0 1px 0 rgba(255,255,255,0.08)"
        : "inset 0 1px 0 rgba(255,255,255,1)"
      : undefined,
  };
}

/** Primary action buttons in task sections (pick on map, save route, clear fleet, …). */
export const sidebarActionButtonClass =
  "h-9 rounded-xl text-sm font-semibold w-full cursor-pointer transition-[filter,box-shadow,border-color,color,background] duration-200 hover:brightness-110 hover:shadow-sm outline-none ring-0 focus:outline-none focus-visible:outline-none focus-visible:ring-0";

export function sidebarActionButtonStyle(
  isDark: boolean,
  overlayStyle: CSSProperties,
): CSSProperties {
  return {
    ...overlayStyle,
    background: isDark
      ? "rgba(255,255,255,0.1)"
      : "rgba(255,255,255,0.92)",
    border: isDark
      ? "1px solid rgba(255,255,255,0.24)"
      : "1px solid rgba(0,0,0,0.16)",
    color: isDark ? "#e4e4e7" : "#27272a",
  };
}
