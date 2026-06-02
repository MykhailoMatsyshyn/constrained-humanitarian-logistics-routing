/** Estimate per-leg travel times along a VRP route polyline (hub → hospitals in visit order). */

export type HospitalPoint = {
  id: string;
  lat: number;
  lng: number;
  name?: string;
};

export type HubPoint = {
  id: string;
  lat: number;
  lng: number;
  name?: string;
};

export type RouteLegEstimate = {
  index: number;
  minutes: number;
  labelUk: string;
  labelEn: string;
  toHospitalId?: string;
  /** Short name of the destination hospital (leg target). */
  destinationName?: string;
};

export type VrpRouteForLegs = {
  coordinates: [number, number][];
  costSec: number;
  hospitalIds: string[];
};

export function haversineM(
  lng1: number,
  lat1: number,
  lng2: number,
  lat2: number,
): number {
  const r = 6_371_000;
  const p1 = (lat1 * Math.PI) / 180;
  const p2 = (lat2 * Math.PI) / 180;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(p1) * Math.cos(p2) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(a));
}

function polylineLengthM(coords: [number, number][], from: number, to: number): number {
  if (to <= from || coords.length < 2) return 0;
  let sum = 0;
  for (let i = from + 1; i <= to; i++) {
    const [lng0, lat0] = coords[i - 1]!;
    const [lng1, lat1] = coords[i]!;
    sum += haversineM(lng0, lat0, lng1, lat1);
  }
  return sum;
}

function nearestCoordIndex(
  coords: [number, number][],
  lng: number,
  lat: number,
  minIndex = 0,
): number {
  let best = minIndex;
  let bestD = Infinity;
  for (let i = minIndex; i < coords.length; i++) {
    const [clng, clat] = coords[i]!;
    const d = haversineM(clng, clat, lng, lat);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

function legLabel(index: number, uk: boolean): { labelUk: string; labelEn: string } {
  if (index === 0) {
    return uk
      ? { labelUk: "Ш→1", labelEn: "H→1" }
      : { labelUk: "Ш→1", labelEn: "H→1" };
  }
  const from = index;
  const to = index + 1;
  return {
    labelUk: `${from}→${to}`,
    labelEn: `${from}→${to}`,
  };
}

/**
 * Split route geometry at hub + visited hospitals; allocate ``costSec`` by leg path length.
 */
export function legMinutesFromVisitOrder(
  route: VrpRouteForLegs,
  hub: HubPoint | null | undefined,
  hospitalById: Map<string, HospitalPoint>,
): RouteLegEstimate[] {
  const coords = route.coordinates;
  if (coords.length < 2 || route.costSec <= 0) return [];

  const waypoints: Array<{ lng: number; lat: number; hospitalId?: string }> = [];
  if (hub) {
    waypoints.push({ lng: hub.lng, lat: hub.lat });
  }
  for (const id of route.hospitalIds) {
    const h = hospitalById.get(id);
    if (h) waypoints.push({ lng: h.lng, lat: h.lat, hospitalId: id });
  }

  if (waypoints.length < 2) {
    if (route.hospitalIds.length === 0) return [];
    const totalMin = route.costSec / 60;
    return [
      {
        index: 0,
        minutes: totalMin,
        labelUk: "Маршрут",
        labelEn: "Route",
        toHospitalId: route.hospitalIds[0],
      },
    ];
  }

  const splitIndices: number[] = [];
  let minIdx = 0;
  for (const wp of waypoints) {
    const idx = nearestCoordIndex(coords, wp.lng, wp.lat, minIdx);
    splitIndices.push(idx);
    minIdx = Math.min(idx + 1, coords.length - 1);
  }

  for (let i = 1; i < splitIndices.length; i++) {
    splitIndices[i] = Math.max(splitIndices[i]!, splitIndices[i - 1]! + 1);
  }
  const lastIdx = coords.length - 1;
  splitIndices[splitIndices.length - 1] = lastIdx;

  const legCount = waypoints.length - 1;
  const dists: number[] = [];
  for (let leg = 0; leg < legCount; leg++) {
    const from = splitIndices[leg]!;
    const to = splitIndices[leg + 1]!;
    dists.push(polylineLengthM(coords, from, to));
  }

  const sumDist = dists.reduce((a, b) => a + b, 0) || 1;
  const totalMin = route.costSec / 60;

  return dists.map((d, leg) => {
    const labels = legLabel(leg, true);
    const destIdx = leg + 1;
    const hospitalId = waypoints[destIdx]?.hospitalId;
    const dest =
      hospitalId != null ? hospitalById.get(hospitalId) : undefined;
    return {
      index: leg,
      minutes: (d / sumDist) * totalMin,
      ...labels,
      toHospitalId: hospitalId,
      destinationName: dest?.name,
    };
  });
}

export function buildHospitalLookup(
  hospitals: HospitalPoint[],
): Map<string, HospitalPoint> {
  return new Map(hospitals.map((h) => [h.id, h]));
}
