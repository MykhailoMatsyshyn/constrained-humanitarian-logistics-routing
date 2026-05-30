import type { InfraType } from "../types";

export type InfraMarkerTheme = {
  halo: string;
  pinFill: string;
  pinStroke: string;
  icon: string;
  cross: string;
  dot: string;
  ring: string;
};

export function infraMarkerTheme(
  type: InfraType,
  isDark: boolean,
): InfraMarkerTheme {
  if (type === "hub") {
    return isDark
      ? {
          halo: "rgba(56,189,248,0.3)",
          pinFill: "#2563eb",
          pinStroke: "#1e3a8a",
          icon: "#ffffff",
          cross: "#ffffff",
          dot: "#2563eb",
          ring: "rgba(255,255,255,0.94)",
        }
      : {
          halo: "rgba(37,99,235,0.22)",
          pinFill: "#2563eb",
          pinStroke: "#1e40af",
          icon: "#ffffff",
          cross: "#ffffff",
          dot: "#2563eb",
          ring: "rgba(255,255,255,0.98)",
        };
  }
  // Hospitals keep the light-theme look in both map themes (white disc + red cross).
  return {
    halo: "rgba(225,29,72,0.16)",
    pinFill: "#ffffff",
    pinStroke: "rgba(254,205,211,0.95)",
    icon: "#e11d48",
    cross: "#dc2626",
    dot: "#f43f5e",
    ring: "rgba(255,255,255,0.98)",
  };
}

export function hospitalMarkerSize(zoom: number): "dot" | "full" {
  return zoom < 11.5 ? "dot" : "full";
}

export function hubMarkerSize(zoom: number): "dot" | "full" {
  return hospitalMarkerSize(zoom);
}

/** Hospital markers: ~29% smaller than original (two ×15% steps). */
const HOSPITAL_MARKER_SCALE = 0.85 * 0.85;

function hospitalPx(base: number): number {
  return Math.round(base * HOSPITAL_MARKER_SCALE);
}

export function hospitalDotPx(zoom: number): number {
  if (zoom >= 12) return hospitalPx(11);
  return hospitalPx(9);
}

export function hospitalFullPx(zoom: number): number {
  if (zoom >= 15) return hospitalPx(30);
  if (zoom >= 13) return hospitalPx(26);
  return hospitalPx(24);
}

/** Larger disc when hospital is on an active VRP route. */
export function hospitalVisitDotPx(zoom: number): number {
  return Math.round(hospitalDotPx(zoom) * 1.55 + 6);
}

export function hospitalVisitFullPx(zoom: number): number {
  return Math.round(hospitalFullPx(zoom) * 1.3);
}

export function hubPinWidth(zoom: number): number {
  if (zoom >= 15) return 44;
  if (zoom >= 13) return 38;
  return 32;
}
