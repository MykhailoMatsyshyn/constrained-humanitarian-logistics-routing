export type LightPreset = "dawn" | "day" | "dusk" | "night";
export type ColorTheme = "default" | "faded" | "monochrome";
export type InfraType = "hospital" | "hub";

export interface MapStyleDef {
  id: string;
  label: string;
  url: string;
  dark: boolean;
  preview: string;
  isStandard: boolean;
  hasVectorBuildings: boolean;
}

export type Coord = [number, number];
export type RouteAlgorithm = "dijkstra" | "astar" | "google";

/** VRP uses the same graph engine as A→B routing (not Google). */
export type VrpRoutingAlg = "dijkstra" | "astar";

export interface OsmMember {
  role: string;
  geometry?: Array<{ lon: string | number; lat: string | number }>;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type OsmElement = any;

export interface InfraPoint {
  id: string;
  lng: number;
  lat: number;
  type: InfraType;
  name: string;
  address?: string;
}

export interface RestrictionPoint {
  id: number;
  lng: number;
  lat: number;
  maxheight: number | null;
  maxweight: number | null;
  maxwidth: number | null;
  maxaxleload: number | null;
  name: string;
  isTunnel: boolean;
  isBridge: boolean;
  /** Way shape as [lng, lat] points (missing for nodes such as a barrier). */
  line?: [number, number][];
  /** OSM `highway=*` (a road piece). */
  highway?: string;
  /** OSM `railway=*` (a railway bridge that limits the road under it). */
  railway?: string;
  /** Road under a roof (`covered=yes`), works like a short tunnel. */
  isCovered?: boolean;
  /** Road width in metres: the `width` tag, or a guess from lanes / road class. */
  roadWidthM?: number;
}

export interface BridgeWay {
  id: number;
  segmentIds: number[];
  segments: Coord[][];
  center: Coord;
  length_m: number;
  tags: Record<string, string>;
}

export interface WeightWay {
  id: number;
  segmentIds: number[];
  segments: Coord[][];
  center: Coord;
  length_m: number;
  maxweight: number | null;
  maxaxleload: number | null;
  /** True only when every merged segment is `bridge:yes` (bridge deck, not mixed with roadway). */
  isBridge: boolean;
  tags: Record<string, string>;
}

/**
 * Ways from `WIDTH_LIMIT_WAYS_QUERY`. Width in metres: `maxwidth` (traffic limit)
 * or, if absent, `width` (carriageway) — see `parseWidthLimitWays`.
 */
export interface WidthLimitWay {
  id: number;
  segmentIds: number[];
  segments: Coord[][];
  center: Coord;
  length_m: number;
  maxwidth: number | null;
  /** Source of `maxwidth` value: maxwidth tag, width tag, or unknown. */
  widthMetersFrom: "maxwidth" | "width" | null;
  tags: Record<string, string>;
}

/** Ways from `HEIGHT_LIMIT_WAYS_QUERY` (fixed OSM way ids). */
export interface HeightLimitWay {
  id: number;
  segmentIds: number[];
  segments: Coord[][];
  center: Coord;
  length_m: number;
  maxheight: number | null;
  tags: Record<string, string>;
  /** `tunnel=yes` or `tunnel=building_passage` — rendered as tunnel in UI. */
  isTunnel: boolean;
}

export interface RouteInfo {
  algorithm: string;
  /** FastAPI `RouteResponse.source`: graph routing vs `rl` mock line. */
  response_source?: string;
  total_time_sec: number | null;
  total_dist_m: number | null;
  nodes_explored: number | null;
  elapsed_ms: number | null;
  google_alternatives?: Array<{
    label: string;
    duration_sec: number;
    distance_m: number;
    delay_sec: number;
  }>;
  google_traffic_segments?: Array<{
    speed: string;
    coordinates: Coord[];
  }>;
  /** TomTom constraints applied on Dijkstra/A* (backend `traffic_info`). */
  traffic_info?: {
    total_incidents?: number;
    blocked_edges?: number;
    penalty_edges?: number;
    flow_penalty_incidents?: number;
    fallback_penalty_incidents?: number;
  } | null;
  /** True when client asked for traffic but API returned no `traffic_info`. */
  traffic_unavailable?: boolean;
}

export type RouteStep = "idle" | "start-set" | "loading" | "done";

import type { AashtoVehicleType } from "@/lib/aashto";

/** Vehicle category (AASHTO, six types — aligned with backend VRP). */
export type VehicleCategory = AashtoVehicleType;
export { AASHTO_VEHICLE_TYPES } from "@/lib/aashto";

export interface VehicleParams {
  height: number;
  width: number;
  length: number;
  mass: number;
  tareMass?: number;
  payloadMass?: number;
  axleCount?: number;
  vehicleType?: VehicleCategory;
  /** Wheelbase, metres (all types). */
  wheelbase?: number;
  /** Articulated WB-40 / WB-50 only: front unit wheelbase, metres. */
  wheelbase_f?: number;
  /** Articulated WB-40 / WB-50 only: rear / trailer unit wheelbase, metres. */
  wheelbase_r?: number;
  /** Per-axle load (tonnes), used for maxaxleload checks. */
  axle_load_t?: number;
}

export interface LvivMapProps {
  darkMode: boolean;
  onReady?: () => void;
  algorithm: RouteAlgorithm;
  onAlgorithmChange?: (a: RouteAlgorithm) => void;
  vehicleParams: VehicleParams;
  onVehicleParamsChange?: (v: VehicleParams) => void;
  /** Map-layer restrictions for vehicle-panel analytics (width/height/weight ways). */
  onRestrictionsLoaded?: (
    r: Array<{
      maxheight: number | null;
      maxweight: number | null;
      maxwidth: number | null;
      maxaxleload?: number | null;
      isBridge: boolean;
      isTunnel: boolean;
    }>,
  ) => void;
  panelOpen?: boolean;
  onTogglePanel?: () => void;
  leftPanelOpen?: boolean;
  onToggleLeftPanel?: () => void;
  onOpenVehiclePanel?: () => void;
  selectedSavedRouteId?: string | null;
  selectedSavedVehicleId?: string | null;
  onSavedEntitiesChange?: (payload: {
    routes: SavedRouteSummary[];
    vehicles: SavedVehicleSummary[];
  }) => void;
  /** Registers save-current-vehicle handler for the add-vehicle panel. */
  onRegisterSaveVehicle?: (save: (name?: string) => string | undefined) => void;
}

export interface SavedRouteSummary {
  id: string;
  name: string;
  algorithm: RouteAlgorithm;
  createdAt: string;
}

export interface SavedVehicleSummary {
  id: string;
  name: string;
  createdAt: string;
  vehicleType: VehicleCategory;
}

/** VRP fleet vehicle — bound to a humanitarian hub. */
export type { VrpFleetVehicle } from "./vrpFleet";

export type FitStatus = "ok" | "warn" | "no";

export interface IncidentPopupData {
  lng: number;
  lat: number;
  iconCategory: number;
  magnitudeOfDelay: number;
  from: string;
  to: string;
  startTime: string;
  endTime: string | null;
  length: number;
}
