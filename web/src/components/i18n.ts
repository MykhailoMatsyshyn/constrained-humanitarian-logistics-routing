export type AppLanguage = "en" | "uk";

export function pickLocalizedName(
  tags: Record<string, string>,
  language: AppLanguage,
  fallback: string,
): string {
  if (language === "en") {
    return tags["name:en"] || tags.name || tags["name:uk"] || fallback;
  }
  return tags["name:uk"] || tags.name || tags["name:en"] || fallback;
}

export function formatDistanceMeters(
  meters: number,
  language: AppLanguage,
): string {
  if (meters >= 1000) {
    return language === "en"
      ? `${(meters / 1000).toFixed(2)} km`
      : `${(meters / 1000).toFixed(2)} км`;
  }
  return language === "en"
    ? `${Math.round(meters)} m`
    : `${Math.round(meters)} м`;
}
