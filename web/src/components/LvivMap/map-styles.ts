import type { ColorTheme, LightPreset, MapStyleDef } from "./types";

export type MapLang = "en" | "uk";

const STYLE_I18N: Record<string, { en: string; uk: string }> = {
  standard: { en: "Standard", uk: "Стандарт" },
  "standard-sat": { en: "Standard Satellite", uk: "Standard + супутник" },
  light: { en: "Light", uk: "Світла" },
  streets: { en: "Streets", uk: "Вулиці" },
  outdoors: { en: "Outdoors", uk: "Природа" },
  "nav-day": { en: "Navigation (day)", uk: "Навігація (день)" },
  dark: { en: "Dark", uk: "Темна" },
  "nav-night": { en: "Navigation (night)", uk: "Навігація (ніч)" },
  satellite: { en: "Satellite", uk: "Супутник" },
  "sat-streets": { en: "Satellite + streets", uk: "Супутник + вулиці" },
};

export function mapStyleLabel(id: string, lang: MapLang): string {
  return STYLE_I18N[id]?.[lang] ?? id;
}

export function mapStyleLabelDef(s: MapStyleDef, lang: MapLang): string {
  return mapStyleLabel(s.id, lang);
}

export const MAP_STYLES: MapStyleDef[] = [
  {
    id: "standard",
    label: "Standard",
    url: "mapbox://styles/mapbox/standard",
    dark: false,
    preview: "#e8ddd0",
    isStandard: true,
    hasVectorBuildings: false,
  },
  {
    id: "standard-sat",
    label: "Standard Satellite",
    url: "mapbox://styles/mapbox/standard-satellite",
    dark: true,
    preview: "#2a3d1e",
    isStandard: true,
    hasVectorBuildings: false,
  },
  {
    id: "light",
    label: "Світла",
    url: "mapbox://styles/mapbox/light-v11",
    dark: false,
    preview: "#e8e0d5",
    isStandard: false,
    hasVectorBuildings: true,
  },
  {
    id: "streets",
    label: "Вулиці",
    url: "mapbox://styles/mapbox/streets-v12",
    dark: false,
    preview: "#f5f0e8",
    isStandard: false,
    hasVectorBuildings: true,
  },
  {
    id: "outdoors",
    label: "Природа",
    url: "mapbox://styles/mapbox/outdoors-v12",
    dark: false,
    preview: "#d4e8c2",
    isStandard: false,
    hasVectorBuildings: true,
  },
  {
    id: "nav-day",
    label: "Навігація день",
    url: "mapbox://styles/mapbox/navigation-day-v1",
    dark: false,
    preview: "#ddeeff",
    isStandard: false,
    hasVectorBuildings: true,
  },
  {
    id: "dark",
    label: "Темна",
    url: "mapbox://styles/mapbox/dark-v11",
    dark: true,
    preview: "#1a1a2e",
    isStandard: false,
    hasVectorBuildings: true,
  },
  {
    id: "nav-night",
    label: "Навігація ніч",
    url: "mapbox://styles/mapbox/navigation-night-v1",
    dark: true,
    preview: "#0d1b2a",
    isStandard: false,
    hasVectorBuildings: true,
  },
  {
    id: "satellite",
    label: "Супутник",
    url: "mapbox://styles/mapbox/satellite-v9",
    dark: true,
    preview: "#2d4a1e",
    isStandard: false,
    hasVectorBuildings: false,
  },
  {
    id: "sat-streets",
    label: "Супутник + вулиці",
    url: "mapbox://styles/mapbox/satellite-streets-v12",
    dark: true,
    preview: "#3a5a2a",
    isStandard: false,
    hasVectorBuildings: true,
  },
];

export const STANDARD_STYLES = MAP_STYLES.filter((s) => s.isStandard);
export const CLASSIC_LIGHT = MAP_STYLES.filter((s) => !s.isStandard && !s.dark);
export const CLASSIC_DARK = MAP_STYLES.filter((s) => !s.isStandard && s.dark);

export const LIGHT_PRESETS: {
  id: LightPreset;
  en: string;
  uk: string;
  icon: string;
}[] = [
  { id: "dawn", en: "Dawn", uk: "Світанок", icon: "🌅" },
  { id: "day", en: "Day", uk: "День", icon: "☀️" },
  { id: "dusk", en: "Dusk", uk: "Захід", icon: "🌇" },
  { id: "night", en: "Night", uk: "Ніч", icon: "🌙" },
];

export function lightPresetLabel(id: LightPreset, lang: MapLang): string {
  const p = LIGHT_PRESETS.find((x) => x.id === id);
  if (!p) return id;
  return lang === "en" ? p.en : p.uk;
}

export const COLOR_THEMES: { id: ColorTheme; en: string; uk: string }[] = [
  { id: "default", en: "Default", uk: "Стандарт" },
  { id: "faded", en: "Soft", uk: "М'який" },
  { id: "monochrome", en: "Mono", uk: "Моно" },
];

export function colorThemeLabel(id: ColorTheme, lang: MapLang): string {
  const t = COLOR_THEMES.find((x) => x.id === id);
  if (!t) return id;
  return lang === "en" ? t.en : t.uk;
}
