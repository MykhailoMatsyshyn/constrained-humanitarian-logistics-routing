/**
 * Internal types used within LvivMap and its hooks.
 * Not exported from the public LvivMap API.
 */

import type {
  AcoParams,
  GaInitMode,
  HybridParams,
  MmasParams,
  VrpSolver,
} from "@/lib/api/vrp";
import type { RouteAlgorithm, RouteInfo, VehicleParams } from "./types";
import type { VrpFleetVehicle } from "./vrpFleet";

export type SavedRouteItem = {
  id: string;
  name: string;
  createdAt: string;
  algorithm: RouteAlgorithm;
  start: [number, number];
  end: [number, number];
  geometry: { type: "LineString"; coordinates: [number, number][] } | null;
  info: RouteInfo | null;
  vehicle: VehicleParams;
};

export type SavedVehicleConfig = {
  id: string;
  name: string;
  createdAt: string;
  vehicle: VehicleParams;
};

export type SavedVrpRunRoute = {
  fleetId: string;
  color: string;
  coordinates: [number, number][];
  costSec: number;
  stops: number;
  hospitalIds: string[];
};

export type SavedVrpRun = {
  id: string;
  name: string;
  createdAt: string;
  solver: VrpSolver;
  routingAlg: "dijkstra" | "astar";
  gaInitMode: GaInitMode;
  acoParams: Partial<AcoParams>;
  mmasParams: Partial<MmasParams>;
  hybridParams: Partial<HybridParams>;
  totalCostSec: number;
  hospitalsCovered: number;
  hospitalsTotal: number;
  uncoveredCount: number;
  elapsedMs: number;
  routes: SavedVrpRunRoute[];
  summary: string;
};

export type SavedVrpFleet = {
  id: string;
  name: string;
  createdAt: string;
  fleet: VrpFleetVehicle[];
  runs: SavedVrpRun[];
};
