import { mergeVehicleParams } from "@/components/VehiclePanel";
import type { VehicleParams, VehicleCategory } from "./types";
import { LVIV_HUBS } from "./constants";

export type VrpFleetVehicle = {
  id: string;
  name: string;
  hubId: string;
  color: string;
  vehicle: VehicleParams;
  /** Catalog entry id — each catalog vehicle may appear only once in the fleet. */
  catalogId?: string;
};

export const VRP_FLEET_STORAGE_KEY = "bkr_vrp_fleet_v1";
/** Set when user cleared the fleet so auto-demo is not restored on refresh. */
export const VRP_DEMO_FLEET_SEEDED_KEY = "bkr_vrp_demo_fleet_seeded_v1";

/** Maximum vehicles assigned to a single humanitarian hub. */
export const MAX_VEHICLES_PER_HUB = 5;

export const VRP_FLEET_COLORS = [
  "#e67e22",
  "#9b59b6",
  "#16a085",
  "#d35400",
  "#3498db",
  "#e74c3c",
  "#1abc9c",
  "#f39c12",
  "#8e44ad",
  "#2ecc71",
  "#c0392b",
  "#2980b9",
  "#d4ac0d",
  "#5dade2",
  "#eb984e",
  "#48c9b0",
  "#af7ac5",
  "#58d68d",
  "#ec7063",
  "#5499c7",
] as const;

/**
 * VRP route line colors on the map (same palette family as single-route modes).
 * Dark theme uses neon variants aligned with Dijkstra / A* / Google alternatives.
 */
export const VRP_ROUTE_LINE_COLORS_DARK = [
  "#60a5fa",
  "#22d3ee",
  "#fbbf24",
  "#f97316",
] as const;

export const VRP_ROUTE_LINE_COLORS_LIGHT = [
  "#3b82f6",
  "#10b981",
  "#f59e0b",
  "#ea580c",
] as const;

export function vrpRouteLineColorForIndex(
  index: number,
  isDark: boolean,
): string {
  const palette = isDark
    ? VRP_ROUTE_LINE_COLORS_DARK
    : VRP_ROUTE_LINE_COLORS_LIGHT;
  return palette[index % palette.length]!;
}

export function createFleetVehicleId(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return `vrp-${crypto.randomUUID()}`;
  }
  return `vrp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function hubById(hubId: string) {
  return LVIV_HUBS.find((h) => h.id === hubId);
}

export function vehiclesAtHub(
  fleet: VrpFleetVehicle[],
  hubId: string,
): VrpFleetVehicle[] {
  return fleet.filter((v) => v.hubId === hubId);
}

export function hubVehicleCount(
  fleet: VrpFleetVehicle[],
  hubId: string,
  excludeVehicleId?: string,
): number {
  return vehiclesAtHub(fleet, hubId).filter((v) => v.id !== excludeVehicleId)
    .length;
}

export function hubHasFleetCapacity(
  fleet: VrpFleetVehicle[],
  hubId: string,
  excludeVehicleId?: string,
): boolean {
  return hubVehicleCount(fleet, hubId, excludeVehicleId) < MAX_VEHICLES_PER_HUB;
}

/** Hubs that still have at least one free vehicle slot. */
export function hubsWithAvailableSlots(fleet: VrpFleetVehicle[]) {
  return LVIV_HUBS.filter((h) => hubHasFleetCapacity(fleet, h.id));
}

/** @deprecated Use {@link hubsWithAvailableSlots}. */
export function freeHubs(fleet: VrpFleetVehicle[]) {
  return hubsWithAvailableSlots(fleet);
}

export function fleetCatalogIds(fleet: VrpFleetVehicle[]): Set<string> {
  return new Set(
    fleet
      .map((v) => v.catalogId)
      .filter((id): id is string => typeof id === "string" && id.length > 0),
  );
}

export function canAssignFleetToHub(
  fleet: VrpFleetVehicle[],
  hubId: string,
  catalogId?: string,
  excludeVehicleId?: string,
): boolean {
  if (!hubById(hubId)) return false;
  if (!hubHasFleetCapacity(fleet, hubId, excludeVehicleId)) return false;
  if (
    catalogId &&
    fleet.some((v) => v.catalogId === catalogId && v.id !== excludeVehicleId)
  ) {
    return false;
  }
  return true;
}

export function fleetHubCapacityLabel(
  count: number,
  _language: "en" | "uk",
): string {
  return `${count}/${MAX_VEHICLES_PER_HUB}`;
}

/** Normalize fleet after localStorage load: unique catalogId, max five vehicles per hub. */
export function normalizeFleetAssignments(
  fleet: VrpFleetVehicle[],
): VrpFleetVehicle[] {
  const seenCatalog = new Set<string>();
  const perHub = new Map<string, number>();
  const out: VrpFleetVehicle[] = [];
  for (const v of fleet) {
    if (!hubById(v.hubId)) continue;
    if (v.catalogId) {
      if (seenCatalog.has(v.catalogId)) continue;
      seenCatalog.add(v.catalogId);
    }
    const n = perHub.get(v.hubId) ?? 0;
    if (n >= MAX_VEHICLES_PER_HUB) continue;
    perHub.set(v.hubId, n + 1);
    out.push(v);
  }
  return out;
}

/** Default fleet marker offset from hub star (~35 m south-east). */
export function fleetMarkerLngLat(
  hubLng: number,
  hubLat: number,
): { lng: number; lat: number } {
  return { lng: hubLng + 0.00028, lat: hubLat - 0.00022 };
}

/** Spread multiple fleet markers at one hub on a small circle. */
export function fleetMarkerLngLatAtHub(
  hubLng: number,
  hubLat: number,
  indexAtHub: number,
  totalAtHub: number,
): { lng: number; lat: number } {
  const base = fleetMarkerLngLat(hubLng, hubLat);
  if (totalAtHub <= 1) return base;
  const angle = (indexAtHub / totalAtHub) * Math.PI * 2 - Math.PI / 2;
  const radius = 0.00032;
  return {
    lng: base.lng + radius * Math.cos(angle),
    lat: base.lat + radius * Math.sin(angle),
  };
}

function demoVehicle(
  type: VehicleCategory,
  dims: Partial<VehicleParams>,
): VehicleParams {
  return mergeVehicleParams({ vehicleType: type, ...dims });
}

/** Demo fleet: SU×2, CITY-BUS, P — one vehicle per hub. */
export function buildDemoFleet(): VrpFleetVehicle[] {
  const specs: Array<{
    hubId: string;
    nameUk: string;
    nameEn: string;
    vehicle: VehicleParams;
  }> = [
    {
      hubId: "hub-1",
      nameUk: "Вантажівка 1",
      nameEn: "Truck 1",
      vehicle: demoVehicle("SU", {
        height: 4.11,
        width: 2.44,
        length: 9.14,
        tareMass: 12,
        payloadMass: 3,
        axleCount: 3,
        wheelbase: 6.1,
        axle_load_t: 6,
      }),
    },
    {
      hubId: "hub-2",
      nameUk: "Вантажівка 2",
      nameEn: "Truck 2",
      vehicle: demoVehicle("SU", {
        height: 4.11,
        width: 2.44,
        length: 9.14,
        tareMass: 12,
        payloadMass: 3,
        axleCount: 3,
        wheelbase: 6.1,
        axle_load_t: 6,
      }),
    },
    {
      hubId: "hub-3",
      nameUk: "Автобус",
      nameEn: "City bus",
      vehicle: demoVehicle("CITY-BUS", {
        height: 3.2,
        width: 2.59,
        length: 12.19,
        tareMass: 14,
        payloadMass: 4,
        axleCount: 3,
        wheelbase: 7.62,
        axle_load_t: 7,
      }),
    },
    {
      hubId: "hub-4",
      nameUk: "Легковик",
      nameEn: "Passenger car",
      vehicle: demoVehicle("P", {
        height: 1.3,
        width: 2.13,
        length: 5.79,
        tareMass: 1.5,
        payloadMass: 0.5,
        axleCount: 2,
        wheelbase: 3.35,
        axle_load_t: 1,
      }),
    },
  ];

  return specs.map((s, i) => ({
    id: createFleetVehicleId(),
    name: s.nameUk,
    hubId: s.hubId,
    color: VRP_FLEET_COLORS[i % VRP_FLEET_COLORS.length],
    vehicle: s.vehicle,
  }));
}

export function fleetVehicleSummary(
  v: VehicleParams,
  language: "en" | "uk",
): string {
  const type = v.vehicleType ?? "P";
  const dims = `${v.length}×${v.width}×${v.height} m`;
  return language === "en"
    ? `${type} · ${dims} · ${v.mass} t`
    : `${type} · ${dims} · ${v.mass} т`;
}

export function parseStoredFleet(raw: string | null): VrpFleetVehicle[] {
  if (!raw) return [];
  try {
    const data = JSON.parse(raw) as unknown;
    if (!Array.isArray(data)) return [];
    const hubIds = new Set(LVIV_HUBS.map((h) => h.id));
    const rawRows: VrpFleetVehicle[] = [];
    for (const item of data) {
      if (!item || typeof item !== "object") continue;
      const row = item as Record<string, unknown>;
      const hubId = String(row.hubId ?? "");
      const id = String(row.id ?? "");
      if (!id || !hubIds.has(hubId)) continue;
      const catalogId =
        typeof row.catalogId === "string" && row.catalogId.length > 0
          ? row.catalogId
          : undefined;
      rawRows.push({
        id,
        name: String(row.name ?? "Vehicle"),
        hubId,
        catalogId,
        color:
          typeof row.color === "string"
            ? row.color
            : VRP_FLEET_COLORS[rawRows.length % VRP_FLEET_COLORS.length],
        vehicle: mergeVehicleParams(
          row.vehicle as Partial<VehicleParams> | undefined,
        ),
      });
    }
    return normalizeFleetAssignments(rawRows);
  } catch {
    return [];
  }
}

export function createFleetVehicle(
  hubId: string,
  vehicle: VehicleParams,
  fleet: VrpFleetVehicle[],
  opts?: { name?: string; catalogId?: string },
): VrpFleetVehicle {
  const hub = hubById(hubId);
  const index = fleet.length;
  return {
    id: createFleetVehicleId(),
    name:
      opts?.name ??
      (hub
        ? `${hub.name.split("«")[0].trim().slice(0, 24)}`
        : `ТЗ ${index + 1}`),
    hubId,
    catalogId: opts?.catalogId,
    color: VRP_FLEET_COLORS[index % VRP_FLEET_COLORS.length],
    vehicle: mergeVehicleParams(vehicle),
  };
}
