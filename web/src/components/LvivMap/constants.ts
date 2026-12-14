import type { InfraPoint, InfraType } from "./types";

export const MAPBOX_TOKEN =
  "pk.eyJ1IjoibXlraGFpbG9tIiwiYSI6ImNtaG52NXdicDAwODQya3M0aHRvN2c5Z2EifQ.mG7svDm5WCW9SHBjEXkV4g";
export const TOMTOM_API_KEY = process.env.NEXT_PUBLIC_TOMTOM_API_KEY ?? "";

export const LVIV_CENTER = { longitude: 24.0297, latitude: 49.8397 };
export const LVIV_BOUNDS: [[number, number], [number, number]] = [
  [23.9, 49.74],
  [24.16, 49.95],
];

/** TomTom bbox: swLng,swLat,neLng,neLat (matches backend `LVIV_BBOX_STR`). */
export const LVIV_TRAFFIC_BBOX = "23.9,49.74,24.16,49.95";

export const TRAFFIC_REFRESH_MS = 10 * 60 * 1000;

/** Backend root (no trailing slash). Override: NEXT_PUBLIC_API_URL=http://localhost:8001 */
function backendRoot(): string {
  const raw = (
    process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000"
  ).replace(/\/$/, "");
  return raw.endsWith("/api") ? raw.slice(0, -4) : raw;
}

export const API_BASE = `${backendRoot()}/api`;

/** When true, the turn-geometry layer and its UI toggle are hidden globally. */
export const DISABLE_TURN_GEOMETRY_MAP_UI = false;

/**
 * When true, the TomTom traffic UI is hidden: the sidebar "Traffic" tile and the
 * route button "Consider traffic (TomTom)". TomTom returned no live traffic for
 * Ukraine when checked on 2026-12-14. Set to false to bring the UI back.
 */
export const DISABLE_TOMTOM_TRAFFIC_UI = true;

export const TOMTOM_ICON_CATEGORIES: Record<
  number,
  { labelUk: string; labelEn: string; color: string; icon: string }
> = {
  0: { labelUk: "Невідомо", labelEn: "Unknown", color: "#9E9B94", icon: "❓" },
  1: { labelUk: "Аварія", labelEn: "Accident", color: "#C4533A", icon: "🚨" },
  2: { labelUk: "Туман", labelEn: "Fog", color: "#9E9B94", icon: "🌫️" },
  3: {
    labelUk: "Небезпека",
    labelEn: "Hazard",
    color: "#E8A820",
    icon: "⚠️",
  },
  4: { labelUk: "Дощ", labelEn: "Rain", color: "#3A5A8C", icon: "🌧️" },
  5: { labelUk: "Ожеледиця", labelEn: "Ice", color: "#3A5A8C", icon: "🧊" },
  6: { labelUk: "Затор", labelEn: "Jam", color: "#E8A820", icon: "🚦" },
  7: {
    labelUk: "Закрита смуга",
    labelEn: "Lane closed",
    color: "#C4533A",
    icon: "🚧",
  },
  8: {
    labelUk: "Перекриття",
    labelEn: "Road closed",
    color: "#C4533A",
    icon: "🚫",
  },
  9: {
    labelUk: "Дорожні роботи",
    labelEn: "Road works",
    color: "#F97316",
    icon: "🔧",
  },
  10: { labelUk: "Вітер", labelEn: "Wind", color: "#3A5A8C", icon: "💨" },
  11: { labelUk: "Заливання", labelEn: "Flooding", color: "#3A5A8C", icon: "🌊" },
  14: {
    labelUk: "Поломка ТЗ",
    labelEn: "Breakdown",
    color: "#6B6860",
    icon: "🔴",
  },
};

export function tomtomCategoryLabel(
  cat: (typeof TOMTOM_ICON_CATEGORIES)[number],
  language: "en" | "uk",
): string {
  return language === "en" ? cat.labelEn : cat.labelUk;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const TOMTOM_COLOR_EXPR: any = [
  "match",
  ["get", "iconCategory"],
  ...Object.entries(TOMTOM_ICON_CATEGORIES).flatMap(([c, { color }]) => [
    Number(c),
    color,
  ]),
  TOMTOM_ICON_CATEGORIES[0].color,
];

export const ROAD_PRIORITY_LAYERS = [
  {
    id: "rp-p5",
    label: "P5 Offroad",
    color: "#e67e22",
    colorDark: "#f5a623",
    width: 1.5,
    classes: ["track"],
    minzoom: 13,
  },
  {
    id: "rp-p4",
    label: "P4 Restricted",
    color: "#9b59b6",
    colorDark: "#c084fc",
    width: 1.5,
    classes: ["street_limited"],
    minzoom: 12,
  },
  {
    id: "rp-p3",
    label: "P3 Service",
    color: "#3498db",
    colorDark: "#60a5fa",
    width: 1.5,
    classes: ["service", "service_limited"],
    minzoom: 12,
  },
  {
    id: "rp-p2",
    label: "P2 Emergency",
    color: "#00ffff",
    colorDark: "#22ffd0",
    width: 1.5,
    classes: ["pedestrian"],
    minzoom: 12,
  },
  {
    id: "rp-p1",
    label: "P1 Public",
    color: "#2ecc71",
    colorDark: "#4ade80",
    width: 2.0,
    classes: [
      "motorway",
      "motorway_link",
      "trunk",
      "trunk_link",
      "primary",
      "primary_link",
      "secondary",
      "secondary_link",
      "tertiary",
      "tertiary_link",
      "street",
    ],
    minzoom: 5,
  },
] as const;

// Known humanitarian hubs in Lviv (hardcoded — not present in OSM).
export const LVIV_HUBS: InfraPoint[] = [
  {
    id: "hub-1",
    lng: 24.01,
    lat: 49.845,
    type: "hub",
    name: "Гуманітарний штаб «Карітас»",
    address: "вул. Винниченка, 34",
  },
  {
    id: "hub-2",
    lng: 24.032,
    lat: 49.853,
    type: "hub",
    name: "Центр гуманітарної допомоги «Емаус»",
    address: "вул. Стрийська, 3",
  },
  {
    id: "hub-3",
    lng: 24.0055,
    lat: 49.838,
    type: "hub",
    name: "Гуманітарний склад МГО «Голоси дітей»",
    address: "вул. Городоцька, 214",
  },
  {
    id: "hub-4",
    lng: 24.048,
    lat: 49.836,
    type: "hub",
    name: "Регіональний координаційний центр",
    address: "просп. Червоної Калини, 62",
  },
];

/** Sidebar / legacy tints (map markers use ``infraMarkerTheme``). */
export const INFRA_MARKER: Record<
  InfraType,
  { fill: string; stroke: string; label: string }
> = {
  hospital: { fill: "#dc2626", stroke: "#fecdd3", label: "Лікарня" },
  hub: { fill: "#2563eb", stroke: "#1e40af", label: "Гум. хаб" },
};

/** @deprecated use INFRA_MARKER — kept for popup tint */
export const INFRA_CONFIG: Record<
  InfraType,
  { color: string; label: string; darkColor: string }
> = {
  hospital: {
    color: INFRA_MARKER.hospital.fill,
    darkColor: "#f87171",
    label: "Лікарня",
  },
  hub: {
    color: INFRA_MARKER.hub.fill,
    darkColor: "#60a5fa",
    label: "Гум. хаб",
  },
};

export function infraTypeLabel(
  type: InfraType,
  language: "en" | "uk",
): string {
  const labels: Record<InfraType, { en: string; uk: string }> = {
    hospital: { en: "Hospitals", uk: "Лікарні" },
    hub: { en: "Aid hubs", uk: "Гум. хаби" },
  };
  return labels[type][language];
}
