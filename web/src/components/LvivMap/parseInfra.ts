import * as turf from "@turf/turf";
import { LVIV_BOUNDS, LVIV_HUBS } from "./constants";
import type { Coord, InfraPoint, OsmElement } from "./types";

/** Exclude healthcare:speciality=stomatology (including semicolon-separated values). */
function isStomatology(tags: Record<string, string>): boolean {
  const spec = (tags["healthcare:speciality"] ?? "").toLowerCase();
  return spec
    .split(/[;,]/)
    .map((s) => s.trim())
    .includes("stomatology");
}

function hospitalName(tags: Record<string, string>): string {
  return (tags.name ?? tags["name:uk"] ?? tags["name:en"] ?? "").trim();
}

function elementCenter(
  el: OsmElement,
): { lon: number; lat: number } | null {
  if (el.center?.lon != null && el.center?.lat != null) {
    return { lon: el.center.lon, lat: el.center.lat };
  }
  if (el.type === "node" && el.lon != null && el.lat != null) {
    return { lon: el.lon, lat: el.lat };
  }
  const geom = el.geometry as Array<{ lon: number; lat: number }> | undefined;
  if (geom?.length) {
    let sx = 0;
    let sy = 0;
    for (const g of geom) {
      sx += Number(g.lon);
      sy += Number(g.lat);
    }
    return { lon: sx / geom.length, lat: sy / geom.length };
  }
  return null;
}

function isHospitalEl(el: OsmElement): boolean {
  const tags: Record<string, string> = el.tags ?? {};
  return tags.amenity === "hospital" || tags.healthcare === "hospital";
}

function normalizeHospitalName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

function hospitalCellKey(lat: number, lng: number): string {
  return `${lat.toFixed(4)},${lng.toFixed(4)}`;
}

/** Drop duplicate OSM way/relation pairs at the same site; prefer relations. */
function dedupeHospitals(
  items: Array<{ point: InfraPoint; osmType: "way" | "relation" }>,
): InfraPoint[] {
  const byName = new Map<string, { point: InfraPoint; osmType: "way" | "relation" }>();
  const byCell = new Map<string, { point: InfraPoint; osmType: "way" | "relation" }>();

  const keep = (
    map: Map<string, { point: InfraPoint; osmType: "way" | "relation" }>,
    key: string,
    item: { point: InfraPoint; osmType: "way" | "relation" },
  ) => {
    const prev = map.get(key);
    if (!prev) {
      map.set(key, item);
      return;
    }
    if (prev.osmType === "way" && item.osmType === "relation") {
      map.set(key, item);
    }
  };

  for (const item of items) {
    keep(byName, normalizeHospitalName(item.point.name), item);
  }
  for (const item of byName.values()) {
    keep(byCell, hospitalCellKey(item.point.lat, item.point.lng), item);
  }
  return [...byCell.values()].map((x) => x.point);
}

/**
 * Hospitals from OSM — ways + multipolygon relations, named, deduped.
 * Uses polygon centroids for ways; relations recover hospitals missing from ways alone.
 */
export function parseHospitalsFromOsm(elements: OsmElement[]): InfraPoint[] {
  const seen = new Set<number>();
  const raw: Array<{ point: InfraPoint; osmType: "way" | "relation" }> = [];

  for (const el of elements) {
    const id = el.id as number | undefined;
    if (id == null || seen.has(id)) continue;
    if (!isHospitalEl(el)) continue;
    if (el.type !== "way" && el.type !== "relation") continue;

    const tags: Record<string, string> = el.tags ?? {};
    const name = hospitalName(tags);
    if (!name) continue;
    if (isStomatology(tags)) continue;

    const center = elementCenter(el);
    if (!center) continue;

    seen.add(id);
    const addr = [tags["addr:street"], tags["addr:housenumber"]]
      .filter(Boolean)
      .join(" ")
      .trim();
    raw.push({
      osmType: el.type,
      point: {
        id: `hospital-${id}`,
        lng: center.lon,
        lat: center.lat,
        type: "hospital",
        name,
        address: addr || undefined,
      },
    });
  }

  return dedupeHospitals(raw);
}

export function buildInfraPoints(elements: OsmElement[]): InfraPoint[] {
  return [...LVIV_HUBS, ...parseHospitalsFromOsm(elements)];
}

/** Keep hardcoded hubs; clip OSM hospitals to the Lviv administrative boundary. */
export function filterInfraToLviv(
  points: InfraPoint[],
  boundaryRing: Coord[] | null,
): InfraPoint[] {
  const [[swLng, swLat], [neLng, neLat]] = LVIV_BOUNDS;

  const inRoughBbox = (p: InfraPoint) =>
    p.lng >= swLng && p.lng <= neLng && p.lat >= swLat && p.lat <= neLat;

  if (!boundaryRing?.length) {
    return points.filter((p) => p.type === "hub" || inRoughBbox(p));
  }

  const poly = turf.polygon([boundaryRing]);
  return points.filter((p) => {
    if (p.type === "hub") return true;
    if (!inRoughBbox(p)) return false;
    return turf.booleanPointInPolygon(turf.point([p.lng, p.lat]), poly);
  });
}
