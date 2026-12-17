"use client";

import { useRef, useState, useEffect, useMemo, useCallback } from "react";
import MapboxMap, {
  Source,
  Layer,
  Marker,
  Popup,
  type MapRef,
  type MapMouseEvent,
} from "react-map-gl/mapbox";
import * as turf from "@turf/turf";
import type { Feature, Point, Polygon, FeatureCollection } from "geojson";
import "mapbox-gl/dist/mapbox-gl.css";

import { useLanguage } from "@/components/LanguageProvider";
import {
  MapControlSidebar,
  SIDEBAR_EDGE_INSET,
  SIDEBAR_PANEL_MAX_PX,
  SIDEBAR_MOTION_EASE,
  SIDEBAR_MOTION_MS,
  corridorInset,
  floatingCatalogRight,
  SIDEBAR_TOP,
} from "@/components/SidebarPanelToggle";
import { mergeVehicleParams } from "@/components/VehiclePanel";
import { VehicleTypeIcon } from "@/components/VehicleTypeIcon";
import { t as garageT } from "@/components/vehicleGarageCopy";
import { normalizeVehicleType } from "@/lib/aashto";
import { buildAnalyticsRestrictionsFromMapLayers } from "@/lib/mapRestrictionAnalytics";
import { solveVrpStream } from "@/lib/api/vrp";
import type {
  AcoParams,
  GaInitMode,
  HybridParams,
  MmasParams,
  VrpSolver,
} from "@/lib/api/vrp";
import {
  API_BASE,
  DISABLE_TOMTOM_TRAFFIC_UI,
  DISABLE_TURN_GEOMETRY_MAP_UI,
  LVIV_BOUNDS,
  LVIV_CENTER,
  LVIV_HUBS,
  LVIV_TRAFFIC_BBOX,
  MAPBOX_TOKEN,
  ROAD_PRIORITY_LAYERS,
  TOMTOM_API_KEY,
  TOMTOM_COLOR_EXPR,
  TOMTOM_ICON_CATEGORIES,
  TRAFFIC_REFRESH_MS,
  tomtomCategoryLabel,
} from "./constants";
import { MAP_STYLES } from "./map-styles";
import {
  BOUNDARY_QUERY,
  BRIDGES_QUERY,
  HEIGHT_LIMIT_WAYS_QUERY,
  INFRA_HOSPITALS_QUERY,
  LAYERS_QUERY,
  TRAFFIC_SIGNALS_QUERY,
  WEIGHT_WAYS_QUERY,
  WIDTH_LIMIT_WAYS_QUERY,
} from "./queries";
import { fetchOverpassCached } from "./overpass";
import {
  applyFog,
  buildBoundaryRing,
  effectiveBridgeWeight,
  getTimePreset,
  parseBridges,
  parseHeightLimitWays,
  parseWeightWays,
  parseWidthLimitWays,
  partitionWidthHeightMarkers,
  shouldHideBridgeMapMarkerInFavorOfWeightWays,
  splitBridgeSegmentsByConnectivity,
  weightColorByTons,
  weightWayColor,
} from "./helpers";
import type {
  BridgeWay,
  ColorTheme,
  Coord,
  HeightLimitWay,
  InfraPoint,
  InfraType,
  LightPreset,
  LvivMapProps,
  OsmElement,
  RestrictionPoint,
  RouteAlgorithm,
  RouteInfo,
  RouteStep,
  SavedRouteSummary,
  SavedVehicleSummary,
  VehicleParams,
  WeightWay,
  WidthLimitWay,
} from "./types";

import { Button3D, MapStyleSettings } from "./components/StyleSwitcher";
import { RoutePanel } from "./components/RoutePanel";
import {
  RouteDriveButton,
  RouteDriveControls,
  RouteDriveLayers,
  useRouteDrive,
} from "./components/RouteDrive";
import {
  DriveBlockerAlert,
  RouteBaselineLayer,
  RouteBlockersLayer,
  hitsRouteBlocker,
} from "./components/RouteBlockers";
import type { RouteDetour } from "./components/RouteBlockers";
import { divergentParts, explainDetour, nextBlockerAhead } from "./routeBlockers";
import { buildRestrictionPlaces } from "./restrictionPlaces";
import { IncidentPopupContent } from "./components/IncidentPopup";
import { BridgeCenterMarker, BridgePopupContent } from "./components/Bridge";
import { InfraMarker, InfraPopupContent } from "./components/Infra";
import { hubMarkerSize } from "./components/infraMarkerTheme";
import { VrpFleetSetupSection } from "./components/VrpFleetSetupSection";
import { VrpSolvingOverlay } from "./components/VrpSolvingOverlay";
import { VrpResultPanel } from "./components/VrpResultPanel";
import { VrpAlgorithmsComparison } from "./components/VrpAlgorithmsComparison";
import {
  formatVrpRunLabel,
  formatVrpRunTag,
  formatVrpSolverLabel,
} from "./vrpRunLabels";
import { MapRouteLineSource } from "./components/MapRouteLineSource";
import {
  WeightBadgeMarker,
  WeightWayCenterMarker,
  WeightWayPopupContent,
} from "./components/WeightWay";
import { ButtonTurnRestrictions } from "./components/Buttons";
import { SidebarInfraSection } from "./components/SidebarInfraSection";
import { buildInfraPoints, filterInfraToLviv } from "./parseInfra";
import {
  VRP_DEMO_FLEET_SEEDED_KEY,
  VRP_FLEET_STORAGE_KEY,
  buildDemoFleet,
  canAssignFleetToHub,
  createFleetVehicle,
  hubById,
  hubHasFleetCapacity,
  vehiclesAtHub,
  parseStoredFleet,
  normalizeFleetAssignments,
  type VrpFleetVehicle,
} from "./vrpFleet";
import { SidebarMapLayerGroups } from "./components/SidebarMapLayerGroups";
import { SidebarTaskSection } from "./components/SidebarTaskSection";
import { taskSectionSubheadingClass } from "./components/sidebarLayerUi";
import {
  HeightLimitCenterMarker,
  HeightLimitPopupContent,
} from "./components/HeightLimitWay";
import {
  WidthLimitCenterMarker,
  WidthLimitPopupContent,
} from "./components/WidthLimitWay";

// Extracted hooks
import { useMapStyle } from "./hooks/useMapStyle";
import { useOsmData } from "./hooks/useOsmData";
import { useSavedRoutes } from "./hooks/useSavedRoutes";
import { useSavedVehicles } from "./hooks/useSavedVehicles";
import { useSavedVrpFleets } from "./hooks/useSavedVrpFleets";
import { useVrpFleet } from "./hooks/useVrpFleet";
import { useTraffic, useTrafficRefresh } from "./hooks/useTraffic";
import { useTurnGeometry } from "./hooks/useTurnGeometry";
import { useTrafficSignals } from "./hooks/useTrafficSignals";
import { useRoute } from "./hooks/useRoute";

// Internal types (not part of the public LvivMap API)
import type {
  SavedRouteItem,
  SavedVehicleConfig,
  SavedVrpRun,
  SavedVrpFleet,
} from "./localTypes";

// ─── Coordinate-comparison utilities ─────────────────────────────────────────

const ROUTE_COMPARE_EPSILON = 1e-6;

function isSameCoord(
  a: [number, number],
  b: [number, number],
  eps = ROUTE_COMPARE_EPSILON,
): boolean {
  return Math.abs(a[0] - b[0]) <= eps && Math.abs(a[1] - b[1]) <= eps;
}

function isSameGeometry(
  a: [number, number][],
  b: [number, number][],
  eps = ROUTE_COMPARE_EPSILON,
): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (!isSameCoord(a[i]!, b[i]!, eps)) return false;
  }
  return true;
}

// ─── VRP infra fade constants ─────────────────────────────────────────────────

/** Fade hub/hospital markers when the VRP section expands or collapses. */
const VRP_MAP_INFRA_FADE_IN_MS = 780;
const VRP_MAP_INFRA_FADE_OUT_MS = 420;
const VRP_MAP_INFRA_FADE_IN_DELAY_MS = 160;

const VRP_MAP_INFRA_TYPES: InfraType[] = ["hub", "hospital"];

function isVrpMapInfraType(type: InfraType): boolean {
  return type === "hub" || type === "hospital";
}

// ─── Component ────────────────────────────────────────────────────────────────

export function LvivMap({
  darkMode,
  onReady,
  algorithm,
  onAlgorithmChange,
  vehicleParams,
  onVehicleParamsChange,
  onRestrictionsLoaded,
  panelOpen = true,
  onTogglePanel,
  leftPanelOpen = false,
  onToggleLeftPanel,
  onOpenVehiclePanel,
  selectedSavedRouteId,
  selectedSavedVehicleId,
  onSavedEntitiesChange,
  onRegisterSaveVehicle,
}: LvivMapProps) {
  const { language } = useLanguage();
  const mapRef = useRef<MapRef>(null);
  /** Delay hiding turn popup after leaving the circle (allows hovering the Popup). */
  const turningHazardsPopupLeaveTimer = useRef<ReturnType<
    typeof setTimeout
  > | null>(null);
  const turningHazardZoomPrevRef = useRef(12);
  const vrpInfraDriveRef = useRef(false);
  const savedRoutesCarouselRef = useRef<HTMLDivElement | null>(null);
  const vrpSolveAbortRef = useRef<AbortController | null>(null);
  const onSavedEntitiesChangeRef = useRef(onSavedEntitiesChange);
  onSavedEntitiesChangeRef.current = onSavedEntitiesChange;
  const lastSavedEntitiesJsonRef = useRef<string>("");

  // ─── Map style ─────────────────────────────────────────────────────────────

  const {
    pickedStyleId,
    setPickedStyleId,
    is3D,
    setIs3D,
    set3DKeepCamera,
    lightPreset,
    setLightPreset,
    colorTheme,
    setColorTheme,
    styleReady,
    activeStyle,
    isStandard,
    isDark,
    handleMapLoad,
  } = useMapStyle({ darkMode, mapRef });

  // ─── OSM data ──────────────────────────────────────────────────────────────

  const {
    boundaryRing,
    restrictions,
    bridges,
    weightWays,
    widthLimitWays,
    heightLimitWays,
    infraPoints,
  } = useOsmData({ onReady });

  const analyticsRestrictions = useMemo(
    () =>
      buildAnalyticsRestrictionsFromMapLayers(
        widthLimitWays,
        heightLimitWays,
        weightWays,
        bridges,
      ),
    [widthLimitWays, heightLimitWays, weightWays, bridges],
  );

  useEffect(() => {
    onRestrictionsLoaded?.(analyticsRestrictions);
  }, [analyticsRestrictions, onRestrictionsLoaded]);

  // ─── Persistence hooks ─────────────────────────────────────────────────────

  const { savedRoutes, setSavedRoutes, savedRoutesHydrated } = useSavedRoutes();
  const {
    savedVehicleConfigs,
    setSavedVehicleConfigs,
    savedVehicleConfigsHydrated,
  } = useSavedVehicles();
  const { savedVrpFleets, setSavedVrpFleets, savedVrpFleetsHydrated } =
    useSavedVrpFleets();
  const { vrpFleet, setVrpFleet, vrpFleetHydrated, demoFleetAutoLoaded } =
    useVrpFleet();

  // ─── Traffic ───────────────────────────────────────────────────────────────

  const {
    trafficData,
    trafficLoading,
    lastUpdated,
    trafficEnabled,
    setTrafficEnabled,
    fetchTraffic,
  } = useTraffic();

  // ─── Vehicle request key (stable route-refetch identity) ───────────────────

  /** Stable for route useEffect — avoids refetch loops if `vehicleParams` identity changes without field changes. */
  const [routeUseTraffic, setRouteUseTraffic] = useState(false);

  const routeVehicleRequestKey = useMemo(
    () =>
      [
        vehicleParams.height,
        vehicleParams.width,
        vehicleParams.length,
        vehicleParams.mass,
        vehicleParams.tareMass ?? 0,
        vehicleParams.payloadMass ?? 0,
        vehicleParams.axleCount ?? 0,
        vehicleParams.vehicleType ?? "",
        vehicleParams.wheelbase ?? 0,
        vehicleParams.wheelbase_f ?? 0,
        vehicleParams.wheelbase_r ?? 0,
        vehicleParams.axle_load_t ?? 0,
        routeUseTraffic ? "traffic" : "no-traffic",
        boundaryRing?.length ?? 0,
        algorithm,
      ].join("|"),
    [
      vehicleParams.height,
      vehicleParams.width,
      vehicleParams.length,
      vehicleParams.mass,
      vehicleParams.tareMass,
      vehicleParams.payloadMass,
      vehicleParams.axleCount,
      vehicleParams.vehicleType,
      vehicleParams.wheelbase,
      vehicleParams.wheelbase_f,
      vehicleParams.wheelbase_r,
      vehicleParams.axle_load_t,
      routeUseTraffic,
      boundaryRing,
      algorithm,
    ],
  );

  /** Turn-geometry control is always enabled; type P simply yields few failure points. */
  const turnGeometryVehicleReady = vehicleParams.vehicleType != null;

  const graphRouteUsesTraffic =
    !DISABLE_TOMTOM_TRAFFIC_UI &&
    routeUseTraffic &&
    (algorithm === "dijkstra" || algorithm === "astar");

  const routeVehicleBody = useMemo(() => {
    const vt = vehicleParams.vehicleType ?? "P";
    const base = {
      height: vehicleParams.height,
      width: vehicleParams.width,
      weight: vehicleParams.mass,
      weight_t: vehicleParams.mass,
      length: vehicleParams.length,
      axleCount: vehicleParams.axleCount ?? 2,
      vehicle_type: vt,
      vehicleType: vt,
      wheelbase_m: vehicleParams.wheelbase ?? 0,
      wheelbase_f_m: vehicleParams.wheelbase_f ?? 0,
      wheelbase_r_m: vehicleParams.wheelbase_r ?? 0,
      axle_load_t: vehicleParams.axle_load_t ?? 0,
      vehicle_weight_t: vehicleParams.tareMass ?? 0,
      cargo_weight_t: vehicleParams.payloadMass ?? 0,
      use_signals: true,
      use_priority: true,
    };
    if (!graphRouteUsesTraffic) return base;
    return {
      ...base,
      use_traffic: true,
      traffic_bbox: LVIV_TRAFFIC_BBOX,
      ...(boundaryRing && boundaryRing.length >= 3
        ? { traffic_boundary_coords: boundaryRing }
        : {}),
    };
  }, [routeVehicleRequestKey, graphRouteUsesTraffic, boundaryRing]);

  useEffect(() => {
    setTrafficEnabled(graphRouteUsesTraffic);
  }, [graphRouteUsesTraffic, setTrafficEnabled]);

  // ─── Layer-visibility toggles ──────────────────────────────────────────────

  const [mapZoom, setMapZoom] = useState(12);
  const showBridges = false;
  const [bridgePopup, setBridgePopup] = useState<BridgeWay | null>(null);
  const [showWeightWays, setShowWeightWays] = useState(false);
  const [weightWayPopup, setWeightWayPopup] = useState<WeightWay | null>(null);
  const [showWidthLimitWays, setShowWidthLimitWays] = useState(false);
  const [widthLimitPopup, setWidthLimitPopup] = useState<WidthLimitWay | null>(
    null,
  );
  const [showHeightLimitWays, setShowHeightLimitWays] = useState(false);
  const [heightLimitPopup, setHeightLimitPopup] =
    useState<HeightLimitWay | null>(null);
  const [showTurningHazards, setShowTurningHazards] = useState(false);
  const [showTurnRestrictions, setShowTurnRestrictions] = useState(false);
  const [showTrafficSignals, setShowTrafficSignals] = useState(false);
  const [infraFilter, setInfraFilter] = useState<Set<InfraType>>(new Set());
  const [showRoadPriority, setShowRoadPriority] = useState(false);
  const [infraPopup, setInfraPopup] = useState<InfraPoint | null>(null);

  const [turningHazardPopup, setTurningHazardPopup] = useState<{
    lng: number;
    lat: number;
    R_min: number;
    R_needed: number;
    R_min_source: string;
  } | null>(null);
  const [turnRestrictionPopup, setTurnRestrictionPopup] = useState<{
    lng: number;
    lat: number;
    pdr_type: string;
    label: string;
    fromWayGeometry: [number, number][] | null;
    toWayGeometry: [number, number][] | null;
  } | null>(null);

  const [incidentPopup, setIncidentPopup] = useState<{
    lng: number;
    lat: number;
    iconCategory: number;
    magnitudeOfDelay: number;
    from: string;
    to: string;
    startTime: string;
    endTime: string | null;
    length: number;
  } | null>(null);

  // ─── Turn geometry ─────────────────────────────────────────────────────────

  const {
    turnPdrGeoJSON,
    turnGeometryGeoJSON,
    turnGeometryLoading,
    fetchTurnGeometryForViewport,
  } = useTurnGeometry({
    routeVehicleBody,
    turnGeometryVehicleReady,
    showTurningHazards,
    routeVehicleRequestKey,
  });

  useEffect(() => {
    if (turnGeometryVehicleReady) return;
    if (!showTurningHazards) return;
    setShowTurningHazards(false);
  }, [turnGeometryVehicleReady, showTurningHazards]);

  // ─── Traffic signals ───────────────────────────────────────────────────────

  const { trafficSignalsGeoJSON, trafficSignalsLoading } = useTrafficSignals({
    showTrafficSignals,
    boundaryRing,
  });

  // ─── Traffic refresh ───────────────────────────────────────────────────────

  useTrafficRefresh({ boundaryRing, trafficEnabled, fetchTraffic });

  // ─── Route ─────────────────────────────────────────────────────────────────

  const {
    routeStart,
    setRouteStart,
    routeEnd,
    setRouteEnd,
    isRoutePicking,
    setIsRoutePicking,
    routeGeoJSON,
    setRouteGeoJSON,
    googleTrafficGeoJSON,
    setGoogleTrafficGeoJSON,
    googleAltRoutesGeoJSON,
    setGoogleAltRoutesGeoJSON,
    googleAltBadges,
    setGoogleAltBadges,
    routeBaseline,
    routeBaselinePending,
    routeInfo,
    setRouteInfo,
    routeStep,
    setRouteStep,
    routeWarnings,
    setRouteWarnings,
    showSaveBeforeNewRouteModal,
    setShowSaveBeforeNewRouteModal,
    showSaveBeforeClearRouteModal,
    setShowSaveBeforeClearRouteModal,
    saveRouteNameDraft,
    setSaveRouteNameDraft,
    routeSavedToHistory,
    setRouteSavedToHistory,
    skipRouteRefetchRef,
    clearRoute,
    makeDefaultRouteName,
    hasCurrentRoute,
  } = useRoute({
    algorithm,
    routeVehicleBody,
    routeVehicleRequestKey,
    restrictions,
    language,
  });

  // ─── Panel state ───────────────────────────────────────────────────────────

  const [pathTaskSectionOpen, setPathTaskSectionOpen] = useState(false);
  const [vrpTaskSectionOpen, setVrpTaskSectionOpen] = useState(false);
  const [taskSwitchPrompt, setTaskSwitchPrompt] = useState<
    "route-to-vrp" | "vrp-to-route" | null
  >(null);
  const [taskSwitchNameDraft, setTaskSwitchNameDraft] = useState("");

  const [vrpMapInfraMounted, setVrpMapInfraMounted] = useState(false);
  const [vrpMapInfraVisible, setVrpMapInfraVisible] = useState(false);
  const [vrpFleetCatalogVehicleId, setVrpFleetCatalogVehicleId] = useState("");
  const [pathTaskVehicleId, setPathTaskVehicleId] = useState<string>("");
  const [pathStartDraft, setPathStartDraft] = useState("");
  const [pathEndDraft, setPathEndDraft] = useState("");
  const [pathCoordError, setPathCoordError] = useState<string | null>(null);
  const [pathActionHint, setPathActionHint] = useState<
    "start_set" | "start_copy" | "end_set" | "end_copy" | null
  >(null);
  const [savedRoutesPanelOpen, setSavedRoutesPanelOpen] = useState(false);
  const [savedVehiclesPanelOpen, setSavedVehiclesPanelOpen] = useState(false);
  const [savedVrpFleetsPanelOpen, setSavedVrpFleetsPanelOpen] = useState(false);
  const [vrpAnalyticsPanelOpen, setVrpAnalyticsPanelOpen] = useState(false);
  const [vrpAnalyticsPanelExpanded, setVrpAnalyticsPanelExpanded] =
    useState(false);
  const [vrpAnalyticsFleetId, setVrpAnalyticsFleetId] = useState<string | null>(
    null,
  );
  const [savedVehicleSearch, setSavedVehicleSearch] = useState("");
  const [savedVrpFleetSearch, setSavedVrpFleetSearch] = useState("");
  const [savedRouteSearch, setSavedRouteSearch] = useState("");
  const [editingSavedRouteId, setEditingSavedRouteId] = useState<string | null>(
    null,
  );
  const [editingSavedRouteNameDraft, setEditingSavedRouteNameDraft] =
    useState("");
  const [saveVehicleNameDraft, setSaveVehicleNameDraft] = useState("");
  const [editingVehiclePresetId, setEditingVehiclePresetId] = useState<
    string | null
  >(null);
  const [editingVehiclePresetNameDraft, setEditingVehiclePresetNameDraft] =
    useState("");

  // ─── VRP fleet state ───────────────────────────────────────────────────────

  const [selectedFleetId, setSelectedFleetId] = useState<string | null>(null);
  const [hubPickVehicleId, setHubPickVehicleId] = useState<string | null>(null);
  const [vrpRoutes, setVrpRoutes] = useState<
    Array<{
      fleetId: string;
      color: string;
      coordinates: [number, number][];
      costSec: number;
      stops: number;
      hospitalIds: string[];
    }>
  >([]);
  const [vrpSolving, setVrpSolving] = useState(false);
  const [vrpSolveProgress, setVrpSolveProgress] = useState<{
    covered: number;
    total: number;
    mode: "hospitals" | "generations" | "2opt";
    bestCostSec?: number;
    phaseLabel?: string;
  } | null>(null);
  const [vrpError, setVrpError] = useState<string | null>(null);
  const [vrpSummary, setVrpSummary] = useState<string | null>(null);
  const [vrpResultInfo, setVrpResultInfo] = useState<{
    solverLabel: string;
    routingAlg: "dijkstra" | "astar";
    hospitalsCovered: number;
    hospitalsTotal: number;
    totalCostSec: number;
    elapsedMs: number;
    uncoveredCount: number;
  } | null>(null);
  const [vrpLastSolvedRunDraft, setVrpLastSolvedRunDraft] = useState<Omit<
    SavedVrpRun,
    "id" | "name" | "createdAt"
  > | null>(null);
  const [vrpSolver, setVrpSolver] = useState<VrpSolver>("greedy");
  const [vrpGaInitMode, setVrpGaInitMode] = useState<GaInitMode>("seeded");
  const [vrpAcoParams, setVrpAcoParams] = useState<Partial<AcoParams>>({
    nAnts: 20,
    nIterations: 100,
  });
  const [vrpMmasParams, setVrpMmasParams] = useState<Partial<MmasParams>>({
    nAnts: 20,
    nIterations: 100,
    stagnationLimit: 15,
  });
  const [vrpHybridParams, setVrpHybridParams] = useState<Partial<HybridParams>>(
    {
      phase1Iterations: 50,
      phase1Ants: 20,
      nGenerations: 200,
    },
  );
  const [selectedSavedVrpFleetId, setSelectedSavedVrpFleetId] =
    useState<string>("__demo__");
  const [vrpFleetSavedToHistory, setVrpFleetSavedToHistory] = useState(false);
  const [vrpRunSavedToHistory, setVrpRunSavedToHistory] = useState(false);

  const [vrpRoutingAlg, setVrpRoutingAlg] = useState<"dijkstra" | "astar">(
    algorithm === "astar" ? "astar" : "dijkstra",
  );

  // Sync VRP routing alg when the header algorithm changes (but not for google).
  useEffect(() => {
    if (algorithm === "astar") setVrpRoutingAlg("astar");
    else if (algorithm === "dijkstra") setVrpRoutingAlg("dijkstra");
    // google → keep previous vrpRoutingAlg value
  }, [algorithm]);

  // ─── Fleet/route sync ──────────────────────────────────────────────────────

  useEffect(() => {
    if (selectedFleetId && !vrpFleet.some((v) => v.id === selectedFleetId)) {
      setSelectedFleetId(null);
    }
  }, [selectedFleetId, vrpFleet]);

  useEffect(() => {
    if (hubPickVehicleId && !vrpFleet.some((v) => v.id === hubPickVehicleId)) {
      setHubPickVehicleId(null);
    }
  }, [hubPickVehicleId, vrpFleet]);

  // ─── Turning hazards popup effects ────────────────────────────────────────

  useEffect(() => {
    if (!showTurningHazards && !showTurnRestrictions) {
      if (turningHazardsPopupLeaveTimer.current) {
        clearTimeout(turningHazardsPopupLeaveTimer.current);
        turningHazardsPopupLeaveTimer.current = null;
      }
      setTurningHazardPopup(null);
      setTurnRestrictionPopup(null);
      const map = mapRef.current?.getMap();
      try {
        if (map) map.getCanvas().style.cursor = "";
      } catch {
        /* empty */
      }
    }
  }, [showTurningHazards, showTurnRestrictions]);

  useEffect(() => {
    return () => {
      if (turningHazardsPopupLeaveTimer.current) {
        clearTimeout(turningHazardsPopupLeaveTimer.current);
      }
    };
  }, []);

  useEffect(() => {
    const prev = turningHazardZoomPrevRef.current;
    turningHazardZoomPrevRef.current = mapZoom;
    if (!showTurningHazards && !showTurnRestrictions) return;
    const TURNING_HOVER_MIN_ZOOM_LOCAL = 14;
    if (
      prev >= TURNING_HOVER_MIN_ZOOM_LOCAL &&
      mapZoom < TURNING_HOVER_MIN_ZOOM_LOCAL
    ) {
      if (turningHazardsPopupLeaveTimer.current) {
        clearTimeout(turningHazardsPopupLeaveTimer.current);
        turningHazardsPopupLeaveTimer.current = null;
      }
      setTurningHazardPopup(null);
      setTurnRestrictionPopup(null);
    }
  }, [mapZoom, showTurningHazards, showTurnRestrictions]);

  // ─── Map event handlers ────────────────────────────────────────────────────

  const TURNING_POPUP_LEAVE_MS = 280;
  const TURNING_HOVER_MIN_ZOOM = 14;

  const handleMapClick = useCallback(
    (e: MapMouseEvent) => {
      if (turningHazardsPopupLeaveTimer.current) {
        clearTimeout(turningHazardsPopupLeaveTimer.current);
        turningHazardsPopupLeaveTimer.current = null;
      }
      const map = mapRef.current?.getMap();
      // Route blocker signs / gates handle their own clicks.
      if (hitsRouteBlocker(map, e.point)) return;
      const incidentLayers = ["traffic-points", "traffic-lines"];
      const existingLayers = incidentLayers.filter((id) => {
        try {
          return !!map?.getLayer(id);
        } catch {
          return false;
        }
      });
      const features = existingLayers.length
        ? map?.queryRenderedFeatures(e.point, { layers: existingLayers })
        : [];
      if (features && features.length > 0) {
        const f = features[0];
        const p = f.properties ?? {};
        setTurningHazardPopup(null);
        setTurnRestrictionPopup(null);
        setIncidentPopup({
          lng: e.lngLat.lng,
          lat: e.lngLat.lat,
          iconCategory: p.iconCategory ?? 0,
          magnitudeOfDelay: p.magnitudeOfDelay ?? 0,
          from: p.from ?? "",
          to: p.to ?? "",
          startTime: p.startTime ?? "",
          endTime: p.endTime ?? null,
          length: p.length ?? 0,
        });
        return;
      }
      setIncidentPopup(null);
      setInfraPopup(null);

      const turnPickLayers = [
        ...(showTurnRestrictions ? ["turn-pdr-circles"] : []),
        ...(showTurningHazards
          ? ["turn-geometry-circles", "turn-geometry-clusters"]
          : []),
      ].filter((id) => {
        try {
          return !!map?.getLayer(id);
        } catch {
          return false;
        }
      });
      if (turnPickLayers.length) {
        const thFeatures = map?.queryRenderedFeatures(e.point, {
          layers: turnPickLayers,
        });
        if (thFeatures && thFeatures.length > 0) {
          if (turningHazardsPopupLeaveTimer.current) {
            clearTimeout(turningHazardsPopupLeaveTimer.current);
            turningHazardsPopupLeaveTimer.current = null;
          }
          const f = thFeatures[0];
          const p = f.properties as {
            kind?: string;
            pdr_type?: string;
            R_min?: number | string;
            R_needed?: number | string;
            R_min_source?: string;
            point_count?: number;
          };
          if (p.point_count != null) {
            setTurningHazardPopup(null);
            setTurnRestrictionPopup(null);
            setWeightWayPopup(null);
            setWidthLimitPopup(null);
            setHeightLimitPopup(null);
            setBridgePopup(null);
            setInfraPopup(null);
            return;
          }
          const geom = f.geometry;
          const pt: [number, number] =
            geom && geom.type === "Point" && "coordinates" in geom
              ? (() => {
                  const c = (geom as Point).coordinates;
                  return [c[0], c[1]] as [number, number];
                })()
              : [e.lngLat.lng, e.lngLat.lat];
          if (p.kind === "pdr") {
            const ptText = String(p.pdr_type ?? "").trim();
            setTurnRestrictionPopup({
              lng: pt[0],
              lat: pt[1],
              pdr_type: ptText,
              label:
                ptText || (language === "en" ? "PDR / rules" : "ПДР / правила"),
              fromWayGeometry: null,
              toWayGeometry: null,
            });
            setTurningHazardPopup(null);
          } else {
            setTurningHazardPopup({
              lng: pt[0],
              lat: pt[1],
              R_min: Number(p.R_min ?? 0),
              R_needed: Number(p.R_needed ?? 0),
              R_min_source: String(p.R_min_source ?? ""),
            });
            setTurnRestrictionPopup(null);
          }
          setWeightWayPopup(null);
          setWidthLimitPopup(null);
          setHeightLimitPopup(null);
          setBridgePopup(null);
          setInfraPopup(null);
          return;
        }
      }
      setTurningHazardPopup(null);
      setTurnRestrictionPopup(null);

      const coord: [number, number] = [e.lngLat.lng, e.lngLat.lat];
      if (boundaryRing) {
        const lvivPoly = turf.polygon([boundaryRing]);
        const isInsideLviv = turf.booleanPointInPolygon(
          turf.point(coord),
          lvivPoly,
        );
        if (!isInsideLviv) return;
      }
      if (!isRoutePicking) return;

      if (!routeStart) {
        setRouteStart(coord);
        setRouteStep("start-set");
      } else if (!routeEnd) {
        setRouteEnd(coord);
        setIsRoutePicking(false);
      } else {
        setRouteStart(coord);
        setRouteEnd(null);
        setRouteGeoJSON(null);
        setRouteInfo(null);
        setRouteStep("start-set");
      }
    },
    [
      routeStart,
      routeEnd,
      boundaryRing,
      isRoutePicking,
      showTurningHazards,
      showTurnRestrictions,
      language,
    ],
  );

  const handleMapMouseMove = useCallback(
    (e: MapMouseEvent) => {
      const map = mapRef.current?.getMap();
      if (!map) return;
      if (!showTurningHazards && !showTurnRestrictions) {
        if (turningHazardsPopupLeaveTimer.current) {
          clearTimeout(turningHazardsPopupLeaveTimer.current);
          turningHazardsPopupLeaveTimer.current = null;
        }
        setTurningHazardPopup(null);
        setTurnRestrictionPopup(null);
        try {
          map.getCanvas().style.cursor = "";
        } catch {
          /* empty */
        }
        return;
      }

      const z = map.getZoom();
      const turnHoverLayers = [
        ...(showTurnRestrictions ? ["turn-pdr-circles"] : []),
        ...(showTurningHazards
          ? ["turn-geometry-circles", "turn-geometry-clusters"]
          : []),
      ].filter((id) => {
        try {
          return !!map.getLayer(id);
        } catch {
          return false;
        }
      });
      const turnFeatures = turnHoverLayers.length
        ? map.queryRenderedFeatures(e.point, { layers: turnHoverLayers })
        : [];

      if (z < TURNING_HOVER_MIN_ZOOM) {
        if (turningHazardsPopupLeaveTimer.current) {
          clearTimeout(turningHazardsPopupLeaveTimer.current);
          turningHazardsPopupLeaveTimer.current = null;
        }
        setTurningHazardPopup(null);
        setTurnRestrictionPopup(null);
        try {
          map.getCanvas().style.cursor =
            turnFeatures.length > 0 ? "pointer" : "crosshair";
        } catch {
          /* empty */
        }
        return;
      }

      if (turnFeatures.length > 0) {
        if (turningHazardsPopupLeaveTimer.current) {
          clearTimeout(turningHazardsPopupLeaveTimer.current);
          turningHazardsPopupLeaveTimer.current = null;
        }
        const f = turnFeatures[0];
        const p = f.properties as {
          kind?: string;
          pdr_type?: string;
          R_min?: number | string;
          R_needed?: number | string;
          R_min_source?: string;
          point_count?: number;
        };
        try {
          map.getCanvas().style.cursor = "pointer";
        } catch {
          /* empty */
        }
        if (p.point_count != null) {
          if (turningHazardsPopupLeaveTimer.current) {
            clearTimeout(turningHazardsPopupLeaveTimer.current);
            turningHazardsPopupLeaveTimer.current = null;
          }
          setTurningHazardPopup(null);
          setTurnRestrictionPopup(null);
          return;
        }
        const geom = f.geometry;
        const pt: [number, number] =
          geom && geom.type === "Point" && "coordinates" in geom
            ? (() => {
                const c = (geom as Point).coordinates;
                return [c[0], c[1]] as [number, number];
              })()
            : [e.lngLat.lng, e.lngLat.lat];
        if (p.kind === "pdr") {
          const ptText = String(p.pdr_type ?? "").trim();
          setTurnRestrictionPopup({
            lng: pt[0],
            lat: pt[1],
            pdr_type: ptText,
            label:
              ptText || (language === "en" ? "PDR / rules" : "ПДР / правила"),
            fromWayGeometry: null,
            toWayGeometry: null,
          });
          setTurningHazardPopup(null);
        } else {
          setTurningHazardPopup({
            lng: pt[0],
            lat: pt[1],
            R_min: Number(p.R_min ?? 0),
            R_needed: Number(p.R_needed ?? 0),
            R_min_source: String(p.R_min_source ?? ""),
          });
          setTurnRestrictionPopup(null);
        }
      } else {
        try {
          map.getCanvas().style.cursor = "crosshair";
        } catch {
          /* empty */
        }
        if (turningHazardsPopupLeaveTimer.current) {
          clearTimeout(turningHazardsPopupLeaveTimer.current);
        }
        turningHazardsPopupLeaveTimer.current = setTimeout(() => {
          setTurningHazardPopup(null);
          setTurnRestrictionPopup(null);
          turningHazardsPopupLeaveTimer.current = null;
        }, TURNING_POPUP_LEAVE_MS);
      }
    },
    [showTurningHazards, showTurnRestrictions, language],
  );

  // ─── Route management callbacks ────────────────────────────────────────────

  const isCurrentRouteSaved = useMemo(() => {
    if (!routeStart || !routeEnd || !routeGeoJSON) return false;
    return savedRoutes.some((item) => {
      if (item.algorithm !== algorithm) return false;
      if (!item.geometry) return false;
      if (!isSameCoord(item.start, routeStart)) return false;
      if (!isSameCoord(item.end, routeEnd)) return false;
      return isSameGeometry(
        item.geometry.coordinates,
        routeGeoJSON.coordinates,
      );
    });
  }, [algorithm, routeEnd, routeGeoJSON, routeStart, savedRoutes]);

  const persistCurrentRoute = useCallback(
    (name?: string): SavedRouteItem | null => {
      if (!routeStart || !routeEnd || !routeGeoJSON) return null;
      const normalizedName = (name ?? makeDefaultRouteName()).trim();
      const nextItem: SavedRouteItem = {
        id: `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
        name: normalizedName || makeDefaultRouteName(),
        createdAt: new Date().toISOString(),
        algorithm,
        start: routeStart,
        end: routeEnd,
        geometry: routeGeoJSON,
        info: routeInfo,
        vehicle: vehicleParams,
      };
      setSavedRoutes((prev) => [nextItem, ...prev].slice(0, 20));
      return nextItem;
    },
    [
      algorithm,
      makeDefaultRouteName,
      routeEnd,
      routeGeoJSON,
      routeInfo,
      routeStart,
      vehicleParams,
      setSavedRoutes,
    ],
  );

  const saveRouteToHistoryWithFeedback = useCallback(
    (name?: string) => {
      const saved = persistCurrentRoute(name);
      if (!saved) return null;
      setRouteSavedToHistory(true);
      setSavedRoutesPanelOpen(true);
      setSavedVehiclesPanelOpen(false);
      setSavedVrpFleetsPanelOpen(false);
      setVrpAnalyticsPanelOpen(false);
      setVrpAnalyticsPanelExpanded(false);
      setSaveRouteNameDraft("");
      return saved;
    },
    [persistCurrentRoute],
  );

  const loadSavedRoute = useCallback(
    (item: SavedRouteItem) => {
      skipRouteRefetchRef.current = true;
      onAlgorithmChange?.(item.algorithm);
      onVehicleParamsChange?.(mergeVehicleParams(item.vehicle));
      setRouteStart(item.start);
      setRouteEnd(item.end);
      setIsRoutePicking(false);
      setRouteGeoJSON(item.geometry);
      setRouteInfo(item.info);
      setRouteStep("done");
      setShowSaveBeforeNewRouteModal(false);
    },
    [onAlgorithmChange, onVehicleParamsChange],
  );

  const deleteSavedRoute = useCallback(
    (id: string) => {
      setSavedRoutes((prev) => prev.filter((r) => r.id !== id));
    },
    [setSavedRoutes],
  );

  const startEditSavedRoute = useCallback((item: SavedRouteItem) => {
    setEditingSavedRouteId(item.id);
    setEditingSavedRouteNameDraft(item.name);
  }, []);

  const cancelEditSavedRoute = useCallback(() => {
    setEditingSavedRouteId(null);
    setEditingSavedRouteNameDraft("");
  }, []);

  const saveSavedRouteName = useCallback(
    (id: string) => {
      const nextName = editingSavedRouteNameDraft.trim();
      if (!nextName) return;
      setSavedRoutes((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, name: nextName } : item,
        ),
      );
      cancelEditSavedRoute();
    },
    [cancelEditSavedRoute, editingSavedRouteNameDraft, setSavedRoutes],
  );

  const overwriteSavedRouteFromCurrent = useCallback(
    (id: string) => {
      if (!routeStart || !routeEnd || !routeGeoJSON) return;
      setSavedRoutes((prev) =>
        prev.map((item) =>
          item.id === id
            ? {
                ...item,
                algorithm,
                start: routeStart,
                end: routeEnd,
                geometry: routeGeoJSON,
                info: routeInfo,
                vehicle: vehicleParams,
                createdAt: new Date().toISOString(),
              }
            : item,
        ),
      );
    },
    [
      algorithm,
      routeEnd,
      routeGeoJSON,
      routeInfo,
      routeStart,
      vehicleParams,
      setSavedRoutes,
    ],
  );

  const startRoutePicking = useCallback(() => {
    if (hasCurrentRoute) {
      setSaveRouteNameDraft(makeDefaultRouteName());
      setShowSaveBeforeNewRouteModal(true);
      return;
    }
    setRouteStart(null);
    setRouteEnd(null);
    setRouteGeoJSON(null);
    setGoogleAltRoutesGeoJSON(null);
    setGoogleTrafficGeoJSON(null);
    setGoogleAltBadges([]);
    setRouteInfo(null);
    setRouteWarnings([]);
    setRouteStep("idle");
    setIsRoutePicking(true);
  }, [hasCurrentRoute, makeDefaultRouteName]);

  const continueToNewRouteBuilder = useCallback(() => {
    setShowSaveBeforeNewRouteModal(false);
    setRouteStart(null);
    setRouteEnd(null);
    setRouteGeoJSON(null);
    setGoogleAltRoutesGeoJSON(null);
    setGoogleTrafficGeoJSON(null);
    setGoogleAltBadges([]);
    setRouteInfo(null);
    setRouteWarnings([]);
    setRouteStep("idle");
    setIsRoutePicking(true);
  }, []);

  const requestClearRoute = useCallback(() => {
    if (hasCurrentRoute && !isCurrentRouteSaved) {
      setSaveRouteNameDraft(makeDefaultRouteName());
      setShowSaveBeforeClearRouteModal(true);
      return;
    }
    clearRoute();
  }, [clearRoute, hasCurrentRoute, isCurrentRouteSaved, makeDefaultRouteName]);

  // ─── Vehicle preset callbacks ──────────────────────────────────────────────

  const makeDefaultVehiclePresetName = useCallback(() => {
    const now = new Date();
    const ts = now.toLocaleString(language === "en" ? "en-GB" : "uk-UA", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
    return language === "en" ? `Vehicle ${ts}` : `ТЗ ${ts}`;
  }, [language]);

  const saveCurrentVehiclePreset = useCallback(
    (name?: string): string => {
      const normalizedName = (name ?? makeDefaultVehiclePresetName()).trim();
      const nextItem: SavedVehicleConfig = {
        id: `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
        name: normalizedName || makeDefaultVehiclePresetName(),
        createdAt: new Date().toISOString(),
        vehicle: { ...vehicleParams },
      };
      setSavedVehicleConfigs((prev) => [nextItem, ...prev].slice(0, 30));
      return nextItem.id;
    },
    [makeDefaultVehiclePresetName, vehicleParams, setSavedVehicleConfigs],
  );

  useEffect(() => {
    onRegisterSaveVehicle?.(saveCurrentVehiclePreset);
  }, [onRegisterSaveVehicle, saveCurrentVehiclePreset]);

  const loadVehiclePreset = useCallback(
    (item: SavedVehicleConfig) => {
      onVehicleParamsChange?.(mergeVehicleParams(item.vehicle));
    },
    [onVehicleParamsChange],
  );

  const deleteVehiclePreset = useCallback(
    (id: string) => {
      setSavedVehicleConfigs((prev) => prev.filter((v) => v.id !== id));
      // Clear stale catalogId from active fleet vehicles that reference this preset.
      // Without this, normalizeFleetAssignments could drop fleet vehicles if catalogId
      // is ever reused, and canAssignFleetToHub would wrongly block re-adding the type.
      setVrpFleet((prev) =>
        prev.map((v) =>
          v.catalogId === id ? { ...v, catalogId: undefined } : v,
        ),
      );
    },
    [setSavedVehicleConfigs, setVrpFleet],
  );

  const startEditVehiclePreset = useCallback((item: SavedVehicleConfig) => {
    setEditingVehiclePresetId(item.id);
    setEditingVehiclePresetNameDraft(item.name);
  }, []);

  const cancelEditVehiclePreset = useCallback(() => {
    setEditingVehiclePresetId(null);
    setEditingVehiclePresetNameDraft("");
  }, []);

  const saveVehiclePresetName = useCallback(
    (id: string) => {
      const nextName = editingVehiclePresetNameDraft.trim();
      if (!nextName) return;
      setSavedVehicleConfigs((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, name: nextName } : item,
        ),
      );
      cancelEditVehiclePreset();
    },
    [cancelEditVehiclePreset, editingVehiclePresetNameDraft, setSavedVehicleConfigs],
  );

  const overwriteVehiclePresetFromCurrent = useCallback(
    (id: string) => {
      setSavedVehicleConfigs((prev) =>
        prev.map((item) =>
          item.id === id
            ? {
                ...item,
                vehicle: { ...vehicleParams },
                createdAt: new Date().toISOString(),
              }
            : item,
        ),
      );
    },
    [vehicleParams, setSavedVehicleConfigs],
  );

  // ─── VRP fleet callbacks ───────────────────────────────────────────────────

  const makeDefaultVrpFleetName = useCallback(() => {
    const now = new Date();
    const ts = now.toLocaleString(language === "en" ? "en-GB" : "uk-UA", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
    return language === "en" ? `Fleet ${ts}` : `Флот ${ts}`;
  }, [language]);

  const makeDefaultVrpRunName = useCallback(() => {
    const now = new Date();
    const ts = now.toLocaleString(language === "en" ? "en-GB" : "uk-UA", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
    return language === "en" ? `Run ${ts}` : `Запуск ${ts}`;
  }, [language]);

  const persistCurrentVrpFleet = useCallback(
    (name?: string): SavedVrpFleet | null => {
      const normalizedFleet = normalizeFleetAssignments(vrpFleet);
      if (normalizedFleet.length === 0) return null;
      const normalizedName = (name ?? makeDefaultVrpFleetName()).trim();
      const nextItem: SavedVrpFleet = {
        id: `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
        name: normalizedName || makeDefaultVrpFleetName(),
        createdAt: new Date().toISOString(),
        fleet: normalizedFleet,
        runs: [],
      };
      setSavedVrpFleets((prev) => [nextItem, ...prev].slice(0, 25));
      setSelectedSavedVrpFleetId(nextItem.id);
      return nextItem;
    },
    [makeDefaultVrpFleetName, vrpFleet, setSavedVrpFleets],
  );

  const saveCurrentVrpFleetWithFeedback = useCallback(
    (name?: string) => {
      const saved = persistCurrentVrpFleet(name);
      if (!saved) return null;
      setVrpFleetSavedToHistory(true);
      return saved;
    },
    [persistCurrentVrpFleet],
  );

  const loadSavedVrpFleet = useCallback(
    (id: string) => {
      const item = savedVrpFleets.find((f) => f.id === id);
      if (!item) return;
      setSelectedSavedVrpFleetId(id);
      setVrpFleet(normalizeFleetAssignments(item.fleet));
      setSelectedFleetId(null);
      setHubPickVehicleId(null);
      setVrpRoutes([]);
      setVrpSummary(null);
      setVrpResultInfo(null);
      setVrpError(null);
    },
    [savedVrpFleets, setVrpFleet],
  );

  const saveCurrentVrpRunToSelectedFleet = useCallback(
    (name?: string) => {
      if (!selectedSavedVrpFleetId || !vrpLastSolvedRunDraft) return null;
      const normalizedName = (name ?? makeDefaultVrpRunName()).trim();
      const nextRun: SavedVrpRun = {
        id: `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
        name: normalizedName || makeDefaultVrpRunName(),
        createdAt: new Date().toISOString(),
        ...vrpLastSolvedRunDraft,
      };
      setSavedVrpFleets((prev) =>
        prev.map((f) =>
          f.id === selectedSavedVrpFleetId
            ? { ...f, runs: [nextRun, ...f.runs].slice(0, 80) }
            : f,
        ),
      );
      return nextRun;
    },
    [
      makeDefaultVrpRunName,
      selectedSavedVrpFleetId,
      vrpLastSolvedRunDraft,
      setSavedVrpFleets,
    ],
  );

  const saveVrpRunWithFeedback = useCallback(
    (name?: string) => {
      if (!vrpLastSolvedRunDraft) return null;
      let fleetId = selectedSavedVrpFleetId;
      if (fleetId === "__demo__") {
        const fleet = persistCurrentVrpFleet(name ?? makeDefaultVrpFleetName());
        if (!fleet) return null;
        fleetId = fleet.id;
      }
      const normalizedName = (name ?? makeDefaultVrpRunName()).trim();
      const nextRun: SavedVrpRun = {
        id: `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
        name: normalizedName || makeDefaultVrpRunName(),
        createdAt: new Date().toISOString(),
        ...vrpLastSolvedRunDraft,
      };
      setSavedVrpFleets((prev) =>
        prev.map((f) =>
          f.id === fleetId
            ? { ...f, runs: [nextRun, ...f.runs].slice(0, 80) }
            : f,
        ),
      );
      setVrpRunSavedToHistory(true);
      setSavedVrpFleetsPanelOpen(true);
      return nextRun;
    },
    [
      vrpLastSolvedRunDraft,
      selectedSavedVrpFleetId,
      persistCurrentVrpFleet,
      makeDefaultVrpFleetName,
      makeDefaultVrpRunName,
    ],
  );

  const deleteSavedVrpRun = useCallback(
    (fleetId: string, runId: string) => {
      setSavedVrpFleets((prev) =>
        prev.map((f) =>
          f.id === fleetId
            ? { ...f, runs: f.runs.filter((r) => r.id !== runId) }
            : f,
        ),
      );
    },
    [setSavedVrpFleets],
  );

  const assignFleetHub = useCallback(
    (vehicleId: string, hubId: string) => {
      setVrpFleet((prev) => {
        if (!hubHasFleetCapacity(prev, hubId, vehicleId)) return prev;
        return prev.map((v) => (v.id === vehicleId ? { ...v, hubId } : v));
      });
      setHubPickVehicleId(null);
    },
    [setVrpFleet],
  );

  const addFleetVehicle = useCallback(
    (
      hubId: string,
      preset?: {
        vehicle: VehicleParams;
        name?: string;
        catalogId?: string;
      },
    ) => {
      const vehicle = mergeVehicleParams(preset?.vehicle ?? vehicleParams);
      const presetName = preset?.name?.trim();
      const catalogId = preset?.catalogId;
      setVrpFleet((prev) => {
        if (!canAssignFleetToHub(prev, hubId, catalogId, undefined))
          return prev;
        return [
          ...prev,
          createFleetVehicle(hubId, vehicle, prev, {
            name: presetName || undefined,
            catalogId,
          }),
        ];
      });
    },
    [vehicleParams, setVrpFleet],
  );

  const addFleetVehicleToHub = useCallback(
    (hubId: string) => {
      if (hubPickVehicleId) return;
      const catalog = savedVehicleConfigs.find(
        (v) => v.id === vrpFleetCatalogVehicleId,
      );
      if (catalog) {
        addFleetVehicle(hubId, {
          vehicle: catalog.vehicle,
          name: catalog.name,
          catalogId: catalog.id,
        });
      } else {
        addFleetVehicle(hubId);
      }
    },
    [
      addFleetVehicle,
      hubPickVehicleId,
      savedVehicleConfigs,
      vrpFleetCatalogVehicleId,
    ],
  );

  const removeFleetVehicle = useCallback(
    (id: string) => {
      setVrpFleet((prev) => prev.filter((v) => v.id !== id));
      setSelectedFleetId((cur) => (cur === id ? null : cur));
      setHubPickVehicleId((cur) => (cur === id ? null : cur));
    },
    [setVrpFleet],
  );

  const applyCurrentVehicleToFleet = useCallback(
    (vehicleId: string) => {
      setVrpFleet((prev) =>
        prev.map((v) =>
          v.id === vehicleId
            ? { ...v, vehicle: mergeVehicleParams(vehicleParams) }
            : v,
        ),
      );
    },
    [vehicleParams, setVrpFleet],
  );

  const editFleetVehicleParams = useCallback(
    (vehicleId: string) => {
      const item = vrpFleet.find((v) => v.id === vehicleId);
      if (!item) return;
      onVehicleParamsChange?.(mergeVehicleParams(item.vehicle));
      setSelectedFleetId(vehicleId);
    },
    [onVehicleParamsChange, vrpFleet],
  );

  const loadDemoFleet = useCallback(() => {
    setVrpFleet(buildDemoFleet());
    setSelectedFleetId(null);
    setHubPickVehicleId(null);
  }, [setVrpFleet]);

  const clearVrpFleet = useCallback(() => {
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(VRP_DEMO_FLEET_SEEDED_KEY, "1");
      } catch {
        /* ignore */
      }
    }
    setVrpFleet([]);
    setSelectedFleetId(null);
    setHubPickVehicleId(null);
    setVrpRoutes([]);
    setVrpError(null);
    setVrpSummary(null);
    vrpSolveAbortRef.current?.abort();
    vrpSolveAbortRef.current = null;
    setVrpSolving(false);
    setVrpSolveProgress(null);
    setVrpResultInfo(null);
    setVrpLastSolvedRunDraft(null);
  }, [setVrpFleet]);

  const clearVrpRoutes = useCallback(() => {
    setVrpRoutes([]);
    setVrpError(null);
    setVrpSummary(null);
    setVrpResultInfo(null);
    setVrpLastSolvedRunDraft(null);
    setVrpRunSavedToHistory(false);
    vrpSolveAbortRef.current?.abort();
    vrpSolveAbortRef.current = null;
    setVrpSolving(false);
    setVrpSolveProgress(null);
  }, []);

  const completeSwitchToVrp = useCallback(() => {
    clearRoute();
    setPathTaskSectionOpen(false);
    setVrpTaskSectionOpen(true);
    setTaskSwitchPrompt(null);
    setTaskSwitchNameDraft("");
  }, [clearRoute]);

  const completeSwitchToPath = useCallback(() => {
    clearVrpRoutes();
    setVrpTaskSectionOpen(false);
    setPathTaskSectionOpen(true);
    setTaskSwitchPrompt(null);
    setTaskSwitchNameDraft("");
  }, [clearVrpRoutes]);

  const togglePathTaskSection = useCallback(() => {
    if (pathTaskSectionOpen) {
      setPathTaskSectionOpen(false);
      return;
    }
    const hasUnsavedVrp =
      vrpRoutes.length > 0 && !vrpSolving && !vrpRunSavedToHistory;
    if (hasUnsavedVrp) {
      setTaskSwitchNameDraft(makeDefaultVrpRunName());
      setTaskSwitchPrompt("vrp-to-route");
      return;
    }
    if (vrpRoutes.length > 0) clearVrpRoutes();
    setVrpTaskSectionOpen(false);
    setPathTaskSectionOpen(true);
  }, [
    pathTaskSectionOpen,
    vrpRoutes.length,
    vrpSolving,
    vrpRunSavedToHistory,
    makeDefaultVrpRunName,
    clearVrpRoutes,
  ]);

  const toggleVrpTaskSection = useCallback(() => {
    if (vrpTaskSectionOpen) {
      setVrpTaskSectionOpen(false);
      return;
    }
    if (hasCurrentRoute && !isCurrentRouteSaved) {
      setTaskSwitchNameDraft(makeDefaultRouteName());
      setTaskSwitchPrompt("route-to-vrp");
      return;
    }
    if (hasCurrentRoute) clearRoute();
    setPathTaskSectionOpen(false);
    setVrpTaskSectionOpen(true);
  }, [
    vrpTaskSectionOpen,
    hasCurrentRoute,
    isCurrentRouteSaved,
    makeDefaultRouteName,
    clearRoute,
  ]);

  const cancelVrpSolve = useCallback(() => {
    if (!vrpSolveAbortRef.current) return;
    vrpSolveAbortRef.current.abort();
    vrpSolveAbortRef.current = null;
    setVrpSolving(false);
    setVrpSolveProgress(null);
    setVrpError(null);
    setVrpResultInfo(null);
    setVrpLastSolvedRunDraft(null);
    setVrpSummary(
      language === "uk"
        ? "Розрахунок перервано · на карті залишились часткові маршрути"
        : "Solve cancelled · partial routes kept on the map",
    );
  }, [language]);

  const vrpHospitalCount = useMemo(
    () => infraPoints.filter((p) => p.type === "hospital").length,
    [infraPoints],
  );

  // ─── VRP solve ─────────────────────────────────────────────────────────────

  const runVrpSolve = useCallback(async () => {
    const hospitals = infraPoints
      .filter((p) => p.type === "hospital")
      .map((p) => ({
        id: p.id,
        lat: p.lat,
        lng: p.lng,
        name: p.name,
      }));

    if (!vrpFleet.length) return;
    if (!hospitals.length) {
      setVrpError(
        language === "uk"
          ? "Увімкніть шар лікарень на карті."
          : "Enable the hospitals map layer.",
      );
      return;
    }

    vrpSolveAbortRef.current?.abort();
    const ac = new AbortController();
    vrpSolveAbortRef.current = ac;

    setVrpSolving(true);
    setVrpError(null);
    setVrpSummary(null);
    setVrpResultInfo(null);
    setVrpLastSolvedRunDraft(null);
    setVrpRunSavedToHistory(false);
    setVrpRoutes([]);
    setVrpSolveProgress(null);

    const applyDoneSummary = (data: {
      solver?: string;
      ga_init_mode?: string | null;
      total_cost_sec: number;
      hospitals_covered: number;
      hospitals_total: number;
      uncovered_hospital_ids: string[];
      elapsed_ms: number;
      vehicles: Array<{
        fleet_id: string;
        color: string;
        cost_sec: number;
        stops: number;
        hospital_ids: string[];
        geometry: { coordinates: [number, number][] };
      }>;
    }) => {
      const routes = data.vehicles
        .filter(
          (v) =>
            Array.isArray(v.geometry?.coordinates) &&
            v.geometry.coordinates.length > 1,
        )
        .map((v) => ({
          fleetId: v.fleet_id,
          color: v.color,
          coordinates: v.geometry.coordinates,
          costSec: v.cost_sec,
          stops: v.stops,
          hospitalIds: v.hospital_ids ?? [],
        }));
      setVrpRoutes(routes);

      const minLabel =
        language === "uk"
          ? `${(data.total_cost_sec / 60).toFixed(1)} хв`
          : `${(data.total_cost_sec / 60).toFixed(1)} min`;

      const uncovered =
        data.uncovered_hospital_ids.length > 0
          ? language === "uk"
            ? ` · недоступно ${data.uncovered_hospital_ids.length}`
            : ` · unreachable ${data.uncovered_hospital_ids.length}`
          : "";

      const solverLabel = formatVrpSolverLabel(
        data.solver ?? "",
        data.ga_init_mode ?? vrpGaInitMode,
      );

      setVrpSummary(
        language === "uk"
          ? `${solverLabel} (${vrpRoutingAlg}) · ${data.hospitals_covered}/${data.hospitals_total} лікарень · ${minLabel} · ${(data.elapsed_ms / 1000).toFixed(1)} с${uncovered}`
          : `${solverLabel} (${vrpRoutingAlg}) · ${data.hospitals_covered}/${data.hospitals_total} hospitals · ${minLabel} · ${(data.elapsed_ms / 1000).toFixed(1)} s${uncovered}`,
      );
      setVrpResultInfo({
        solverLabel,
        routingAlg: vrpRoutingAlg,
        hospitalsCovered: data.hospitals_covered,
        hospitalsTotal: data.hospitals_total,
        totalCostSec: data.total_cost_sec,
        elapsedMs: data.elapsed_ms,
        uncoveredCount: data.uncovered_hospital_ids.length,
      });
      setVrpLastSolvedRunDraft({
        solver: vrpSolver,
        routingAlg: vrpRoutingAlg,
        gaInitMode: vrpGaInitMode,
        acoParams: { ...vrpAcoParams },
        mmasParams: { ...vrpMmasParams },
        hybridParams: { ...vrpHybridParams },
        totalCostSec: data.total_cost_sec,
        hospitalsCovered: data.hospitals_covered,
        hospitalsTotal: data.hospitals_total,
        uncoveredCount: data.uncovered_hospital_ids.length,
        elapsedMs: data.elapsed_ms,
        routes,
        summary:
          language === "uk"
            ? `${solverLabel} (${vrpRoutingAlg}) · ${data.hospitals_covered}/${data.hospitals_total} лікарень · ${minLabel} · ${(data.elapsed_ms / 1000).toFixed(1)} с${uncovered}`
            : `${solverLabel} (${vrpRoutingAlg}) · ${data.hospitals_covered}/${data.hospitals_total} hospitals · ${minLabel} · ${(data.elapsed_ms / 1000).toFixed(1)} s${uncovered}`,
      });
    };

    let hadStreamedRoutes = false;

    try {
      await solveVrpStream({
        fleet: vrpFleet,
        hospitals,
        routingAlg: vrpRoutingAlg,
        solver: vrpSolver,
        gaInitMode: vrpGaInitMode,
        acoParams: vrpAcoParams,
        mmasParams: vrpMmasParams,
        hybridParams: vrpHybridParams,
        signal: ac.signal,
        onEvent: (ev) => {
          if (ac.signal.aborted) return;

          if (ev.type === "start") {
            if (ev.solver === "ga" || ev.solver === "ga+2opt") {
              setVrpSolveProgress({
                covered: 0,
                total: ev.ga_generations ?? 200,
                mode: "generations",
              });
            } else if (
              ev.solver === "aco" ||
              ev.solver === "aco+2opt" ||
              ev.solver === "mmas" ||
              ev.solver === "mmas+2opt" ||
              ev.solver === "hybrid_mmas" ||
              ev.solver === "hybrid_mmas+2opt" ||
              ev.solver === "hybrid_aco" ||
              ev.solver === "hybrid_aco+2opt"
            ) {
              setVrpSolveProgress({
                covered: 0,
                total: ev.aco_iterations ?? 100,
                mode: "generations",
              });
            } else {
              setVrpSolveProgress({
                covered: 0,
                total: ev.hospitals_total,
                mode: "hospitals",
              });
            }
            return;
          }

          if (ev.type === "generation") {
            setVrpSolveProgress({
              covered: ev.generation,
              total: ev.total_generations,
              mode: "generations",
              bestCostSec: ev.best_cost_sec ?? undefined,
              phaseLabel: ev.phase_label,
            });
          }

          if (ev.type === "step") {
            if (vrpSolver === "greedy" || vrpSolver === "greedy+2opt") {
              setVrpSolveProgress({
                covered: ev.hospitals_covered,
                total: ev.hospitals_total,
                mode: "hospitals",
              });
            }
            const coords = ev.geometry?.coordinates;
            if (!Array.isArray(coords) || coords.length < 2) return;

            const fleetVehicle = vrpFleet.find((f) => f.id === ev.fleet_id);
            const entry = {
              fleetId: ev.fleet_id,
              color: fleetVehicle?.color ?? "#e67e22",
              coordinates: coords as [number, number][],
              costSec: 0,
              stops: ev.stops,
              hospitalIds: ev.hospital_ids ?? [],
            };

            hadStreamedRoutes = true;
            setVrpRoutes((prev) => {
              const idx = prev.findIndex((r) => r.fleetId === ev.fleet_id);
              if (idx >= 0) {
                const next = [...prev];
                next[idx] = entry;
                return next;
              }
              return [...prev, entry];
            });
            return;
          }

          if (ev.type === "2opt_start") {
            setVrpSolveProgress({
              covered: 0,
              total: ev.fleet_count,
              mode: "2opt",
            });
            return;
          }

          if (ev.type === "2opt_step") {
            setVrpSolveProgress((prev) => ({
              covered: (prev?.covered ?? 0) + 1,
              total: prev?.total ?? 1,
              mode: "2opt",
            }));
            const coords = ev.geometry?.coordinates;
            if (!Array.isArray(coords) || coords.length < 2) return;
            const fleetVehicle = vrpFleet.find((f) => f.id === ev.fleet_id);
            const entry = {
              fleetId: ev.fleet_id,
              color: fleetVehicle?.color ?? "#e67e22",
              coordinates: coords as [number, number][],
              costSec: ev.cost_sec,
              stops: ev.stops,
              hospitalIds: ev.hospital_ids ?? [],
            };
            setVrpRoutes((prev) => {
              const idx = prev.findIndex((r) => r.fleetId === ev.fleet_id);
              if (idx >= 0) {
                const next = [...prev];
                next[idx] = entry;
                return next;
              }
              return [...prev, entry];
            });
            return;
          }

          if (ev.type === "done") {
            applyDoneSummary(ev);
            setVrpSolving(false);
            setVrpSolveProgress(null);
          }
        },
      });
    } catch (e) {
      if (ac.signal.aborted) return;
      if (!hadStreamedRoutes) setVrpRoutes([]);
      setVrpError(e instanceof Error ? e.message : String(e));
    } finally {
      if (ac.signal.aborted) {
        vrpSolveAbortRef.current = null;
      }
      setVrpSolving(false);
      setVrpSolveProgress(null);
    }
  }, [
    infraPoints,
    language,
    vrpFleet,
    vrpRoutingAlg,
    vrpSolver,
    vrpGaInitMode,
    vrpAcoParams,
    vrpMmasParams,
    vrpHybridParams,
    algorithm,
  ]);

  // ─── VRP memos ─────────────────────────────────────────────────────────────

  const vrpHospitalVisitStops = useMemo(() => {
    const stops: Record<string, { stop: number; color: string }> = {};
    for (const route of vrpRoutes) {
      route.hospitalIds.forEach((hospitalId, index) => {
        stops[hospitalId] = { stop: index + 1, color: route.color };
      });
    }
    return stops;
  }, [vrpRoutes]);

  const vrpRoutesGeoJSON = useMemo((): FeatureCollection | null => {
    if (!vrpRoutes.length) return null;
    return {
      type: "FeatureCollection",
      features: vrpRoutes.map((r) => ({
        type: "Feature",
        properties: {
          fleetId: r.fleetId,
          lineColor: r.color,
        },
        geometry: {
          type: "LineString",
          coordinates: r.coordinates,
        },
      })),
    };
  }, [vrpRoutes]);

  const selectedSavedVrpFleet = useMemo(
    () => savedVrpFleets.find((f) => f.id === selectedSavedVrpFleetId) ?? null,
    [savedVrpFleets, selectedSavedVrpFleetId],
  );
  const savedVrpFleetOptions = useMemo(
    () =>
      savedVrpFleets.map((item) => ({
        id: item.id,
        name: item.name,
        runsCount: item.runs.length,
      })),
    [savedVrpFleets],
  );

  const canSaveVrpRunToSelectedFleet =
    !!vrpLastSolvedRunDraft && vrpRoutes.length > 0;

  // ─── Saved entities notification ──────────────────────────────────────────

  useEffect(() => {
    const routeSummaries: SavedRouteSummary[] = savedRoutes.map((route) => ({
      id: route.id,
      name: route.name,
      algorithm: route.algorithm,
      createdAt: route.createdAt,
    }));
    const vehicleSummaries: SavedVehicleSummary[] = savedVehicleConfigs.map(
      (vehicle) => ({
        id: vehicle.id,
        name: vehicle.name,
        createdAt: vehicle.createdAt,
        vehicleType: normalizeVehicleType(
          mergeVehicleParams(vehicle.vehicle).vehicleType,
        ),
      }),
    );
    const payload = { routes: routeSummaries, vehicles: vehicleSummaries };
    const nextJson = JSON.stringify(payload);
    if (nextJson === lastSavedEntitiesJsonRef.current) return;
    lastSavedEntitiesJsonRef.current = nextJson;
    onSavedEntitiesChangeRef.current?.(payload);
  }, [savedRoutes, savedVehicleConfigs]);

  useEffect(() => {
    if (!selectedSavedRouteId) return;
    const selectedRoute = savedRoutes.find(
      (route) => route.id === selectedSavedRouteId,
    );
    if (!selectedRoute) return;
    loadSavedRoute(selectedRoute);
  }, [loadSavedRoute, savedRoutes, selectedSavedRouteId]);

  useEffect(() => {
    if (!selectedSavedVehicleId) return;
    const selectedVehicle = savedVehicleConfigs.find(
      (vehicle) => vehicle.id === selectedSavedVehicleId,
    );
    if (!selectedVehicle) return;
    loadVehiclePreset(selectedVehicle);
    setPathTaskVehicleId(selectedVehicle.id);
  }, [loadVehiclePreset, savedVehicleConfigs, selectedSavedVehicleId]);

  // ─── Path draft sync ───────────────────────────────────────────────────────

  useEffect(() => {
    const s = routeStart
      ? `${routeStart[0].toFixed(6)}, ${routeStart[1].toFixed(6)}`
      : "";
    setPathStartDraft(s);
    setPathCoordError(null);
  }, [routeStart]);

  useEffect(() => {
    const s = routeEnd
      ? `${routeEnd[0].toFixed(6)}, ${routeEnd[1].toFixed(6)}`
      : "";
    setPathEndDraft(s);
    setPathCoordError(null);
  }, [routeEnd]);

  useEffect(() => {
    if (!pathActionHint) return;
    const t = window.setTimeout(() => setPathActionHint(null), 900);
    return () => window.clearTimeout(t);
  }, [pathActionHint]);

  useEffect(() => {
    if (!vrpFleetSavedToHistory) return;
    const t = window.setTimeout(() => setVrpFleetSavedToHistory(false), 5000);
    return () => window.clearTimeout(t);
  }, [vrpFleetSavedToHistory]);

  useEffect(() => {
    setVrpFleetSavedToHistory(false);
  }, [vrpFleet]);

  useEffect(() => {
    if (savedVrpFleets.length === 0) {
      if (selectedSavedVrpFleetId !== "__demo__") {
        setSelectedSavedVrpFleetId("__demo__");
      }
      return;
    }
    if (selectedSavedVrpFleetId === "__demo__") return;
    const hasSelected = savedVrpFleets.some(
      (f) => f.id === selectedSavedVrpFleetId,
    );
    if (hasSelected) return;
    setSelectedSavedVrpFleetId(savedVrpFleets[0]!.id);
  }, [savedVrpFleets, selectedSavedVrpFleetId]);

  useEffect(() => {
    if (savedVehicleConfigs.length === 0) {
      if (pathTaskVehicleId !== "") setPathTaskVehicleId("");
      return;
    }
    const hasCurrent = savedVehicleConfigs.some(
      (v) => v.id === pathTaskVehicleId,
    );
    if (hasCurrent) return;
    const first = savedVehicleConfigs[0];
    if (!first) return;
    setPathTaskVehicleId(first.id);
    loadVehiclePreset(first);
  }, [loadVehiclePreset, pathTaskVehicleId, savedVehicleConfigs]);

  useEffect(() => {
    if (savedVehicleConfigs.length === 0) {
      if (vrpFleetCatalogVehicleId !== "") setVrpFleetCatalogVehicleId("");
      return;
    }
    const current = savedVehicleConfigs.find(
      (v) => v.id === vrpFleetCatalogVehicleId,
    );
    const currentInFleet = vrpFleet.some(
      (f) => f.catalogId === vrpFleetCatalogVehicleId,
    );
    if (current && !currentInFleet) return;
    const nextFree = savedVehicleConfigs.find(
      (v) => !vrpFleet.some((f) => f.catalogId === v.id),
    );
    setVrpFleetCatalogVehicleId((nextFree ?? savedVehicleConfigs[0])!.id);
  }, [savedVehicleConfigs, vrpFleet, vrpFleetCatalogVehicleId]);

  useEffect(() => {
    if (!vrpTaskSectionOpen) setHubPickVehicleId(null);
  }, [vrpTaskSectionOpen]);

  useEffect(() => {
    if (!vrpFleetHydrated || !demoFleetAutoLoaded) return;
    setVrpTaskSectionOpen(true);
  }, [vrpFleetHydrated, demoFleetAutoLoaded]);

  useEffect(() => {
    if (vrpTaskSectionOpen) {
      vrpInfraDriveRef.current = true;
      setVrpMapInfraMounted(true);
      setVrpMapInfraVisible(false);

      setInfraFilter((prev) => {
        const next = new Set(prev);
        for (const t of VRP_MAP_INFRA_TYPES) next.add(t);
        return next;
      });

      const fadeInTimer = window.setTimeout(() => {
        requestAnimationFrame(() => setVrpMapInfraVisible(true));
      }, VRP_MAP_INFRA_FADE_IN_DELAY_MS);

      return () => window.clearTimeout(fadeInTimer);
    }

    if (!vrpInfraDriveRef.current) return;

    vrpInfraDriveRef.current = false;
    setVrpMapInfraVisible(false);
    setInfraFilter((prev) => {
      const next = new Set(prev);
      for (const t of VRP_MAP_INFRA_TYPES) next.delete(t);
      return next;
    });

    const unmountTimer = window.setTimeout(
      () => setVrpMapInfraMounted(false),
      VRP_MAP_INFRA_FADE_OUT_MS,
    );
    return () => window.clearTimeout(unmountTimer);
  }, [vrpTaskSectionOpen]);

  // ─── GeoJSON memos ─────────────────────────────────────────────────────────

  const boundaryGeoJSON = useMemo(() => {
    if (!boundaryRing) return null;
    return {
      type: "Feature" as const,
      geometry: { type: "Polygon" as const, coordinates: [boundaryRing] },
      properties: {},
    };
  }, [boundaryRing]);

  const dimMaskGeoJSON = useMemo(() => {
    if (!boundaryRing) return null;
    const outer: Coord[] = [
      [-180, -85],
      [180, -85],
      [180, 85],
      [-180, 85],
      [-180, -85],
    ];
    const hole = (
      turf.rewind(turf.polygon([boundaryRing]), {
        reverse: true,
      }) as Feature<Polygon>
    ).geometry.coordinates[0] as Coord[];
    return {
      type: "Feature" as const,
      geometry: { type: "Polygon" as const, coordinates: [outer, hole] },
      properties: {},
    };
  }, [boundaryRing]);

  const weightWaySegmentIds = useMemo(
    () => new Set(weightWays.flatMap((w) => w.segmentIds)),
    [weightWays],
  );

  const bridgesToShow = useMemo(() => {
    if (!showWeightWays) return bridges;
    return bridges.filter(
      (b) =>
        !shouldHideBridgeMapMarkerInFavorOfWeightWays(
          b,
          weightWays,
          weightWaySegmentIds,
        ),
    );
  }, [bridges, weightWays, weightWaySegmentIds, showWeightWays]);

  const weightBridges = useMemo(() => {
    return bridges
      .map((b) => ({ b, eff: effectiveBridgeWeight(b) }))
      .filter(({ eff }) => eff.tons !== null)
      .filter(
        ({ b }) => !b.segmentIds.some((id) => weightWaySegmentIds.has(id)),
      );
  }, [bridges, weightWaySegmentIds]);

  const weightWaysGeoJSON = useMemo<FeatureCollection | null>(() => {
    if (weightWays.length === 0 && weightBridges.length === 0) return null;
    const wayFeatures = weightWays.flatMap((w) => {
      const { base } = weightWayColor(w, isDark);
      return w.segments.map((segment, idx) => ({
        type: "Feature" as const,
        geometry: { type: "LineString" as const, coordinates: segment },
        properties: {
          id: `${w.id}-${idx}`,
          wayId: w.id,
          color: base,
          maxweight: w.maxweight,
          maxaxleload: w.maxaxleload,
          fromDefault: false,
        },
      }));
    });
    const bridgeFeatures = weightBridges.flatMap(({ b, eff }) => {
      const { base } = weightColorByTons(eff.tons, isDark);
      return b.segments.map((segment, idx) => ({
        type: "Feature" as const,
        geometry: { type: "LineString" as const, coordinates: segment },
        properties: {
          id: `br-${b.id}-${idx}`,
          wayId: b.id,
          color: base,
          maxweight: eff.tons,
          maxaxleload: null,
          fromDefault: eff.fromDefault,
        },
      }));
    });
    return {
      type: "FeatureCollection",
      features: [...wayFeatures, ...bridgeFeatures],
    };
  }, [weightWays, weightBridges, isDark]);

  const widthLineColor = isDark ? "#f87171" : "#cc0000";

  const widthLimitWaysGeoJSON = useMemo<FeatureCollection | null>(() => {
    if (widthLimitWays.length === 0) return null;
    return {
      type: "FeatureCollection",
      features: widthLimitWays.flatMap((w) =>
        w.segments.map((segment, idx) => ({
          type: "Feature" as const,
          geometry: { type: "LineString" as const, coordinates: segment },
          properties: {
            id: `wl-${w.id}-${idx}`,
            wayId: w.id,
            color: widthLineColor,
          },
        })),
      ),
    };
  }, [widthLimitWays, widthLineColor]);

  const heightLineColor = isDark ? "#2dd4bf" : "#0d9488";
  const heightLimitWaysGeoJSON = useMemo<FeatureCollection | null>(() => {
    if (heightLimitWays.length === 0) return null;
    return {
      type: "FeatureCollection",
      features: heightLimitWays.flatMap((w) =>
        w.segments.map((segment, idx) => ({
          type: "Feature" as const,
          geometry: { type: "LineString" as const, coordinates: segment },
          properties: {
            id: `hl-${w.id}-${idx}`,
            wayId: w.id,
            color: heightLineColor,
          },
        })),
      ),
    };
  }, [heightLimitWays, heightLineColor]);

  const activeTurnRestrictionWaysGeoJSON =
    useMemo<FeatureCollection | null>(() => {
      if (!turnRestrictionPopup) return null;
      const features: Array<{
        type: "Feature";
        geometry: { type: "LineString"; coordinates: [number, number][] };
        properties: { kind: "from" | "to" };
      }> = [];
      if (
        turnRestrictionPopup.fromWayGeometry &&
        turnRestrictionPopup.fromWayGeometry.length > 1
      ) {
        features.push({
          type: "Feature",
          geometry: {
            type: "LineString",
            coordinates: turnRestrictionPopup.fromWayGeometry,
          },
          properties: { kind: "from" },
        });
      }
      if (
        turnRestrictionPopup.toWayGeometry &&
        turnRestrictionPopup.toWayGeometry.length > 1
      ) {
        features.push({
          type: "Feature",
          geometry: {
            type: "LineString",
            coordinates: turnRestrictionPopup.toWayGeometry,
          },
          properties: { kind: "to" },
        });
      }
      if (!features.length) return null;
      return { type: "FeatureCollection", features };
    }, [turnRestrictionPopup]);

  const { clusters: whClusters, solos: whSolos } = useMemo(
    () =>
      partitionWidthHeightMarkers(
        showWidthLimitWays && !showRoadPriority ? widthLimitWays : [],
        showHeightLimitWays && !showRoadPriority ? heightLimitWays : [],
      ),
    [
      showWidthLimitWays,
      showHeightLimitWays,
      showRoadPriority,
      widthLimitWays,
      heightLimitWays,
    ],
  );

  const bridgesGeoJSON = useMemo<FeatureCollection | null>(() => {
    if (bridges.length === 0) return null;
    return {
      type: "FeatureCollection",
      features: bridges.flatMap((b) => {
        const bridgeName = (
          b.tags.name ||
          b.tags["name:uk"] ||
          b.tags["name:en"] ||
          ""
        )
          .trim()
          .toLowerCase();
        const isChervonoiKalynyTwinBridge =
          bridgeName === "проспект червоної калини" &&
          b.tags.highway === "secondary";
        const segmentGroups = isChervonoiKalynyTwinBridge
          ? splitBridgeSegmentsByConnectivity(b.segments)
          : [];
        const uniqueGroups = [...new Set(segmentGroups)].sort((a, b) => a - b);
        const specialToneByGroup = new globalThis.Map(
          uniqueGroups.map((group, index) => [group, index + 1]),
        );

        return b.segments.map((segment, idx) => ({
          type: "Feature" as const,
          geometry: { type: "LineString" as const, coordinates: segment },
          properties: {
            id: `${b.id}-${idx}`,
            bridgeId: b.id,
            name: b.tags.name ?? "",
            specialTwinTone:
              isChervonoiKalynyTwinBridge && uniqueGroups.length === 2
                ? (specialToneByGroup.get(segmentGroups[idx]) ?? 0)
                : 0,
          },
        }));
      }),
    };
  }, [bridges]);

  // ─── UI helpers ────────────────────────────────────────────────────────────

  const hasIncidents = (trafficData?.features.length ?? 0) > 0;
  const fmt = (d: Date) =>
    d.toLocaleTimeString("uk-UA", { hour: "2-digit", minute: "2-digit" });

  const clampCenterToBounds = useCallback((lng: number, lat: number) => {
    const [[swLng, swLat], [neLng, neLat]] = LVIV_BOUNDS;
    return {
      lng: Math.min(neLng, Math.max(swLng, lng)),
      lat: Math.min(neLat, Math.max(swLat, lat)),
    };
  }, []);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const buildingColor: any = isDark
    ? [
        "interpolate",
        ["linear"],
        ["get", "height"],
        0,
        "#1c2d45",
        50,
        "#243652",
        150,
        "#2d4470",
      ]
    : [
        "interpolate",
        ["linear"],
        ["get", "height"],
        0,
        "#d6dce8",
        50,
        "#c4cedf",
        150,
        "#b0bfd6",
      ];

  const vrpFleetIndexById = useMemo(() => {
    const m: Record<string, number> = {};
    vrpFleet.forEach((v, i) => {
      m[v.id] = i;
    });
    return m;
  }, [vrpFleet]);

  const overlayStyle: React.CSSProperties = isDark
    ? {
        background:
          "linear-gradient(180deg, rgba(18, 18, 24, 0.78) 0%, rgba(18, 18, 24, 0.68) 100%)",
        border: "1px solid rgba(255, 255, 255, 0.1)",
        backdropFilter: "blur(24px) saturate(1.35)",
        WebkitBackdropFilter: "blur(24px) saturate(1.35)",
        color: "#e4e4e7",
      }
    : {
        background:
          "linear-gradient(175deg, rgba(255,255,255,0.84) 0%, rgba(255,255,255,0.64) 62%, rgba(238,247,255,0.56) 100%)",
        border: "1px solid rgba(255,255,255,0.96)",
        backdropFilter: "blur(28px) saturate(1.9)",
        WebkitBackdropFilter: "blur(28px) saturate(1.9)",
        boxShadow:
          "0 8px 24px rgba(15,23,42,0.08), inset 0 1px 0 rgba(255,255,255,0.95)",
        color: "#3f3f46",
      };

  const formatCoord = useCallback(
    (coord: [number, number] | null) =>
      coord ? `${coord[0].toFixed(6)}, ${coord[1].toFixed(6)}` : "—",
    [],
  );

  const parseManualCoord = useCallback(
    (raw: string): [number, number] | null => {
      const cleaned = raw.trim();
      if (!cleaned) return null;
      const parts = cleaned.split(/[,\s]+/).filter(Boolean);
      if (parts.length < 2) return null;
      const a = Number(parts[0].replace(",", "."));
      const b = Number(parts[1].replace(",", "."));
      if (!Number.isFinite(a) || !Number.isFinite(b)) return null;

      // Accept both "lng, lat" and "lat, lng", then choose the pair closer to Lviv.
      const asLngLatValid = Math.abs(a) <= 180 && Math.abs(b) <= 90;
      const asLatLngValid = Math.abs(a) <= 90 && Math.abs(b) <= 180;
      if (!asLngLatValid && !asLatLngValid) return null;
      if (asLngLatValid && !asLatLngValid) return [a, b];
      if (!asLngLatValid && asLatLngValid) return [b, a];

      const lngLat: [number, number] = [a, b];
      const latLng: [number, number] = [b, a];
      const dLngLat =
        Math.abs(lngLat[0] - LVIV_CENTER.longitude) +
        Math.abs(lngLat[1] - LVIV_CENTER.latitude);
      const dLatLng =
        Math.abs(latLng[0] - LVIV_CENTER.longitude) +
        Math.abs(latLng[1] - LVIV_CENTER.latitude);
      return dLngLat <= dLatLng ? lngLat : latLng;
    },
    [],
  );

  const routeLineColor =
    algorithm === "astar"
      ? isDark
        ? "#22d3ee"
        : "#10b981"
      : algorithm === "google"
        ? isDark
          ? "#fbbf24"
          : "#f59e0b"
        : isDark
          ? "#60a5fa"
          : "#3b82f6";

  // ─── Optional 3D drive along the built route ───────────────────────────────
  const driveWas3DRef = useRef(false);
  // Map look before the drive; the drive bar can change it, exit restores it.
  const driveLookRef = useRef<{ styleId: string | null; light: typeof lightPreset } | null>(null);
  // Drive view "Photo": satellite photo on the ground under the Standard 3D
  // city (models, trees, facades), so the photo and real 3D are both visible.
  const [photoGround, setPhotoGround] = useState(false);
  const drive = useRouteDrive({
    mapRef,
    route: routeGeoJSON?.coordinates ?? null,
    vehicle: vehicleParams,
    onStart: () => {
      driveWas3DRef.current = is3D;
      driveLookRef.current = { styleId: pickedStyleId, light: lightPreset };
      set3DKeepCamera(true);
    },
    onStop: () => {
      set3DKeepCamera(driveWas3DRef.current);
      const before = driveLookRef.current;
      driveLookRef.current = null;
      setPhotoGround(false);
      if (!before) return;
      if (before.styleId !== pickedStyleId) setPickedStyleId(before.styleId);
      if (before.light !== lightPreset) setLightPreset(before.light);
    },
  });
  // Restriction objects joined into real places: a railway bridge and the
  // street pieces under it are one place, a split street is one road.
  const restrictionPlaces = useMemo(
    () => buildRestrictionPlaces(restrictions),
    [restrictions],
  );
  // Places near the route where the vehicle does not fit (sign + closed
  // section + 3D gate + card): shows why the route goes the way it does.
  // Uses all restrictions, not only routeWarnings, because a detour passes
  // 50–150 m from the place.
  // The same trip for a small car, when it belongs to the route on the map
  // (a route opened from history has none).
  const baseline =
    routeBaseline && routeBaseline.route === routeGeoJSON ? routeBaseline : null;
  // A place on the car's way where this vehicle does not fit is the real
  // cause of a detour (`cause`); the other places are just near the route.
  const routeBlockers = useMemo(() => {
    const v = mergeVehicleParams(vehicleParams);
    return explainDetour(
      routeGeoJSON?.coordinates ?? [],
      baseline?.coordinates ?? null,
      restrictionPlaces,
      {
        height: v.height,
        width: v.width,
        mass: v.mass,
        axle_load_t: v.axle_load_t,
      },
    );
  }, [routeGeoJSON, baseline, restrictionPlaces, vehicleParams]);
  // Where the car would go another way, and what the detour costs.
  const routeDetour = useMemo<RouteDetour | null>(() => {
    if (!baseline || !routeGeoJSON) return null;
    const parts = divergentParts(baseline.coordinates, routeGeoJSON.coordinates);
    if (parts.length === 0) return null;
    const diff = (a: number | null | undefined, b: number | null) =>
      a != null && b != null ? a - b : null;
    return {
      parts,
      extraM: diff(routeInfo?.total_dist_m, baseline.total_dist_m),
      extraSec: diff(routeInfo?.total_time_sec, baseline.total_time_sec),
    };
  }, [baseline, routeGeoJSON, routeInfo]);
  const [blockerId, setBlockerId] = useState<number | null>(null);
  useEffect(() => {
    if (blockerId != null && !routeBlockers.some((b) => b.r.id === blockerId)) setBlockerId(null);
  }, [blockerId, routeBlockers]);
  const showBlocker = useCallback(
    (id: number) => {
      const b = routeBlockers.find((x) => x.r.id === id);
      const map = mapRef.current?.getMap();
      if (!b || !map) return;
      setBlockerId(id);
      if (drive.active) {
        // Leave the chase camera so the user can look at the place.
        drive.setCamMode("free");
      }
      map.flyTo({
        center: [b.r.lng, b.r.lat],
        zoom: Math.max(map.getZoom(), 17.5),
        pitch: is3D || drive.active ? 60 : map.getPitch(),
        duration: 1400,
        essential: true,
      });
    },
    [routeBlockers, drive, is3D],
  );
  const driveBlockerAhead = drive.active ? nextBlockerAhead(routeBlockers, drive.distance) : null;
  const driveLook = isStandard
    ? {
        satellite: photoGround || activeStyle.id === "standard-sat",
        onSatellite: (v: boolean) => {
          setPhotoGround(v);
          if (activeStyle.id === "standard-sat") setPickedStyleId("standard");
        },
        light: lightPreset,
        onLight: setLightPreset,
      }
    : undefined;

  const copyCoord = useCallback(
    async (coord: [number, number] | null) => {
      if (!coord || typeof navigator === "undefined" || !navigator.clipboard)
        return;
      try {
        await navigator.clipboard.writeText(formatCoord(coord));
      } catch {
        // Ignore clipboard errors in unsupported contexts.
      }
    },
    [formatCoord],
  );

  const filteredSavedRoutes = useMemo(() => {
    const query = savedRouteSearch.trim().toLowerCase();
    if (!query) return savedRoutes;
    return savedRoutes.filter((item) =>
      item.name.toLowerCase().includes(query),
    );
  }, [savedRouteSearch, savedRoutes]);

  const filteredSavedVehicleConfigs = useMemo(() => {
    const query = savedVehicleSearch.trim().toLowerCase();
    if (!query) return savedVehicleConfigs;
    return savedVehicleConfigs.filter((item) =>
      item.name.toLowerCase().includes(query),
    );
  }, [savedVehicleSearch, savedVehicleConfigs]);

  const filteredSavedVrpFleets = useMemo(() => {
    const query = savedVrpFleetSearch.trim().toLowerCase();
    if (!query) return savedVrpFleets;
    return savedVrpFleets.filter((fleet) => {
      if (fleet.name.toLowerCase().includes(query)) return true;
      return fleet.runs.some((run) => {
        const label = formatVrpRunLabel(
          run.solver,
          run.routingAlg,
          run.gaInitMode,
        ).toLowerCase();
        return (
          label.includes(query) ||
          run.solver.toLowerCase().includes(query) ||
          run.routingAlg.toLowerCase().includes(query) ||
          (run.gaInitMode ?? "").toLowerCase().includes(query)
        );
      });
    });
  }, [savedVrpFleetSearch, savedVrpFleets]);

  const closeLeftPanelForAnalytics = useCallback(() => {
    if (leftPanelOpen) onToggleLeftPanel?.();
  }, [leftPanelOpen, onToggleLeftPanel]);

  const openVrpAnalyticsPanel = useCallback(
    (fleetId: string) => {
      setVrpAnalyticsFleetId(fleetId);
      setSelectedSavedVrpFleetId(fleetId);
      setVrpAnalyticsPanelOpen(true);
      setVrpAnalyticsPanelExpanded(false);
      setSavedVrpFleetsPanelOpen(true);
      setSavedVehiclesPanelOpen(false);
      setSavedRoutesPanelOpen(false);
      closeLeftPanelForAnalytics();
    },
    [closeLeftPanelForAnalytics],
  );

  const expandVrpAnalyticsPanel = useCallback(() => {
    setVrpAnalyticsPanelOpen(true);
    setVrpAnalyticsPanelExpanded(true);
    setSavedVrpFleetsPanelOpen(false);
    setSavedVehiclesPanelOpen(false);
    setSavedRoutesPanelOpen(false);
    closeLeftPanelForAnalytics();
    if (panelOpen) {
      window.setTimeout(() => {
        onTogglePanel?.();
      }, 170);
    }
  }, [closeLeftPanelForAnalytics, onTogglePanel, panelOpen]);

  const vrpAnalyticsFleet = useMemo(
    () => savedVrpFleets.find((f) => f.id === vrpAnalyticsFleetId) ?? null,
    [savedVrpFleets, vrpAnalyticsFleetId],
  );

  const vrpAnalyticsHospitals = useMemo(
    () =>
      infraPoints
        .filter((p) => p.type === "hospital")
        .map((p) => ({
          id: p.id,
          lat: p.lat,
          lng: p.lng,
          name: p.name,
        })),
    [infraPoints],
  );

  const savedVrpFleetPanelWidth = "min(320px, calc(100vw - 24px))";
  const savedVrpFleetsVisible = panelOpen && savedVrpFleetsPanelOpen;
  const vrpAnalyticsPanelLeft = corridorInset(leftPanelOpen);
  const vrpAnalyticsPanelRight = vrpAnalyticsPanelExpanded
    ? corridorInset(panelOpen)
    : savedVrpFleetsVisible
      ? `calc(${floatingCatalogRight(panelOpen)} + ${savedVrpFleetPanelWidth} + 8px)`
      : floatingCatalogRight(panelOpen);

  return (
    <div
      className="relative w-full h-full"
      onMouseLeave={() => {
        if (turningHazardsPopupLeaveTimer.current) {
          clearTimeout(turningHazardsPopupLeaveTimer.current);
          turningHazardsPopupLeaveTimer.current = null;
        }
        setTurningHazardPopup(null);
        setTurnRestrictionPopup(null);
        const m = mapRef.current?.getMap();
        try {
          if (m) m.getCanvas().style.cursor = "";
        } catch {
          /* empty */
        }
      }}
    >
      <MapboxMap
        ref={mapRef}
        mapboxAccessToken={MAPBOX_TOKEN}
        initialViewState={{ ...LVIV_CENTER, zoom: 12, pitch: 0, bearing: 0 }}
        style={{
          width: "100%",
          height: "100%",
          cursor:
            routeStep === "idle" || routeStep === "done"
              ? "crosshair"
              : "crosshair",
        }}
        mapStyle={activeStyle.url}
        attributionControl={false}
        minZoom={10}
        maxZoom={20}
        onLoad={handleMapLoad}
        onClick={handleMapClick}
        onMouseMove={handleMapMouseMove}
        onZoom={(e) => {
          // Skip tiny changes (terrain and the drive camera nudge zoom every
          // frame); a re-render per frame is too much.
          const z = e.viewState.zoom;
          setMapZoom((prev) => (Math.abs(prev - z) < 0.05 ? prev : z));
        }}
        onMoveEnd={(e) => {
          const { longitude, latitude } = e.viewState;
          const clamped = clampCenterToBounds(longitude, latitude);
          if (clamped.lng !== longitude || clamped.lat !== latitude) {
            mapRef.current?.getMap().easeTo({
              center: [clamped.lng, clamped.lat],
              duration: 220,
              essential: true,
            });
          }
        }}
      >
        {styleReady && (
          <>
            {!isStandard && (
              <Layer
                id="sky"
                type="sky"
                paint={{
                  "sky-type": "atmosphere",
                  "sky-atmosphere-sun": isDark ? [0, 15] : [0, 75],
                  "sky-atmosphere-sun-intensity": isDark ? 3 : 12,
                }}
              />
            )}

            {dimMaskGeoJSON && (
              <Source id="lviv-dim-mask" type="geojson" data={dimMaskGeoJSON}>
                <Layer
                  id="lviv-dim-mask-fill"
                  type="fill"
                  paint={{
                    "fill-color": "#000",
                    "fill-opacity": isDark ? 0.55 : 0.28,
                  }}
                />
              </Source>
            )}

            {!isStandard && activeStyle.hasVectorBuildings && (
              <Layer
                id="3d-buildings"
                source="composite"
                {...{ "source-layer": "building" }}
                type="fill-extrusion"
                minzoom={13}
                filter={["==", "extrude", "true"]}
                paint={{
                  "fill-extrusion-color": buildingColor,
                  "fill-extrusion-height": ["get", "height"],
                  "fill-extrusion-base": ["get", "min_height"],
                  "fill-extrusion-opacity": is3D
                    ? isDark
                      ? 0.92
                      : 0.78
                    : isDark
                      ? 0.55
                      : 0.45,
                  "fill-extrusion-ambient-occlusion-intensity": 0.35,
                  "fill-extrusion-ambient-occlusion-wall-radius": 20,
                  "fill-extrusion-ambient-occlusion-ground-radius": 10,
                }}
              />
            )}

            {photoGround && activeStyle.id === "standard" && (
              <Source id="photo-ground" type="raster" url="mapbox://mapbox.satellite" tileSize={512}>
                <Layer
                  id="photo-ground-raster"
                  type="raster"
                  {...{ slot: "bottom" }}
                  paint={{
                    "raster-opacity": 1,
                    "raster-saturation": -0.05,
                    "raster-contrast": 0.06,
                    "raster-fade-duration": 200,
                  }}
                />
              </Source>
            )}

            {activeStyle.id === "standard-sat" && (
              // Standard Satellite has no 3D buildings of its own; extrude the
              // streets building footprints over the photo.
              <Source id="sat-buildings" type="vector" url="mapbox://mapbox.mapbox-streets-v8">
                <Layer
                  id="sat-buildings-3d"
                  type="fill-extrusion"
                  {...{ "source-layer": "building", slot: "middle" }}
                  minzoom={14}
                  filter={["all", ["==", ["get", "extrude"], "true"], ["!=", ["get", "underground"], "true"]]}
                  paint={{
                    "fill-extrusion-color": [
                      "interpolate", ["linear"], ["get", "height"],
                      0, "#c9b79c", 15, "#bfae95", 40, "#b3a792",
                    ],
                    "fill-extrusion-height": ["interpolate", ["linear"], ["zoom"], 14, 0, 15, ["get", "height"]],
                    "fill-extrusion-base": ["get", "min_height"],
                    "fill-extrusion-opacity": 0.82,
                    "fill-extrusion-vertical-gradient": true,
                    "fill-extrusion-ambient-occlusion-intensity": 0.45,
                    "fill-extrusion-ambient-occlusion-wall-radius": 6,
                    "fill-extrusion-ambient-occlusion-ground-radius": 12,
                    "fill-extrusion-emissive-strength": lightPreset === "night" ? 0.15 : 0,
                    "fill-extrusion-rounded-roof": true,
                  }}
                />
              </Source>
            )}

            {boundaryGeoJSON && (
              <Source id="lviv-boundary" type="geojson" data={boundaryGeoJSON}>
                <Layer
                  id="lviv-boundary-line"
                  type="line"
                  layout={{ "line-join": "round", "line-cap": "round" }}
                  paint={{
                    "line-color": isDark ? "#4ade80" : "#166534",
                    "line-width": 2.5,
                    "line-opacity": 0.85,
                    "line-dasharray": [3, 2],
                  }}
                />
              </Source>
            )}

            {showRoadPriority && (
              <Source
                id="rp-streets"
                type="vector"
                url="mapbox://mapbox.mapbox-streets-v8"
              >
                {ROAD_PRIORITY_LAYERS.flatMap(
                  ({ id, color, colorDark, classes, width }) => {
                    const activeColor = isDark ? colorDark : color;
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    const classFilter: any = [
                      "match",
                      ["get", "class"],
                      // eslint-disable-next-line @typescript-eslint/no-explicit-any
                      classes as any,
                      true,
                      false,
                    ];
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    const layerFilter: any = boundaryGeoJSON
                      ? ["all", classFilter, ["within", boundaryGeoJSON]]
                      : classFilter;
                    return [
                      isDark && (
                        <Layer
                          key={`${id}-glow`}
                          id={`${id}-glow`}
                          type="line"
                          {...{ "source-layer": "road" }}
                          filter={layerFilter}
                          layout={{ "line-join": "round", "line-cap": "round" }}
                          paint={
                            {
                              "line-color": activeColor,
                              "line-width": [
                                "interpolate",
                                ["linear"],
                                ["zoom"],
                                10,
                                width * 0.5 + 3,
                                14,
                                width + 4,
                                17,
                                width * 2.5 + 5,
                              ],
                              "line-opacity": 0.25,
                              "line-blur": 4,
                              "line-emissive-strength": 1,
                            } as Record<string, unknown>
                          }
                        />
                      ),
                      <Layer
                        key={id}
                        id={id}
                        type="line"
                        {...{ "source-layer": "road" }}
                        filter={layerFilter}
                        layout={{ "line-join": "round", "line-cap": "round" }}
                        paint={
                          {
                            "line-color": activeColor,
                            "line-width": [
                              "interpolate",
                              ["linear"],
                              ["zoom"],
                              10,
                              width * 0.5,
                              14,
                              width,
                              17,
                              width * 2.5,
                            ],
                            "line-opacity": isDark ? 1 : 0.92,
                            "line-emissive-strength": 1,
                          } as Record<string, unknown>
                        }
                      />,
                    ].filter(Boolean);
                  },
                )}
              </Source>
            )}

            {trafficEnabled &&
              !showRoadPriority &&
              trafficData &&
              hasIncidents && (
                <Source
                  id="traffic-incidents"
                  type="geojson"
                  data={trafficData}
                >
                  <Layer
                    id="traffic-lines-casing"
                    type="line"
                    filter={["==", ["geometry-type"], "LineString"]}
                    layout={{ "line-join": "round", "line-cap": "round" }}
                    paint={{
                      "line-color": isDark
                        ? "rgba(248,250,252,0.72)"
                        : "rgba(15,23,42,0.78)",
                      "line-width": isDark ? 7 : 5.8,
                      "line-opacity": 1,
                      "line-blur": 0.35,
                    }}
                  />
                  <Layer
                    id="traffic-lines"
                    type="line"
                    filter={["==", ["geometry-type"], "LineString"]}
                    layout={{ "line-join": "round", "line-cap": "round" }}
                    paint={{
                      "line-color": TOMTOM_COLOR_EXPR,
                      "line-width": isDark ? 4.4 : 3.6,
                      "line-opacity": isDark ? 0.96 : 0.94,
                      "line-emissive-strength": isDark ? 1.08 : 1,
                    }}
                  />
                  <Layer
                    id="traffic-points-ring"
                    type="circle"
                    filter={["==", ["geometry-type"], "Point"]}
                    paint={{
                      "circle-radius": [
                        "interpolate",
                        ["linear"],
                        ["zoom"],
                        10,
                        6.2,
                        14,
                        9.8,
                      ],
                      "circle-color": isDark
                        ? "rgba(248,250,252,0.82)"
                        : "rgba(15,23,42,0.8)",
                      "circle-opacity": 1,
                    }}
                  />
                  <Layer
                    id="traffic-points"
                    type="circle"
                    filter={["==", ["geometry-type"], "Point"]}
                    paint={{
                      "circle-radius": [
                        "interpolate",
                        ["linear"],
                        ["zoom"],
                        10,
                        5,
                        14,
                        9,
                      ],
                      "circle-color": TOMTOM_COLOR_EXPR,
                      "circle-stroke-width": isDark ? 1.45 : 1.25,
                      "circle-stroke-color": isDark
                        ? "rgba(248,250,252,0.92)"
                        : "rgba(255,255,255,0.95)",
                      "circle-opacity": 1,
                      "circle-emissive-strength": isDark ? 1.05 : 1,
                    }}
                  />
                </Source>
              )}

            {showWeightWays && !showRoadPriority && weightWaysGeoJSON && (
              <Source id="weight-ways" type="geojson" data={weightWaysGeoJSON}>
                <Layer
                  id="weight-ways-glow"
                  type="line"
                  layout={{ "line-join": "round", "line-cap": "round" }}
                  paint={{
                    "line-color": ["get", "color"],
                    "line-width": isDark ? 16 : 14,
                    "line-opacity": isDark ? 0.34 : 0.2,
                    "line-blur": isDark ? 5 : 4,
                    "line-emissive-strength": isDark ? 1.25 : 1,
                  }}
                />
                <Layer
                  id="weight-ways-casing"
                  type="line"
                  layout={{ "line-join": "round", "line-cap": "round" }}
                  paint={{
                    "line-color": isDark ? "#ffffff" : "#ffffff",
                    "line-width": 8,
                    "line-opacity": isDark ? 0.35 : 0.55,
                  }}
                />
                <Layer
                  id="weight-ways-line"
                  type="line"
                  layout={{ "line-join": "round", "line-cap": "round" }}
                  paint={{
                    "line-color": ["get", "color"],
                    "line-width": isDark ? 5.5 : 5,
                    "line-opacity": isDark ? 1 : 0.95,
                    "line-emissive-strength": isDark ? 1.2 : 1,
                  }}
                />
              </Source>
            )}

            {showWidthLimitWays &&
              !showRoadPriority &&
              widthLimitWaysGeoJSON && (
                <Source
                  id="width-limit-ways"
                  type="geojson"
                  data={widthLimitWaysGeoJSON}
                >
                  <Layer
                    id="width-limit-ways-glow"
                    type="line"
                    layout={{ "line-join": "round", "line-cap": "round" }}
                    paint={{
                      "line-color": ["get", "color"],
                      "line-width": isDark ? 15 : 13,
                      "line-opacity": isDark ? 0.3 : 0.22,
                      "line-blur": 4,
                      "line-emissive-strength": isDark ? 1.1 : 1,
                    }}
                  />
                  <Layer
                    id="width-limit-ways-casing"
                    type="line"
                    layout={{ "line-join": "round", "line-cap": "round" }}
                    paint={{
                      "line-color": isDark ? "#ffffff" : "#ffffff",
                      "line-width": 7.5,
                      "line-opacity": isDark ? 0.3 : 0.45,
                    }}
                  />
                  <Layer
                    id="width-limit-ways-line"
                    type="line"
                    layout={{ "line-join": "round", "line-cap": "round" }}
                    paint={{
                      "line-color": ["get", "color"],
                      "line-width": isDark ? 4.2 : 4,
                      "line-opacity": 0.95,
                      "line-emissive-strength": isDark ? 1.05 : 1,
                    }}
                  />
                </Source>
              )}

            {showHeightLimitWays &&
              !showRoadPriority &&
              heightLimitWaysGeoJSON && (
                <Source
                  id="height-limit-ways"
                  type="geojson"
                  data={heightLimitWaysGeoJSON}
                >
                  <Layer
                    id="height-limit-ways-glow"
                    type="line"
                    layout={{ "line-join": "round", "line-cap": "round" }}
                    paint={{
                      "line-color": ["get", "color"],
                      "line-width": isDark ? 15 : 13,
                      "line-opacity": isDark ? 0.3 : 0.22,
                      "line-blur": 4,
                      "line-emissive-strength": isDark ? 1.1 : 1,
                    }}
                  />
                  <Layer
                    id="height-limit-ways-casing"
                    type="line"
                    layout={{ "line-join": "round", "line-cap": "round" }}
                    paint={{
                      "line-color": isDark ? "#ffffff" : "#ffffff",
                      "line-width": 7.5,
                      "line-opacity": isDark ? 0.3 : 0.45,
                    }}
                  />
                  <Layer
                    id="height-limit-ways-line"
                    type="line"
                    layout={{ "line-join": "round", "line-cap": "round" }}
                    paint={{
                      "line-color": ["get", "color"],
                      "line-width": isDark ? 4.2 : 4,
                      "line-opacity": 0.95,
                      "line-emissive-strength": isDark ? 1.05 : 1,
                    }}
                  />
                </Source>
              )}

            {showBridges && !showRoadPriority && bridgesGeoJSON && (
              <Source id="bridges" type="geojson" data={bridgesGeoJSON}>
                <Layer
                  id="bridges-glow"
                  type="line"
                  layout={{ "line-join": "round", "line-cap": "round" }}
                  paint={{
                    "line-color": isDark ? "#fca5a5" : "#b91c1c",
                    "line-width": 14,
                    "line-opacity": 0.18,
                    "line-blur": 4,
                  }}
                />
                <Layer
                  id="bridges-casing"
                  type="line"
                  layout={{ "line-join": "round", "line-cap": "round" }}
                  paint={{
                    "line-color": isDark ? "#ffffff" : "#fff7ed",
                    "line-width": 8,
                    "line-opacity": 0.7,
                  }}
                />
                <Layer
                  id="bridges-line"
                  type="line"
                  layout={{ "line-join": "round", "line-cap": "round" }}
                  paint={{
                    "line-color": [
                      "step",
                      ["zoom"],
                      isDark ? "#f97316" : "#ea580c",
                      14.5,
                      [
                        "case",
                        ["==", ["get", "specialTwinTone"], 2],
                        isDark ? "#fdba74" : "#fb923c",
                        isDark ? "#f97316" : "#ea580c",
                      ],
                    ],
                    "line-width": 4.5,
                    "line-opacity": 0.95,
                  }}
                />
              </Source>
            )}

            <RouteDriveLayers drive={drive} color={routeLineColor} isDark={isDark} />

            {routeGeoJSON && (
              <MapRouteLineSource
                sourceId="route"
                data={{
                  type: "Feature",
                  geometry: routeGeoJSON,
                  properties: {},
                }}
                lineColor={routeLineColor}
                isDark={isDark}
              />
            )}

            {/* The car's way: a grey dashed line under the real route. */}
            {routeGeoJSON && !drive.active && (
              <RouteBaselineLayer
                detour={routeDetour}
                beforeId="route-glow"
                isDark={isDark}
                language={language}
                overlayStyle={overlayStyle}
              />
            )}

            {/* After the route line, so the closed section and signs sit on top. */}
            <RouteBlockersLayer
              blockers={routeBlockers}
              detour={routeDetour}
              activeId={blockerId}
              onSelect={setBlockerId}
              isDark={isDark}
              language={language}
              overlayStyle={overlayStyle}
              show3D={is3D || drive.active}
            />

            {vrpRoutesGeoJSON && (
              <MapRouteLineSource
                sourceId="vrp-routes"
                data={vrpRoutesGeoJSON}
                lineColor={["get", "lineColor"]}
                isDark={isDark}
              />
            )}

            {algorithm === "google" && googleAltRoutesGeoJSON && (
              <Source
                id="google-alt-routes"
                type="geojson"
                data={googleAltRoutesGeoJSON}
              >
                <Layer
                  id="google-alt-routes-line"
                  type="line"
                  layout={{ "line-join": "round", "line-cap": "round" }}
                  paint={{
                    "line-color": [
                      "match",
                      ["get", "alt_index"],
                      0,
                      isDark ? "#f97316" : "#ea580c", // orange
                      1,
                      isDark ? "#8b5cf6" : "#7c3aed", // violet
                      2,
                      isDark ? "#22d3ee" : "#0891b2", // cyan
                      isDark ? "#f59e0b" : "#d97706",
                    ],
                    "line-width": 5,
                    "line-opacity": 0.5,
                    "line-dasharray": [3, 2],
                    "line-emissive-strength": isDark ? 1.1 : 0.8,
                  }}
                />
              </Source>
            )}

            {algorithm === "google" &&
              googleAltBadges.map((badge) => {
                const badgeScale = Math.max(0.64, Math.min(1, mapZoom / 14));
                const color = badge.is_primary
                  ? isDark
                    ? "#34d399"
                    : "#059669"
                  : badge.alt_index === 0
                    ? isDark
                      ? "#f97316"
                      : "#ea580c"
                    : badge.alt_index === 1
                      ? isDark
                        ? "#8b5cf6"
                        : "#7c3aed"
                      : isDark
                        ? "#22d3ee"
                        : "#0891b2";
                const minsRounded = Math.round(badge.duration_sec / 60);
                const distKm = badge.distance_m / 1000;
                const timeLabel =
                  badge.duration_sec < 60
                    ? language === "en"
                      ? "<1 min"
                      : "<1 хв"
                    : `${Math.max(1, minsRounded)} ${language === "en" ? "min" : "хв"}`;
                const distLabel =
                  distKm < 0.1
                    ? `<0.1 ${language === "en" ? "km" : "км"}`
                    : `${distKm.toFixed(1)} ${language === "en" ? "km" : "км"}`;
                return (
                  <Marker
                    key={badge.id}
                    longitude={badge.lng}
                    latitude={badge.lat}
                    anchor="bottom"
                  >
                    <div
                      className="flex flex-col items-center"
                      style={{
                        transform: `translateY(-2px) scale(${badgeScale})`,
                      }}
                    >
                      <div
                        className="px-2.5 py-1.5 rounded-md text-[13px] font-semibold whitespace-nowrap leading-tight"
                        style={{
                          background: isDark
                            ? "rgba(10,10,10,0.9)"
                            : "rgba(255,255,255,0.97)",
                          color,
                          border: `1px solid ${color}aa`,
                          boxShadow: "0 2px 12px rgba(0,0,0,0.2)",
                        }}
                      >
                        <div className="text-center">{timeLabel}</div>
                        <div className="text-center opacity-90">
                          {distLabel}
                        </div>
                      </div>
                      <div
                        style={{
                          width: 10,
                          height: 10,
                          marginTop: -1,
                          marginBottom: -5,
                          background: isDark
                            ? "rgba(10,10,10,0.9)"
                            : "rgba(255,255,255,0.97)",
                          borderLeft: `1px solid ${color}aa`,
                          borderBottom: `1px solid ${color}aa`,
                          transform: "rotate(-45deg)",
                        }}
                      />
                    </div>
                  </Marker>
                );
              })}

            {algorithm === "google" && googleTrafficGeoJSON && (
              <Source
                id="google-traffic-segments"
                type="geojson"
                data={googleTrafficGeoJSON}
              >
                <Layer
                  id="google-traffic-segments-line"
                  type="line"
                  layout={{ "line-join": "round", "line-cap": "round" }}
                  paint={{
                    "line-color": [
                      "match",
                      ["get", "speed"],
                      "NORMAL",
                      "#22c55e",
                      "SLOW",
                      "#f59e0b",
                      "TRAFFIC_JAM",
                      "#ef4444",
                      "#3b82f6",
                    ],
                    "line-width": 6,
                    "line-opacity": 0.92,
                    "line-emissive-strength": isDark ? 1.25 : 0.9,
                  }}
                />
              </Source>
            )}

            {showTurningHazards &&
              !DISABLE_TURN_GEOMETRY_MAP_UI &&
              turnGeometryVehicleReady &&
              !showRoadPriority &&
              turnGeometryGeoJSON &&
              turnGeometryGeoJSON.features.length > 0 && (
                <Source
                  id="turn-geometry"
                  type="geojson"
                  data={turnGeometryGeoJSON}
                  cluster
                  clusterMaxZoom={14}
                  clusterRadius={44}
                >
                  <Layer
                    id="turn-geometry-clusters"
                    type="circle"
                    filter={["has", "point_count"]}
                    paint={{
                      "circle-color": isDark ? "#f59e0b" : "#d97706",
                      "circle-radius": [
                        "step",
                        ["get", "point_count"],
                        16,
                        25,
                        20,
                        100,
                        24,
                        750,
                        28,
                      ],
                      "circle-stroke-width": isDark ? 2 : 1.2,
                      "circle-stroke-color": "rgba(255,255,255,0.9)",
                      "circle-opacity": 0.92,
                      "circle-emissive-strength": isDark ? 1.2 : 1,
                    }}
                  />
                  <Layer
                    id="turn-geometry-cluster-count"
                    type="symbol"
                    filter={["has", "point_count"]}
                    layout={{
                      "text-field": "{point_count_abbreviated}",
                      "text-size": 11,
                    }}
                    paint={{
                      "text-color": isDark ? "#1a1a1e" : "#422006",
                    }}
                  />
                  <Layer
                    id="turn-geometry-circles"
                    type="circle"
                    filter={[
                      "all",
                      ["!", ["has", "point_count"]],
                      ["==", ["geometry-type"], "Point"],
                    ]}
                    paint={
                      {
                        "circle-radius": isDark
                          ? [
                              "interpolate",
                              ["linear"],
                              ["zoom"],
                              10,
                              3.2,
                              13,
                              5.2,
                              16,
                              7.2,
                            ]
                          : [
                              "interpolate",
                              ["linear"],
                              ["zoom"],
                              10,
                              2.5,
                              13,
                              4,
                              16,
                              5.5,
                            ],
                        "circle-color": isDark ? "#f59e0b" : "#d97706",
                        "circle-stroke-width": isDark ? 2 : 1.2,
                        "circle-stroke-color": isDark
                          ? "rgba(255,255,255,0.92)"
                          : "rgba(255,255,255,0.9)",
                        "circle-opacity": 1,
                        "circle-emissive-strength": isDark ? 1.3 : 1,
                      } as Record<string, unknown>
                    }
                  />
                </Source>
              )}

            {showTurnRestrictions &&
              !showRoadPriority &&
              turnPdrGeoJSON &&
              turnPdrGeoJSON.features.length > 0 && (
                <Source id="turn-pdr" type="geojson" data={turnPdrGeoJSON}>
                  <Layer
                    id="turn-pdr-circles"
                    type="circle"
                    filter={["==", ["geometry-type"], "Point"]}
                    paint={{
                      "circle-radius": [
                        "interpolate",
                        ["linear"],
                        ["zoom"],
                        10,
                        2.5,
                        13,
                        4,
                        16,
                        5.5,
                      ],
                      "circle-color": isDark ? "#f87171" : "#dc2626",
                      "circle-stroke-width": isDark ? 1.8 : 1.2,
                      "circle-stroke-color": "rgba(255,255,255,0.9)",
                      "circle-opacity": 0.95,
                      "circle-emissive-strength": isDark ? 1.2 : 1,
                    }}
                  />
                </Source>
              )}

            {activeTurnRestrictionWaysGeoJSON && (
              <Source
                id="active-turn-restriction-ways"
                type="geojson"
                data={activeTurnRestrictionWaysGeoJSON}
              >
                <Layer
                  id="active-turn-restriction-ways-glow"
                  type="line"
                  layout={{ "line-join": "round", "line-cap": "round" }}
                  paint={{
                    "line-color": [
                      "match",
                      ["get", "kind"],
                      "from",
                      isDark ? "#f59e0b" : "#d97706",
                      isDark ? "#22c55e" : "#15803d",
                    ],
                    "line-width": isDark ? 14 : 12,
                    "line-opacity": isDark ? 0.28 : 0.18,
                    "line-blur": 5,
                  }}
                />
                <Layer
                  id="active-turn-restriction-ways-line"
                  type="line"
                  layout={{ "line-join": "round", "line-cap": "round" }}
                  paint={{
                    "line-color": [
                      "match",
                      ["get", "kind"],
                      "from",
                      isDark ? "#fbbf24" : "#b45309",
                      isDark ? "#4ade80" : "#166534",
                    ],
                    "line-width": isDark ? 4.8 : 4.4,
                    "line-opacity": 0.97,
                    "line-emissive-strength": isDark ? 1.25 : 1,
                  }}
                />
              </Source>
            )}

            {showTrafficSignals &&
              !showRoadPriority &&
              trafficSignalsGeoJSON && (
                <Source
                  id="traffic-signals"
                  type="geojson"
                  data={trafficSignalsGeoJSON}
                >
                  <Layer
                    id="traffic-signals-halo"
                    type="circle"
                    filter={["==", ["geometry-type"], "Point"]}
                    paint={{
                      "circle-radius": [
                        "interpolate",
                        ["linear"],
                        ["zoom"],
                        10,
                        5.5,
                        13,
                        8.5,
                        16,
                        12,
                      ],
                      "circle-color": isDark
                        ? "rgba(59,130,246,0.22)"
                        : "rgba(37,99,235,0.16)",
                      "circle-blur": 1,
                    }}
                  />
                  <Layer
                    id="traffic-signals-core"
                    type="circle"
                    filter={["==", ["geometry-type"], "Point"]}
                    paint={{
                      "circle-radius": [
                        "interpolate",
                        ["linear"],
                        ["zoom"],
                        10,
                        2.6,
                        13,
                        3.8,
                        16,
                        5,
                      ],
                      "circle-color": isDark ? "#60a5fa" : "#2563eb",
                      "circle-stroke-width": 1.4,
                      "circle-stroke-color": isDark
                        ? "rgba(255,255,255,0.9)"
                        : "rgba(255,255,255,0.85)",
                      "circle-emissive-strength": isDark ? 1.1 : 1,
                    }}
                  />
                  <Layer
                    id="traffic-signals-icon"
                    type="symbol"
                    filter={["==", ["geometry-type"], "Point"]}
                    layout={{
                      "text-field": "🚦",
                      "text-font": ["Arial Unicode MS Regular"],
                      "text-size": [
                        "interpolate",
                        ["linear"],
                        ["zoom"],
                        10,
                        15,
                        13,
                        20,
                        16,
                        24,
                      ],
                      "text-allow-overlap": true,
                      "text-ignore-placement": true,
                    }}
                    paint={{
                      "text-halo-color": isDark
                        ? "rgba(15,23,42,0.95)"
                        : "rgba(255,255,255,0.95)",
                      "text-halo-width": 1.35,
                      "text-halo-blur": 0.2,
                    }}
                  />
                </Source>
              )}
          </>
        )}

        {showTrafficSignals &&
          !showRoadPriority &&
          trafficSignalsGeoJSON &&
          trafficSignalsGeoJSON.features.map((feature, idx) => {
            const geom = feature.geometry;
            if (!geom || geom.type !== "Point") return null;
            const [lng, lat] = geom.coordinates as [number, number];
            return (
              <Marker
                key={`sig-emoji-${String(feature.id ?? idx)}`}
                longitude={lng}
                latitude={lat}
                anchor="center"
              >
                <div
                  style={{
                    fontSize: mapZoom >= 15 ? 20 : mapZoom >= 13 ? 17 : 14,
                    lineHeight: 1,
                    filter: isDark
                      ? "drop-shadow(0 0 2px rgba(15,23,42,0.95))"
                      : "drop-shadow(0 0 2px rgba(255,255,255,0.95))",
                    userSelect: "none",
                    pointerEvents: "none",
                  }}
                  aria-hidden
                >
                  🚦
                </div>
              </Marker>
            );
          })}

        {!showRoadPriority &&
          (infraFilter.size > 0 || vrpMapInfraMounted) &&
          infraPoints
            .filter((p) => {
              if (infraFilter.has(p.type)) return true;
              return vrpMapInfraMounted && isVrpMapInfraType(p.type);
            })
            .sort((a, b) => {
              if (a.type === b.type) return 0;
              return a.type === "hub" ? 1 : -1;
            })
            .map((p) => {
              const vrpAnimated =
                vrpMapInfraMounted && isVrpMapInfraType(p.type);
              const markerOpacity = vrpAnimated
                ? vrpMapInfraVisible
                  ? 1
                  : 0
                : 1;
              const markerScale = vrpAnimated
                ? vrpMapInfraVisible
                  ? 1
                  : 0.9
                : 1;
              const fadeMs = vrpMapInfraVisible
                ? VRP_MAP_INFRA_FADE_IN_MS
                : VRP_MAP_INFRA_FADE_OUT_MS;

              return (
                <Marker
                  key={p.id}
                  longitude={p.lng}
                  latitude={p.lat}
                  anchor={
                    p.type === "hub"
                      ? hubMarkerSize(mapZoom) === "full"
                        ? "bottom"
                        : "center"
                      : "center"
                  }
                  offset={
                    p.type === "hub" && hubMarkerSize(mapZoom) === "full"
                      ? [0, 4]
                      : [0, 0]
                  }
                  onClick={(e) => {
                    if (vrpAnimated && markerOpacity < 0.5) return;
                    e.originalEvent.stopPropagation();
                    if (hubPickVehicleId && p.type === "hub") {
                      if (
                        hubHasFleetCapacity(vrpFleet, p.id, hubPickVehicleId)
                      ) {
                        assignFleetHub(hubPickVehicleId, p.id);
                      }
                      return;
                    }
                    setInfraPopup(p);
                    setWidthLimitPopup(null);
                    setHeightLimitPopup(null);
                    setIncidentPopup(null);
                  }}
                >
                  <div
                    style={{
                      opacity: markerOpacity,
                      transform: `scale(${markerScale})`,
                      transition: vrpAnimated
                        ? `opacity ${fadeMs}ms ${SIDEBAR_MOTION_EASE}, transform ${fadeMs}ms ${SIDEBAR_MOTION_EASE}`
                        : undefined,
                      pointerEvents: markerOpacity > 0.08 ? "auto" : "none",
                      willChange: vrpAnimated
                        ? "opacity, transform"
                        : undefined,
                    }}
                  >
                    <InfraMarker
                      point={p}
                      zoom={mapZoom}
                      isDark={isDark}
                      hubHighlighted={!!hubPickVehicleId && p.type === "hub"}
                      visitStop={
                        p.type === "hospital"
                          ? vrpHospitalVisitStops[p.id]
                          : undefined
                      }
                      fleetAtHub={
                        p.type === "hub"
                          ? vehiclesAtHub(vrpFleet, p.id)
                          : undefined
                      }
                      selectedFleetId={selectedFleetId}
                      fleetSolving={vrpSolving}
                      fleetIndexById={vrpFleetIndexById}
                      onFleetVehicleClick={(id) => {
                        setSelectedFleetId((cur) => (cur === id ? null : id));
                        setInfraPopup(null);
                      }}
                    />
                  </div>
                </Marker>
              );
            })}

        {infraPopup && (
          <Popup
            longitude={infraPopup.lng}
            latitude={infraPopup.lat}
            anchor="bottom"
            offset={16}
            closeButton={false}
            onClose={() => setInfraPopup(null)}
          >
            <InfraPopupContent
              p={infraPopup}
              isDark={isDark}
              onClose={() => setInfraPopup(null)}
            />
          </Popup>
        )}

        {showBridges &&
          !showRoadPriority &&
          bridgesToShow.map((b) => (
            <Marker
              key={`br-${b.id}`}
              longitude={b.center[0]}
              latitude={b.center[1]}
              anchor="center"
              onClick={(e) => {
                e.originalEvent.stopPropagation();
                setBridgePopup(b);
                setWeightWayPopup(null);
                setWidthLimitPopup(null);
                setHeightLimitPopup(null);
                setInfraPopup(null);
                setIncidentPopup(null);
              }}
            >
              <BridgeCenterMarker isDark={isDark} />
            </Marker>
          ))}

        {bridgePopup && (
          <Popup
            longitude={bridgePopup.center[0]}
            latitude={bridgePopup.center[1]}
            anchor="bottom"
            offset={14}
            closeButton={false}
            onClose={() => setBridgePopup(null)}
          >
            <BridgePopupContent
              b={bridgePopup}
              isDark={isDark}
              onClose={() => setBridgePopup(null)}
            />
          </Popup>
        )}

        {showWeightWays &&
          !showRoadPriority &&
          weightWays.map((w) => (
            <Marker
              key={`ww-${w.id}`}
              longitude={w.center[0]}
              latitude={w.center[1]}
              anchor="center"
              onClick={(e) => {
                e.originalEvent.stopPropagation();
                setWeightWayPopup(w);
                setWidthLimitPopup(null);
                setHeightLimitPopup(null);
                setBridgePopup(null);
                setInfraPopup(null);
                setIncidentPopup(null);
              }}
            >
              <WeightWayCenterMarker
                w={w}
                isDark={isDark}
                bridgeViewActive={showBridges}
              />
            </Marker>
          ))}

        {weightWayPopup && (
          <Popup
            longitude={weightWayPopup.center[0]}
            latitude={weightWayPopup.center[1]}
            anchor="bottom"
            offset={14}
            closeButton={false}
            onClose={() => setWeightWayPopup(null)}
          >
            <WeightWayPopupContent
              w={weightWayPopup}
              isDark={isDark}
              onClose={() => setWeightWayPopup(null)}
            />
          </Popup>
        )}

        {whClusters.map((c) => (
          <Marker
            key={`whc-${c.key}`}
            longitude={c.center[0]}
            latitude={c.center[1]}
            anchor="center"
          >
            <div
              style={{
                display: "flex",
                flexDirection: c.items.length > 2 ? "column" : "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 3,
              }}
            >
              {c.items.map((it) =>
                it.kind === "width" ? (
                  <div
                    key={`wl-${it.w.id}`}
                    role="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setWidthLimitPopup(it.w);
                      setHeightLimitPopup(null);
                      setTurningHazardPopup(null);
                      setWeightWayPopup(null);
                      setBridgePopup(null);
                      setInfraPopup(null);
                      setIncidentPopup(null);
                    }}
                    style={{ cursor: "pointer", lineHeight: 0 }}
                  >
                    <WidthLimitCenterMarker w={it.w} isDark={isDark} />
                  </div>
                ) : (
                  <div
                    key={`hl-${it.w.id}`}
                    role="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setHeightLimitPopup(it.w);
                      setWidthLimitPopup(null);
                      setTurningHazardPopup(null);
                      setWeightWayPopup(null);
                      setBridgePopup(null);
                      setInfraPopup(null);
                      setIncidentPopup(null);
                    }}
                    style={{ cursor: "pointer", lineHeight: 0 }}
                  >
                    <HeightLimitCenterMarker w={it.w} isDark={isDark} />
                  </div>
                ),
              )}
            </div>
          </Marker>
        ))}

        {whSolos.map((it) =>
          it.kind === "width" ? (
            <Marker
              key={`wl-${it.w.id}`}
              longitude={it.w.center[0]}
              latitude={it.w.center[1]}
              anchor="center"
              onClick={(e) => {
                e.originalEvent.stopPropagation();
                setWidthLimitPopup(it.w);
                setHeightLimitPopup(null);
                setTurningHazardPopup(null);
                setWeightWayPopup(null);
                setBridgePopup(null);
                setInfraPopup(null);
                setIncidentPopup(null);
              }}
            >
              <WidthLimitCenterMarker w={it.w} isDark={isDark} />
            </Marker>
          ) : (
            <Marker
              key={`hl-${it.w.id}`}
              longitude={it.w.center[0]}
              latitude={it.w.center[1]}
              anchor="center"
              onClick={(e) => {
                e.originalEvent.stopPropagation();
                setHeightLimitPopup(it.w);
                setWidthLimitPopup(null);
                setTurningHazardPopup(null);
                setWeightWayPopup(null);
                setBridgePopup(null);
                setInfraPopup(null);
                setIncidentPopup(null);
              }}
            >
              <HeightLimitCenterMarker w={it.w} isDark={isDark} />
            </Marker>
          ),
        )}

        {widthLimitPopup && (
          <Popup
            longitude={widthLimitPopup.center[0]}
            latitude={widthLimitPopup.center[1]}
            anchor="bottom"
            offset={14}
            closeButton={false}
            onClose={() => {
              setWidthLimitPopup(null);
              setHeightLimitPopup(null);
            }}
          >
            <WidthLimitPopupContent
              w={widthLimitPopup}
              isDark={isDark}
              onClose={() => {
                setWidthLimitPopup(null);
                setHeightLimitPopup(null);
              }}
            />
          </Popup>
        )}

        {heightLimitPopup && (
          <Popup
            longitude={heightLimitPopup.center[0]}
            latitude={heightLimitPopup.center[1]}
            anchor="bottom"
            offset={14}
            closeButton={false}
            onClose={() => setHeightLimitPopup(null)}
          >
            <HeightLimitPopupContent
              w={heightLimitPopup}
              isDark={isDark}
              onClose={() => setHeightLimitPopup(null)}
            />
          </Popup>
        )}

        {turningHazardPopup && (
          <Popup
            longitude={turningHazardPopup.lng}
            latitude={turningHazardPopup.lat}
            anchor="bottom"
            offset={12}
            closeButton={false}
            onClose={() => setTurningHazardPopup(null)}
          >
            <div
              className="rounded-xl px-3 py-2.5 text-xs max-w-[260px]"
              style={overlayStyle}
            >
              <div className="font-semibold mb-0.5">
                {language === "en"
                  ? "Turn not possible (geometry)"
                  : "Поворот неможливий (геометрія)"}
              </div>
              <div
                className="font-mono text-[11px] opacity-95 space-y-0.5"
                style={{ color: isDark ? "#fbbf24" : "#b45309" }}
              >
                <div>
                  R<sub>min</sub> {language === "en" ? "(vehicle)" : "(ТЗ)"}:{" "}
                  {turningHazardPopup.R_min.toFixed(1)} m
                </div>
                <div>
                  R<sub>need</sub> {language === "en" ? "(corner)" : "(кут)"}:{" "}
                  {turningHazardPopup.R_needed.toFixed(1)} m
                </div>
                {turningHazardPopup.R_min_source ? (
                  <div className="text-[10px] opacity-80 font-sans">
                    {turningHazardPopup.R_min_source}
                  </div>
                ) : null}
              </div>
              <p className="mt-2 text-[10px] opacity-80 leading-relaxed">
                {language === "en"
                  ? "Orange markers show intersections where the selected vehicle cannot fit this turn. Other turns are not drawn (only problem spots)."
                  : "Помаранчеві точки — перехрестя, де обране ТЗ не вміщається в поворот. Інші повороти на карті не показуються (лише проблемні місця)."}
              </p>
            </div>
          </Popup>
        )}

        {turnRestrictionPopup && (
          <Popup
            longitude={turnRestrictionPopup.lng}
            latitude={turnRestrictionPopup.lat}
            anchor="bottom"
            offset={12}
            closeButton={false}
            onClose={() => setTurnRestrictionPopup(null)}
          >
            <div
              className="rounded-xl px-3 py-2.5 text-xs max-w-[280px]"
              style={overlayStyle}
            >
              <div className="font-semibold mb-0.5">
                {language === "en" ? "PDR / rules" : "ПДР / правила"}
              </div>
              <div
                className="font-mono text-[11px] opacity-95"
                style={{ color: isDark ? "#fca5a5" : "#b91c1c" }}
              >
                {turnRestrictionPopup.label}
              </div>
              {turnRestrictionPopup.fromWayGeometry ? (
                <div className="mt-2 text-[10px] opacity-80 leading-relaxed">
                  {language === "en"
                    ? "Orange line marks incoming direction. Green line marks the branch constrained by the sign."
                    : "Помаранчева лінія показує вхідний напрямок. Зелена — гілку, щодо якої діє обмеження."}
                </div>
              ) : (
                <div className="mt-2 text-[10px] opacity-80 leading-relaxed">
                  {language === "en"
                    ? "Turn marked as forbidden by rules in the routing turn graph (turn_data)."
                    : "Поворот позначено як заборонений правилами у графі поворотів (turn_data)."}
                </div>
              )}
            </div>
          </Popup>
        )}

        {showWeightWays &&
          !showRoadPriority &&
          !showBridges &&
          weightBridges.map(({ b, eff }) => (
            <Marker
              key={`ww-br-${b.id}`}
              longitude={b.center[0]}
              latitude={b.center[1]}
              anchor="center"
              onClick={(e) => {
                e.originalEvent.stopPropagation();
                setBridgePopup(b);
                setWeightWayPopup(null);
                setWidthLimitPopup(null);
                setHeightLimitPopup(null);
                setInfraPopup(null);
                setIncidentPopup(null);
              }}
            >
              <WeightBadgeMarker
                tons={eff.tons}
                isDark={isDark}
                dashed={eff.fromDefault}
                variant="bridge"
              />
            </Marker>
          ))}

        {routeStart && (
          <Marker
            longitude={routeStart[0]}
            latitude={routeStart[1]}
            anchor="bottom"
          >
            <svg width="30" height="40" viewBox="0 0 30 40" fill="none">
              <path
                d="M15 1C7.268 1 1 7.268 1 15c0 10.7 14 22.8 14 22.8S29 25.7 29 15C29 7.268 22.732 1 15 1z"
                fill="#10b981"
                stroke="#065f46"
                strokeWidth="1.2"
              />
              <circle cx="15" cy="15" r="7" fill="white" />
              <text
                x="15"
                y="18"
                textAnchor="middle"
                fontSize="8.5"
                fontWeight="700"
                fill="#047857"
                fontFamily="Arial, sans-serif"
              >
                S
              </text>
            </svg>
          </Marker>
        )}

        {routeEnd && (
          <Marker
            longitude={routeEnd[0]}
            latitude={routeEnd[1]}
            anchor="bottom"
          >
            <svg width="30" height="40" viewBox="0 0 30 40" fill="none">
              <path
                d="M15 1C7.268 1 1 7.268 1 15c0 10.7 14 22.8 14 22.8S29 25.7 29 15C29 7.268 22.732 1 15 1z"
                fill={
                  algorithm === "astar"
                    ? "#06b6d4"
                    : algorithm === "google"
                      ? "#f59e0b"
                      : "#3b82f6"
                }
                stroke={
                  algorithm === "astar"
                    ? "#0e7490"
                    : algorithm === "google"
                      ? "#b45309"
                      : "#1d4ed8"
                }
                strokeWidth="1.2"
              />
              <circle cx="15" cy="15" r="7" fill="white" />
              <path
                d="M13 11.5v8.2M13 11.5h5l-1.8 2.2L18 16h-5"
                stroke={
                  algorithm === "astar"
                    ? "#0e7490"
                    : algorithm === "google"
                      ? "#b45309"
                      : "#1d4ed8"
                }
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </Marker>
        )}

        {incidentPopup && (
          <Popup
            longitude={incidentPopup.lng}
            latitude={incidentPopup.lat}
            anchor="bottom"
            offset={12}
            closeButton={false}
            onClose={() => setIncidentPopup(null)}
          >
            <IncidentPopupContent
              p={incidentPopup}
              isDark={isDark}
              language={language === "en" ? "en" : "uk"}
              onClose={() => setIncidentPopup(null)}
            />
          </Popup>
        )}
      </MapboxMap>

      <RoutePanel
        step={routeStep}
        info={routeInfo}
        algorithm={algorithm}
        panelOpen={panelOpen}
        isDark={isDark}
        overlayStyle={overlayStyle}
        routePickingActive={isRoutePicking}
        onClear={requestClearRoute}
        warnings={routeWarnings}
        vehicle={vehicleParams}
        blockers={routeBlockers}
        detour={routeDetour}
        detourPending={routeBaselinePending}
        onShowBlocker={showBlocker}
        graphRouteUsesTraffic={graphRouteUsesTraffic}
        driveButton={
          routeGeoJSON && !drive.active ? (
            <RouteDriveButton
              onClick={drive.start}
              language={language}
              color={routeLineColor}
            />
          ) : null
        }
        driveControls={
          <RouteDriveControls
            drive={drive}
            isDark={isDark}
            overlayStyle={overlayStyle}
            language={language}
            color={routeLineColor}
            look={driveLook}
          />
        }
      />

      {driveBlockerAhead && (
        <DriveBlockerAlert
          blocker={driveBlockerAhead.blocker}
          aheadM={driveBlockerAhead.aheadM}
          isDark={isDark}
          overlayStyle={overlayStyle}
          language={language}
          onShow={() => showBlocker(driveBlockerAhead.blocker.r.id)}
        />
      )}

      <VrpSolvingOverlay
        active={vrpSolving}
        isDark={isDark}
        language={language}
        overlayStyle={overlayStyle}
        panelOpen={panelOpen}
        fleetCount={vrpFleet.length}
        hospitalCount={vrpHospitalCount}
        routingAlg={vrpRoutingAlg}
        solver={vrpSolver}
        gaInitMode={vrpGaInitMode}
        progress={vrpSolveProgress}
        routesOnMap={vrpSolving && vrpRoutes.length > 0}
        onCancel={cancelVrpSolve}
      />
      {!vrpSolving && vrpResultInfo && !vrpError && vrpRoutes.length > 0 && (
        <VrpResultPanel
          solverLabel={vrpResultInfo.solverLabel}
          routingAlg={vrpResultInfo.routingAlg}
          hospitalsCovered={vrpResultInfo.hospitalsCovered}
          hospitalsTotal={vrpResultInfo.hospitalsTotal}
          totalCostSec={vrpResultInfo.totalCostSec}
          elapsedMs={vrpResultInfo.elapsedMs}
          uncoveredCount={vrpResultInfo.uncoveredCount}
          isDark={isDark}
          language={language}
          overlayStyle={overlayStyle}
          panelOpen={panelOpen}
          onClear={clearVrpRoutes}
        />
      )}

      {hubPickVehicleId && !vrpSolving && (
        <div
          className="absolute bottom-20 left-1/2 z-10 px-4 py-2 rounded-full text-sm font-medium select-none pointer-events-none transition-transform duration-300 ease-out -translate-x-1/2"
          style={{
            ...overlayStyle,
            transform: panelOpen
              ? `translate(calc(-50% - ${SIDEBAR_PANEL_MAX_PX / 2}px), 0)`
              : "translate(-50%, 0)",
            border: "1px solid rgba(41,128,185,0.45)",
            color: isDark ? "#93c5fd" : "#1d4ed8",
          }}
        >
          {language === "en"
            ? "Click a humanitarian hub on the map"
            : "Клікніть гуманітарний хаб на карті"}
        </div>
      )}

      <MapControlSidebar
        side="left"
        panelOpen={leftPanelOpen}
        onTogglePanel={onToggleLeftPanel}
        isDark={isDark}
        language={language}
        overlayStyle={overlayStyle}
      >
        <div className="flex flex-col items-stretch gap-2.5">
          <p
            className="px-1 text-[12px] font-semibold uppercase tracking-wide"
            style={{ color: isDark ? "#e4e4e7" : "#3f3f46" }}
          >
            {language === "en" ? "Map layers" : "Шари на мапі"}
          </p>
          <Button3D
            active={is3D}
            isDark={isDark}
            fullWidth
            onClick={() => setIs3D((v) => !v)}
          />
          <SidebarMapLayerGroups
            isDark={isDark}
            showWeightWays={showWeightWays}
            weightCount={weightWays.length + weightBridges.length}
            onToggleWeightWays={() => setShowWeightWays((v) => !v)}
            showWidthLimitWays={showWidthLimitWays}
            widthCount={widthLimitWays.length}
            onToggleWidthLimitWays={() => setShowWidthLimitWays((v) => !v)}
            showHeightLimitWays={showHeightLimitWays}
            heightCount={heightLimitWays.length}
            onToggleHeightLimitWays={() => setShowHeightLimitWays((v) => !v)}
            showTurningHazards={showTurningHazards}
            turningCount={turnGeometryGeoJSON?.features.length ?? 0}
            turningHasData
            turningVehicleReady={turnGeometryVehicleReady}
            turningLoading={turnGeometryLoading}
            turningTemporarilyOff={DISABLE_TURN_GEOMETRY_MAP_UI}
            onToggleTurningHazards={() => setShowTurningHazards((v) => !v)}
            showRoadPriority={showRoadPriority}
            onToggleRoadPriority={() => {
              setShowRoadPriority((v) => {
                if (!v) {
                  const map = mapRef.current?.getMap();
                  if (map && map.getZoom() < 13) {
                    map.flyTo({ zoom: 14, duration: 800 });
                  }
                }
                return !v;
              });
            }}
            showTrafficSignals={showTrafficSignals}
            trafficSignalsCount={trafficSignalsGeoJSON?.features.length ?? 0}
            trafficSignalsLoading={
              trafficSignalsLoading && !trafficSignalsGeoJSON
            }
            onToggleTrafficSignals={() => setShowTrafficSignals((v) => !v)}
            tomtomAvailable={Boolean(TOMTOM_API_KEY)}
            trafficEnabled={trafficEnabled}
            onToggleTraffic={() => setTrafficEnabled((v) => !v)}
            hasIncidents={hasIncidents}
            trafficLoading={trafficLoading}
            trafficData={trafficData}
            lastUpdated={lastUpdated}
            fmt={fmt}
          />
          <SidebarInfraSection
            isDark={isDark}
            filter={infraFilter}
            counts={{
              hospital: infraPoints.filter((p) => p.type === "hospital").length,
              hub: infraPoints.filter((p) => p.type === "hub").length,
            }}
            onToggleFilter={(t) =>
              setInfraFilter((prev) => {
                const s = new Set(prev);
                if (s.has(t)) s.delete(t);
                else s.add(t);
                return s;
              })
            }
          />
          <ButtonTurnRestrictions
            active={showTurnRestrictions}
            isDark={isDark}
            count={turnPdrGeoJSON?.features.length ?? 0}
            hasData={
              turnPdrGeoJSON !== null &&
              (turnPdrGeoJSON.features?.length ?? 0) > 0
            }
            onClick={() => setShowTurnRestrictions((v) => !v)}
          />

          <div
            className="mx-1 h-px shrink-0"
            style={{
              background: isDark
                ? "rgba(255,255,255,0.08)"
                : "rgba(0,0,0,0.06)",
            }}
            aria-hidden
          />

          <MapStyleSettings
            activeId={activeStyle.id}
            isDark={isDark}
            isStandard={isStandard}
            lightPreset={lightPreset}
            colorTheme={colorTheme}
            onSelectStyle={(id) => {
              setPickedStyleId(id);
            }}
            onSelectPreset={setLightPreset}
            onSelectTheme={setColorTheme}
          />
        </div>
      </MapControlSidebar>

      <MapControlSidebar
        side="right"
        panelOpen={panelOpen}
        onTogglePanel={onTogglePanel}
        isDark={isDark}
        language={language}
        overlayStyle={overlayStyle}
      >
        <div className="text-xs uppercase tracking-wider opacity-60 mb-2 px-1">
          {garageT("sidebarPlanning", language)}
        </div>
        <div className="flex flex-col items-stretch gap-2">
          <SidebarTaskSection
            isDark={isDark}
            overlayStyle={overlayStyle}
            footerRule
            title={
              language === "en"
                ? "Path search between two points"
                : "Пошук шляху між двома точками"
            }
            open={pathTaskSectionOpen}
            onToggle={togglePathTaskSection}
          >
            <div className="space-y-2.5">
              <div className={taskSectionSubheadingClass}>
                {garageT("routeVehicleSectionLabel", language)}
              </div>
              {savedVehicleConfigs.length === 0 ? (
                <div
                  className="rounded-xl px-2.5 py-2 text-xs"
                  style={{
                    background: isDark
                      ? "rgba(255,255,255,0.05)"
                      : "rgba(255,255,255,0.62)",
                    border: isDark
                      ? "1px solid rgba(255,255,255,0.1)"
                      : "1px solid rgba(0,0,0,0.08)",
                  }}
                >
                  <div className="opacity-70">
                    {language === "en"
                      ? "No saved vehicles yet. Create and save one first."
                      : "Ще немає збережених ТЗ. Спочатку створи та збережи ТЗ."}
                  </div>
                  <button
                    type="button"
                    className="mt-2 h-9 px-2.5 rounded-lg text-xs font-semibold"
                    style={overlayStyle}
                    onClick={() => onOpenVehiclePanel?.()}
                  >
                    {language === "en" ? "Create vehicle" : "Створити ТЗ"}
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-[1fr_auto_auto] gap-1.5">
                  <div className="relative min-w-0">
                    <select
                      value={pathTaskVehicleId}
                      onChange={(e) => {
                        const id = e.target.value;
                        setPathTaskVehicleId(id);
                        const item = savedVehicleConfigs.find(
                          (v) => v.id === id,
                        );
                        if (item) loadVehiclePreset(item);
                      }}
                      className="h-9 w-full rounded-xl pl-3 pr-9 text-sm bg-transparent min-w-0 appearance-none transition-all duration-200 hover:brightness-110 outline-none ring-0 focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0"
                      style={{
                        cursor: "pointer",
                        background: isDark
                          ? "rgba(255,255,255,0.08)"
                          : "rgba(255,255,255,0.88)",
                        border: isDark
                          ? "1px solid rgba(255,255,255,0.24)"
                          : "1px solid rgba(0,0,0,0.2)",
                        color: isDark ? "#e5e7eb" : "#111827",
                        boxShadow: "none",
                      }}
                      onFocus={(e) => {
                        e.currentTarget.style.border = isDark
                          ? "1px solid rgba(255,255,255,0.95)"
                          : "1px solid rgba(255,255,255,1)";
                        e.currentTarget.style.boxShadow = isDark
                          ? "none"
                          : "0 0 0 1px rgba(15,23,42,0.08)";
                      }}
                      onBlur={(e) => {
                        e.currentTarget.style.border = isDark
                          ? "1px solid rgba(255,255,255,0.24)"
                          : "1px solid rgba(0,0,0,0.2)";
                        e.currentTarget.style.boxShadow = "none";
                      }}
                    >
                      {savedVehicleConfigs.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                    <span
                      className="pointer-events-none absolute inset-y-0 right-3 flex items-center"
                      aria-hidden
                    >
                      <svg
                        width="12"
                        height="12"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        style={{ color: isDark ? "#a1a1aa" : "#71717a" }}
                      >
                        <polyline points="6 9 12 15 18 9" />
                      </svg>
                    </span>
                  </div>
                  <button
                    type="button"
                    className="h-9 px-3 rounded-xl text-sm font-semibold cursor-pointer transition-[filter,box-shadow] duration-200 hover:brightness-110 hover:shadow-sm outline-none ring-0 focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0"
                    style={{
                      ...overlayStyle,
                      background: isDark
                        ? "rgba(255,255,255,0.1)"
                        : "rgba(255,255,255,0.92)",
                      border: isDark
                        ? "1px solid rgba(255,255,255,0.24)"
                        : "1px solid rgba(0,0,0,0.16)",
                    }}
                    onClick={() => {
                      setSavedVehiclesPanelOpen(true);
                      setSavedRoutesPanelOpen(false);
                      setSavedVrpFleetsPanelOpen(false);
                      setVrpAnalyticsPanelOpen(false);
                      setVrpAnalyticsPanelExpanded(false);
                    }}
                  >
                    {language === "en" ? "Catalog" : "Каталог"}
                  </button>
                  <button
                    type="button"
                    className="h-9 px-3 rounded-xl text-sm font-semibold cursor-pointer transition-[filter,box-shadow] duration-200 hover:brightness-110 hover:shadow-sm outline-none ring-0 focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0"
                    style={{
                      ...overlayStyle,
                      background: isDark
                        ? "rgba(255,255,255,0.1)"
                        : "rgba(255,255,255,0.92)",
                      border: isDark
                        ? "1px solid rgba(255,255,255,0.24)"
                        : "1px solid rgba(0,0,0,0.16)",
                    }}
                    onClick={() => onOpenVehiclePanel?.()}
                  >
                    {language === "en" ? "New" : "Новий"}
                  </button>
                </div>
              )}

              <div className={`${taskSectionSubheadingClass} pt-3.5`}>
                {language === "en" ? "Route algorithm" : "Алгоритм побудови"}
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  className="h-9 rounded-xl text-sm font-semibold cursor-pointer transition-[filter,box-shadow] duration-200 hover:brightness-110 hover:shadow-sm"
                  style={
                    algorithm === "dijkstra"
                      ? {
                          ...overlayStyle,
                          background: isDark
                            ? "rgba(255,255,255,0.12)"
                            : "rgba(255,255,255,0.95)",
                          border: "2px solid rgba(16,185,129,0.62)",
                          color: isDark ? "#86efac" : "#047857",
                        }
                      : {
                          ...overlayStyle,
                          background: isDark
                            ? "rgba(255,255,255,0.1)"
                            : "rgba(255,255,255,0.9)",
                          border: isDark
                            ? "1px solid rgba(255,255,255,0.2)"
                            : "1px solid rgba(0,0,0,0.14)",
                          color: isDark ? "#e4e4e7" : "#27272a",
                        }
                  }
                  onClick={() => onAlgorithmChange?.("dijkstra")}
                >
                  Dijkstra
                </button>
                <button
                  className="h-9 rounded-xl text-sm font-semibold cursor-pointer transition-[filter,box-shadow] duration-200 hover:brightness-110 hover:shadow-sm"
                  style={
                    algorithm === "astar"
                      ? {
                          ...overlayStyle,
                          background: isDark
                            ? "rgba(255,255,255,0.12)"
                            : "rgba(255,255,255,0.95)",
                          border: "2px solid rgba(14,165,233,0.62)",
                          color: isDark ? "#93c5fd" : "#0369a1",
                        }
                      : {
                          ...overlayStyle,
                          background: isDark
                            ? "rgba(255,255,255,0.1)"
                            : "rgba(255,255,255,0.9)",
                          border: isDark
                            ? "1px solid rgba(255,255,255,0.2)"
                            : "1px solid rgba(0,0,0,0.14)",
                          color: isDark ? "#e4e4e7" : "#27272a",
                        }
                  }
                  onClick={() => onAlgorithmChange?.("astar")}
                >
                  A*
                </button>
                <button
                  className="h-9 rounded-xl text-sm font-semibold cursor-pointer transition-[filter,box-shadow] duration-200 hover:brightness-110 hover:shadow-sm"
                  style={
                    algorithm === "google"
                      ? {
                          ...overlayStyle,
                          background: isDark
                            ? "rgba(255,255,255,0.12)"
                            : "rgba(255,255,255,0.95)",
                          border: "2px solid rgba(245,158,11,0.62)",
                          color: isDark ? "#fde68a" : "#b45309",
                        }
                      : {
                          ...overlayStyle,
                          background: isDark
                            ? "rgba(255,255,255,0.1)"
                            : "rgba(255,255,255,0.9)",
                          border: isDark
                            ? "1px solid rgba(255,255,255,0.2)"
                            : "1px solid rgba(0,0,0,0.14)",
                          color: isDark ? "#e4e4e7" : "#27272a",
                        }
                  }
                  onClick={() => onAlgorithmChange?.("google")}
                >
                  Google
                </button>
              </div>

              {/* TomTom toggle is hidden (DISABLE_TOMTOM_TRAFFIC_UI); in Google mode the note stays. */}
              {(!DISABLE_TOMTOM_TRAFFIC_UI || algorithm === "google") && (
                <button
                  type="button"
                  disabled={algorithm === "google"}
                  title={
                    algorithm === "google"
                      ? language === "en"
                        ? "Google Routes already uses live traffic"
                        : "Google Routes уже враховує затори"
                      : graphRouteUsesTraffic
                        ? language === "en"
                          ? "TomTom incidents: jams, closures, penalties on graph edges"
                          : "TomTom: затори, перекриття, штрафи на ребрах графа"
                        : language === "en"
                          ? "Build route without live traffic penalties"
                          : "Побудувати маршрут без урахування заторів"
                  }
                  className="mt-2 h-9 rounded-xl text-sm font-semibold w-full cursor-pointer transition-[filter,box-shadow,opacity] duration-200 hover:brightness-110 hover:shadow-sm disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:brightness-100 disabled:hover:shadow-none"
                  style={
                    graphRouteUsesTraffic
                      ? {
                          ...overlayStyle,
                          background: isDark
                            ? "rgba(245,158,11,0.14)"
                            : "rgba(255,251,235,0.95)",
                          border: "2px solid rgba(245,158,11,0.55)",
                          color: isDark ? "#fde68a" : "#b45309",
                        }
                      : {
                          ...overlayStyle,
                          background: isDark
                            ? "rgba(255,255,255,0.1)"
                            : "rgba(255,255,255,0.9)",
                          border: isDark
                            ? "1px solid rgba(255,255,255,0.2)"
                            : "1px solid rgba(0,0,0,0.14)",
                          color: isDark ? "#e4e4e7" : "#27272a",
                        }
                  }
                  onClick={() => setRouteUseTraffic((v) => !v)}
                >
                  {algorithm === "google"
                    ? language === "en"
                      ? "Traffic: via Google"
                      : "Затори: через Google"
                    : graphRouteUsesTraffic
                      ? language === "en"
                        ? "Traffic: ON (TomTom)"
                        : "Затори: увімкнено (TomTom)"
                      : language === "en"
                        ? "Consider traffic (TomTom)"
                        : "Враховувати затори (TomTom)"}
                </button>
              )}

              <div className={`${taskSectionSubheadingClass} pt-3.5`}>
                {language === "en"
                  ? "Pick start and end points"
                  : "Оберіть старт і фініш"}
              </div>
              <button
                className="h-9 rounded-xl text-sm font-semibold w-full cursor-pointer transition-[filter,box-shadow] duration-200 hover:brightness-110 hover:shadow-sm"
                style={
                  isRoutePicking && !(routeStart && routeEnd)
                    ? {
                        ...overlayStyle,
                        background: isDark
                          ? "rgba(255,255,255,0.14)"
                          : "rgba(15,23,42,0.72)",
                        border: "2px solid rgba(255,255,255,0.95)",
                        color: "#ffffff",
                      }
                    : {
                        ...overlayStyle,
                        background: isDark
                          ? "rgba(255,255,255,0.1)"
                          : "rgba(255,255,255,0.92)",
                        border: isDark
                          ? "1px solid rgba(255,255,255,0.22)"
                          : "1px solid rgba(0,0,0,0.16)",
                        color: isDark ? "#e4e4e7" : "#27272a",
                      }
                }
                onClick={startRoutePicking}
              >
                {isRoutePicking && !(routeStart && routeEnd)
                  ? language === "en"
                    ? "Click map: Start then End"
                    : "Клік по мапі: старт, потім фініш"
                  : language === "en"
                    ? "Pick on map"
                    : "Обрати на мапі"}
              </button>

              <div className="space-y-2">
                <div className="grid grid-cols-[auto_1fr_auto] items-center gap-1.5 px-1">
                  <span
                    className="text-sm uppercase tracking-wider font-medium opacity-75"
                    style={{ minWidth: 52 }}
                  >
                    {language === "en" ? "Start" : "Старт"}
                  </span>
                  <input
                    value={pathStartDraft}
                    onChange={(e) => setPathStartDraft(e.target.value)}
                    placeholder="24.031361, 49.8424268"
                    className="h-9 rounded-xl px-3 text-sm bg-transparent"
                    style={{
                      border: isDark
                        ? "1px solid rgba(255,255,255,0.18)"
                        : "1px solid rgba(0,0,0,0.16)",
                      background: isDark
                        ? "rgba(255,255,255,0.06)"
                        : "rgba(255,255,255,0.88)",
                      color: isDark ? "#e5e7eb" : "#111827",
                    }}
                  />
                  <div className="flex gap-1">
                    <button
                      type="button"
                      className="h-9 w-9 rounded-xl flex items-center justify-center text-xs font-semibold cursor-pointer transition-[filter,box-shadow] duration-200 hover:brightness-110 hover:shadow-sm"
                      style={{
                        ...overlayStyle,
                        background:
                          pathActionHint === "start_set"
                            ? isDark
                              ? "rgba(34,197,94,0.24)"
                              : "rgba(22,163,74,0.14)"
                            : isDark
                              ? "rgba(255,255,255,0.1)"
                              : "rgba(255,255,255,0.92)",
                        border:
                          pathActionHint === "start_set"
                            ? "2px solid rgba(34,197,94,0.8)"
                            : isDark
                              ? "1px solid rgba(255,255,255,0.24)"
                              : "1px solid rgba(0,0,0,0.16)",
                        color:
                          pathActionHint === "start_set"
                            ? isDark
                              ? "#bbf7d0"
                              : "#166534"
                            : undefined,
                      }}
                      onClick={() => {
                        const parsed = parseManualCoord(pathStartDraft);
                        if (!parsed) {
                          setPathCoordError(
                            language === "en"
                              ? "Could not parse coordinates. Use lng, lat."
                              : "Не вдалося розпізнати координати. Формат: lng, lat.",
                          );
                          return;
                        }
                        setRouteStart(parsed);
                        setRouteStep("start-set");
                        setIsRoutePicking(true);
                        setPathCoordError(null);
                        setPathActionHint("start_set");
                      }}
                      aria-label={
                        language === "en"
                          ? "Set start point"
                          : "Встановити старт"
                      }
                      title={
                        language === "en"
                          ? "Set start point"
                          : "Встановити старт"
                      }
                    >
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M20 6L9 17l-5-5" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      className="h-9 w-9 rounded-xl flex items-center justify-center text-xs font-semibold cursor-pointer transition-[filter,box-shadow] duration-200 hover:brightness-110 hover:shadow-sm disabled:opacity-45 disabled:cursor-not-allowed"
                      style={{
                        ...overlayStyle,
                        background:
                          pathActionHint === "start_copy"
                            ? isDark
                              ? "rgba(59,130,246,0.24)"
                              : "rgba(37,99,235,0.14)"
                            : isDark
                              ? "rgba(255,255,255,0.1)"
                              : "rgba(255,255,255,0.92)",
                        border:
                          pathActionHint === "start_copy"
                            ? "2px solid rgba(59,130,246,0.8)"
                            : isDark
                              ? "1px solid rgba(255,255,255,0.24)"
                              : "1px solid rgba(0,0,0,0.16)",
                        color:
                          pathActionHint === "start_copy"
                            ? isDark
                              ? "#bfdbfe"
                              : "#1d4ed8"
                            : undefined,
                      }}
                      disabled={!routeStart}
                      onClick={() => {
                        if (!routeStart) return;
                        void copyCoord(routeStart);
                        setPathActionHint("start_copy");
                      }}
                      aria-label={
                        language === "en"
                          ? "Copy start point"
                          : "Копіювати старт"
                      }
                      title={
                        language === "en"
                          ? "Copy start point"
                          : "Копіювати старт"
                      }
                    >
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <rect x="9" y="9" width="11" height="11" rx="2" />
                        <rect x="4" y="4" width="11" height="11" rx="2" />
                      </svg>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-[auto_1fr_auto] items-center gap-1.5 px-1">
                  <span
                    className="text-sm uppercase tracking-wider font-medium opacity-75"
                    style={{ minWidth: 52 }}
                  >
                    {language === "en" ? "End" : "Фініш"}
                  </span>
                  <input
                    value={pathEndDraft}
                    onChange={(e) => setPathEndDraft(e.target.value)}
                    placeholder="24.031361, 49.8424268"
                    className="h-9 rounded-xl px-3 text-sm bg-transparent"
                    style={{
                      border: isDark
                        ? "1px solid rgba(255,255,255,0.18)"
                        : "1px solid rgba(0,0,0,0.16)",
                      background: isDark
                        ? "rgba(255,255,255,0.06)"
                        : "rgba(255,255,255,0.88)",
                      color: isDark ? "#e5e7eb" : "#111827",
                    }}
                  />
                  <div className="flex gap-1">
                    <button
                      type="button"
                      className="h-9 w-9 rounded-xl flex items-center justify-center text-xs font-semibold cursor-pointer transition-[filter,box-shadow] duration-200 hover:brightness-110 hover:shadow-sm"
                      style={{
                        ...overlayStyle,
                        background:
                          pathActionHint === "end_set"
                            ? isDark
                              ? "rgba(34,197,94,0.24)"
                              : "rgba(22,163,74,0.14)"
                            : isDark
                              ? "rgba(255,255,255,0.1)"
                              : "rgba(255,255,255,0.92)",
                        border:
                          pathActionHint === "end_set"
                            ? "2px solid rgba(34,197,94,0.8)"
                            : isDark
                              ? "1px solid rgba(255,255,255,0.24)"
                              : "1px solid rgba(0,0,0,0.16)",
                        color:
                          pathActionHint === "end_set"
                            ? isDark
                              ? "#bbf7d0"
                              : "#166534"
                            : undefined,
                      }}
                      onClick={() => {
                        const parsed = parseManualCoord(pathEndDraft);
                        if (!parsed) {
                          setPathCoordError(
                            language === "en"
                              ? "Could not parse coordinates. Use lng, lat."
                              : "Не вдалося розпізнати координати. Формат: lng, lat.",
                          );
                          return;
                        }
                        setRouteEnd(parsed);
                        setIsRoutePicking(false);
                        setPathCoordError(null);
                        setPathActionHint("end_set");
                      }}
                      aria-label={
                        language === "en" ? "Set end point" : "Встановити фініш"
                      }
                      title={
                        language === "en" ? "Set end point" : "Встановити фініш"
                      }
                    >
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M20 6L9 17l-5-5" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      className="h-9 w-9 rounded-xl flex items-center justify-center text-xs font-semibold cursor-pointer transition-[filter,box-shadow] duration-200 hover:brightness-110 hover:shadow-sm disabled:opacity-45 disabled:cursor-not-allowed"
                      style={{
                        ...overlayStyle,
                        background:
                          pathActionHint === "end_copy"
                            ? isDark
                              ? "rgba(59,130,246,0.24)"
                              : "rgba(37,99,235,0.14)"
                            : isDark
                              ? "rgba(255,255,255,0.1)"
                              : "rgba(255,255,255,0.92)",
                        border:
                          pathActionHint === "end_copy"
                            ? "2px solid rgba(59,130,246,0.8)"
                            : isDark
                              ? "1px solid rgba(255,255,255,0.24)"
                              : "1px solid rgba(0,0,0,0.16)",
                        color:
                          pathActionHint === "end_copy"
                            ? isDark
                              ? "#bfdbfe"
                              : "#1d4ed8"
                            : undefined,
                      }}
                      disabled={!routeEnd}
                      onClick={() => {
                        const point = routeEnd;
                        if (!point) return;
                        void copyCoord(point);
                        setPathActionHint("end_copy");
                      }}
                      aria-label={
                        language === "en" ? "Copy end point" : "Копіювати фініш"
                      }
                      title={
                        language === "en" ? "Copy end point" : "Копіювати фініш"
                      }
                    >
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <rect x="9" y="9" width="11" height="11" rx="2" />
                        <rect x="4" y="4" width="11" height="11" rx="2" />
                      </svg>
                    </button>
                  </div>
                </div>

                {pathCoordError ? (
                  <div className="px-1 text-xs" style={{ color: "#ef4444" }}>
                    {pathCoordError}
                  </div>
                ) : null}
              </div>

              <button
                className="h-9 rounded-xl text-sm font-semibold w-full cursor-pointer transition-[filter,box-shadow,border-color,color,background] duration-200 hover:brightness-110 hover:shadow-sm disabled:opacity-45 disabled:cursor-not-allowed"
                style={
                  routeSavedToHistory
                    ? {
                        ...overlayStyle,
                        background: isDark
                          ? "rgba(255,255,255,0.12)"
                          : "rgba(255,255,255,0.95)",
                        border: "2px solid rgba(16,185,129,0.62)",
                        color: isDark ? "#86efac" : "#047857",
                      }
                    : hasCurrentRoute
                      ? {
                          ...overlayStyle,
                          background: isDark
                            ? "rgba(255,255,255,0.1)"
                            : "rgba(255,255,255,0.92)",
                          border: isDark
                            ? "1px solid rgba(255,255,255,0.24)"
                            : "1px solid rgba(0,0,0,0.16)",
                          color: isDark ? "#e4e4e7" : "#27272a",
                        }
                      : {
                          ...overlayStyle,
                          background: isDark
                            ? "rgba(255,255,255,0.1)"
                            : "rgba(255,255,255,0.92)",
                          border: isDark
                            ? "1px solid rgba(255,255,255,0.24)"
                            : "1px solid rgba(0,0,0,0.16)",
                          color: isDark ? "#e4e4e7" : "#27272a",
                        }
                }
                disabled={!hasCurrentRoute}
                aria-pressed={routeSavedToHistory}
                onClick={() => {
                  if (!hasCurrentRoute) return;
                  saveRouteToHistoryWithFeedback();
                }}
              >
                {language === "en"
                  ? "Save route to history"
                  : "Зберегти маршрут в історію"}
              </button>

              {savedRoutes.length > 0 ? (
                <button
                  type="button"
                  className="mt-1.5 h-9 rounded-xl text-sm font-semibold w-full cursor-pointer transition-[filter,box-shadow,border-color,color,background] duration-200 hover:brightness-110 hover:shadow-sm outline-none ring-0 focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0"
                  style={{
                    ...overlayStyle,
                    ...(savedRoutesPanelOpen
                      ? {
                          background: isDark
                            ? "rgba(255,255,255,0.14)"
                            : "rgba(15,23,42,0.72)",
                          border: "2px solid rgba(255,255,255,0.95)",
                          color: "#ffffff",
                        }
                      : {
                          background: isDark
                            ? "rgba(255,255,255,0.1)"
                            : "rgba(255,255,255,0.92)",
                          border: isDark
                            ? "1px solid rgba(255,255,255,0.22)"
                            : "1px solid rgba(0,0,0,0.16)",
                          color: isDark ? "#e4e4e7" : "#27272a",
                        }),
                  }}
                  aria-expanded={savedRoutesPanelOpen}
                  onClick={() => {
                    setSavedRoutesPanelOpen((v) => !v);
                    setSavedVehiclesPanelOpen(false);
                    setSavedVrpFleetsPanelOpen(false);
                    setVrpAnalyticsPanelOpen(false);
                    setVrpAnalyticsPanelExpanded(false);
                  }}
                >
                  <span className="flex items-center justify-center gap-2">
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      style={{ opacity: 0.75 }}
                      aria-hidden
                    >
                      <path d="M3 7h18M3 12h18M3 17h18" />
                    </svg>
                    {language === "en"
                      ? "Saved routes list"
                      : "Список збережених маршрутів"}
                    <span
                      className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold leading-none"
                      style={{
                        background: savedRoutesPanelOpen
                          ? "rgba(255,255,255,0.22)"
                          : isDark
                            ? "rgba(255,255,255,0.1)"
                            : "rgba(0,0,0,0.08)",
                      }}
                    >
                      {savedRoutes.length}
                    </span>
                  </span>
                </button>
              ) : null}
            </div>
          </SidebarTaskSection>

          <SidebarTaskSection
            isDark={isDark}
            overlayStyle={overlayStyle}
            footerRule
            title={language === "en" ? "VRP solving" : "Вирішення VRP"}
            open={vrpTaskSectionOpen}
            onToggle={toggleVrpTaskSection}
          >
            <VrpFleetSetupSection
              isDark={isDark}
              overlayStyle={overlayStyle}
              language={language}
              infraCounts={{
                hospital: vrpHospitalCount,
                hub: infraPoints.filter((p) => p.type === "hub").length,
              }}
              fleet={vrpFleet}
              catalogVehicles={savedVehicleConfigs}
              catalogVehicleId={vrpFleetCatalogVehicleId}
              onCatalogVehicleIdChange={setVrpFleetCatalogVehicleId}
              selectedFleetId={selectedFleetId}
              hubPickVehicleId={hubPickVehicleId}
              onSelectFleet={setSelectedFleetId}
              onAddToHub={addFleetVehicleToHub}
              onRemoveVehicle={removeFleetVehicle}
              onAssignHub={assignFleetHub}
              onStartHubPick={setHubPickVehicleId}
              onCancelHubPick={() => setHubPickVehicleId(null)}
              onClearFleet={clearVrpFleet}
              onOpenVehiclePanel={onOpenVehiclePanel}
              onOpenVehicleCatalog={() => {
                setSavedVehiclesPanelOpen(true);
                setSavedRoutesPanelOpen(false);
                setSavedVrpFleetsPanelOpen(false);
                setVrpAnalyticsPanelOpen(false);
                setVrpAnalyticsPanelExpanded(false);
              }}
              onOpenSavedVrpFleetCatalog={() => {
                setSavedVrpFleetsPanelOpen(true);
                setSavedVehiclesPanelOpen(false);
                setSavedRoutesPanelOpen(false);
                setVrpAnalyticsPanelOpen(false);
                setVrpAnalyticsPanelExpanded(false);
              }}
              vrpSolver={vrpSolver}
              onVrpSolverChange={setVrpSolver}
              vrpGaInitMode={vrpGaInitMode}
              onVrpGaInitModeChange={setVrpGaInitMode}
              vrpAcoParams={vrpAcoParams}
              onVrpAcoParamsChange={setVrpAcoParams}
              vrpMmasParams={vrpMmasParams}
              onVrpMmasParamsChange={setVrpMmasParams}
              vrpHybridParams={vrpHybridParams}
              onVrpHybridParamsChange={setVrpHybridParams}
              vrpRoutingAlg={vrpRoutingAlg}
              onVrpRoutingAlgChange={setVrpRoutingAlg}
              headerAlgorithm={algorithm}
              hospitalCount={vrpHospitalCount}
              vrpSolving={vrpSolving}
              vrpError={vrpError}
              vrpSummary={vrpSummary}
              onSolveVrp={runVrpSolve}
              onCancelVrpSolve={cancelVrpSolve}
              onClearVrpRoutes={clearVrpRoutes}
              hasVrpRoutes={vrpRoutes.length > 0}
              savedVrpFleetOptions={savedVrpFleetOptions}
              selectedSavedVrpFleetId={selectedSavedVrpFleetId}
              onSelectSavedVrpFleet={setSelectedSavedVrpFleetId}
              onSaveCurrentVrpFleet={() => {
                saveCurrentVrpFleetWithFeedback();
              }}
              onLoadSelectedSavedVrpFleet={() => {
                if (selectedSavedVrpFleetId === "__demo__") {
                  loadDemoFleet();
                  return;
                }
                loadSavedVrpFleet(selectedSavedVrpFleetId);
              }}
              canSaveCurrentVrpRun={canSaveVrpRunToSelectedFleet}
              onSaveCurrentVrpRun={() => {
                saveVrpRunWithFeedback();
              }}
              vrpFleetSavedToHistory={vrpFleetSavedToHistory}
              savedRunsCountForSelectedFleet={
                selectedSavedVrpFleet?.runs.length ?? 0
              }
            />
          </SidebarTaskSection>
        </div>
      </MapControlSidebar>

      {/* Saved routes panel */}
      <div
        className={`absolute bottom-3 z-18 w-[min(300px,calc(100vw-24px))] rounded-3xl overflow-hidden flex flex-col ${
          panelOpen && savedRoutesPanelOpen
            ? "pointer-events-auto"
            : "pointer-events-none"
        }`}
        style={{
          top: SIDEBAR_TOP,
          right: floatingCatalogRight(panelOpen),
          ...overlayStyle,
          opacity: panelOpen && savedRoutesPanelOpen ? 1 : 0,
          transform:
            panelOpen && savedRoutesPanelOpen
              ? "translateX(0)"
              : "translateX(10px)",
          transition: `opacity 300ms cubic-bezier(0.22,1,0.36,1), transform 300ms cubic-bezier(0.22,1,0.36,1), right ${SIDEBAR_MOTION_MS}ms ${SIDEBAR_MOTION_EASE}`,
        }}
      >
        {/* header */}
        <div className="flex items-center justify-between px-3 pt-3 pb-1 shrink-0">
          <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider opacity-60">
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 7h18M3 12h18M3 17h18" />
            </svg>
            {language === "en" ? "Saved Routes" : "Збережені маршрути"}
            {savedRoutes.length > 0 && (
              <span
                className="ml-1 px-1.5 py-0.5 rounded-full text-[10px]"
                style={{
                  background: isDark
                    ? "rgba(255,255,255,0.1)"
                    : "rgba(0,0,0,0.07)",
                }}
              >
                {filteredSavedRoutes.length}
                {savedRouteSearch ? `/${savedRoutes.length}` : ""}
              </span>
            )}
          </span>
          <button
            className="w-6 h-6 flex items-center justify-center rounded-lg opacity-50 hover:opacity-90 transition-opacity"
            style={overlayStyle}
            onClick={() => setSavedRoutesPanelOpen(false)}
            title={language === "en" ? "Close" : "Закрити"}
          >
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
            >
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* search */}
        <div className="px-3 pb-2 shrink-0">
          <input
            value={savedRouteSearch}
            onChange={(e) => setSavedRouteSearch(e.target.value)}
            placeholder={language === "en" ? "Search…" : "Пошук…"}
            className="w-full h-8 rounded-xl px-3 text-sm bg-transparent"
            style={{
              border: isDark
                ? "1px solid rgba(255,255,255,0.18)"
                : "1px solid rgba(0,0,0,0.14)",
              color: isDark ? "#e5e7eb" : "#111827",
            }}
          />
        </div>

        {/* list */}
        {filteredSavedRoutes.length === 0 ? (
          <div className="text-sm opacity-45 px-3 pb-3">
            {savedRoutes.length === 0
              ? language === "en"
                ? "No saved routes yet."
                : "Поки немає збережених маршрутів."
              : language === "en"
                ? "No routes match."
                : "Немає збігів."}
          </div>
        ) : (
          <div
            className="flex-1 overflow-y-auto flex flex-col gap-1.5 px-3 pb-3"
            style={{
              scrollbarWidth: "thin",
              scrollbarColor: isDark
                ? "rgba(148,163,184,0.5) transparent"
                : "rgba(100,116,139,0.4) transparent",
            }}
          >
            {filteredSavedRoutes.map((item) => {
              const algoColor =
                item.algorithm === "astar"
                  ? isDark
                    ? "#34d399"
                    : "#059669"
                  : item.algorithm === "google"
                    ? isDark
                      ? "#fbbf24"
                      : "#d97706"
                    : isDark
                      ? "#60a5fa"
                      : "#2563eb";
              const algoLabel =
                item.algorithm === "astar"
                  ? "A*"
                  : item.algorithm === "google"
                    ? "Google"
                    : "Dijkstra";
              const isEditing = editingSavedRouteId === item.id;
              return (
                <div
                  key={item.id}
                  className="rounded-xl p-2.5 text-sm flex flex-col gap-1.5"
                  style={{
                    background: isDark
                      ? "rgba(255,255,255,0.05)"
                      : "rgba(255,255,255,0.64)",
                    border: isDark
                      ? "1px solid rgba(255,255,255,0.09)"
                      : "1px solid rgba(0,0,0,0.06)",
                  }}
                >
                  {/* name */}
                  {isEditing ? (
                    <input
                      value={editingSavedRouteNameDraft}
                      onChange={(e) =>
                        setEditingSavedRouteNameDraft(e.target.value)
                      }
                      className="w-full h-7 rounded-lg px-2 text-sm bg-transparent"
                      style={{
                        border: isDark
                          ? "1px solid rgba(255,255,255,0.22)"
                          : "1px solid rgba(0,0,0,0.16)",
                        color: isDark ? "#e5e7eb" : "#111827",
                      }}
                    />
                  ) : (
                    <div className="font-semibold truncate leading-snug">
                      {item.name}
                    </div>
                  )}

                  {/* meta */}
                  <div className="flex items-center gap-2">
                    <span
                      className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold shrink-0"
                      style={{
                        background: `${algoColor}22`,
                        color: algoColor,
                        border: `1px solid ${algoColor}44`,
                      }}
                    >
                      {algoLabel}
                    </span>
                    <span className="text-xs opacity-50 truncate">
                      {new Date(item.createdAt).toLocaleString(
                        language === "en" ? "en-GB" : "uk-UA",
                        {
                          day: "2-digit",
                          month: "2-digit",
                          hour: "2-digit",
                          minute: "2-digit",
                        },
                      )}
                    </span>
                  </div>

                  {/* actions */}
                  {isEditing ? (
                    <div className="flex gap-1 flex-wrap">
                      <button
                        className="px-2 py-1 rounded-lg text-xs"
                        style={overlayStyle}
                        onClick={() => saveSavedRouteName(item.id)}
                      >
                        {language === "en" ? "Save" : "Зберегти"}
                      </button>
                      <button
                        className="px-2 py-1 rounded-lg text-xs"
                        style={overlayStyle}
                        disabled={!hasCurrentRoute}
                        onClick={() => overwriteSavedRouteFromCurrent(item.id)}
                      >
                        {language === "en" ? "Update" : "Оновити"}
                      </button>
                      <button
                        className="px-2 py-1 rounded-lg text-xs opacity-60"
                        style={overlayStyle}
                        onClick={cancelEditSavedRoute}
                      >
                        {language === "en" ? "Cancel" : "Скасувати"}
                      </button>
                    </div>
                  ) : (
                    <div className="flex gap-1 items-center">
                      <button
                        className="flex-1 py-1 rounded-lg text-xs font-medium"
                        style={overlayStyle}
                        onClick={() => loadSavedRoute(item)}
                      >
                        {language === "en" ? "Load" : "Завантажити"}
                      </button>
                      <button
                        className="w-7 h-7 flex items-center justify-center rounded-lg"
                        style={overlayStyle}
                        onClick={() => startEditSavedRoute(item)}
                        title={language === "en" ? "Edit" : "Редагувати"}
                      >
                        <svg
                          width="13"
                          height="13"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                          <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                        </svg>
                      </button>
                      <button
                        className="w-7 h-7 flex items-center justify-center rounded-lg"
                        style={{
                          ...overlayStyle,
                          color: isDark ? "#fca5a5" : "#b91c1c",
                        }}
                        onClick={() => deleteSavedRoute(item.id)}
                        title={language === "en" ? "Delete" : "Видалити"}
                      >
                        <svg
                          width="13"
                          height="13"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <polyline points="3 6 5 6 21 6" />
                          <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                          <path d="M10 11v6M14 11v6" />
                          <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                        </svg>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Vehicle catalog panel */}
      <div
        className={`absolute bottom-3 z-18 w-[min(300px,calc(100vw-24px))] rounded-3xl overflow-hidden flex flex-col ${
          panelOpen && savedVehiclesPanelOpen
            ? "pointer-events-auto"
            : "pointer-events-none"
        }`}
        style={{
          top: SIDEBAR_TOP,
          right: floatingCatalogRight(panelOpen),
          ...overlayStyle,
          opacity: panelOpen && savedVehiclesPanelOpen ? 1 : 0,
          transform:
            panelOpen && savedVehiclesPanelOpen
              ? "translateX(0)"
              : "translateX(10px)",
          transition: `opacity 300ms cubic-bezier(0.22,1,0.36,1), transform 300ms cubic-bezier(0.22,1,0.36,1), right ${SIDEBAR_MOTION_MS}ms ${SIDEBAR_MOTION_EASE}`,
        }}
      >
        {/* header */}
        <div className="flex items-center justify-between px-3 pt-3 pb-1 shrink-0">
          <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider opacity-60">
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="1" y="3" width="15" height="13" rx="2" />
              <path d="M16 8h4l3 5v3h-7V8z" />
              <circle cx="5.5" cy="18.5" r="2.5" />
              <circle cx="18.5" cy="18.5" r="2.5" />
            </svg>
            {garageT("catalogTitle", language)}
            {savedVehicleConfigs.length > 0 && (
              <span
                className="ml-1 px-1.5 py-0.5 rounded-full text-[10px]"
                style={{
                  background: isDark
                    ? "rgba(255,255,255,0.1)"
                    : "rgba(0,0,0,0.07)",
                }}
              >
                {filteredSavedVehicleConfigs.length}
                {savedVehicleSearch ? `/${savedVehicleConfigs.length}` : ""}
              </span>
            )}
          </span>
          <button
            className="w-6 h-6 flex items-center justify-center rounded-lg opacity-50 hover:opacity-90 transition-opacity"
            style={overlayStyle}
            onClick={() => setSavedVehiclesPanelOpen(false)}
            title={language === "en" ? "Close" : "Закрити"}
          >
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
            >
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* save new preset */}
        <div className="px-3 pb-1 shrink-0 flex gap-1.5">
          <input
            value={saveVehicleNameDraft}
            onChange={(e) => setSaveVehicleNameDraft(e.target.value)}
            placeholder={garageT("vehicleNamePlaceholder", language)}
            className="flex-1 h-8 rounded-xl px-3 text-sm bg-transparent"
            style={{
              border: isDark
                ? "1px solid rgba(255,255,255,0.18)"
                : "1px solid rgba(0,0,0,0.14)",
              color: isDark ? "#e5e7eb" : "#111827",
            }}
          />
          <button
            className="h-8 px-2.5 rounded-xl text-xs font-semibold shrink-0"
            style={overlayStyle}
            onClick={() => {
              saveCurrentVehiclePreset(saveVehicleNameDraft);
              setSaveVehicleNameDraft("");
            }}
          >
            {language === "en" ? "Save" : "Зберегти"}
          </button>
        </div>

        {/* search */}
        <div className="px-3 pb-2 shrink-0">
          <input
            value={savedVehicleSearch}
            onChange={(e) => setSavedVehicleSearch(e.target.value)}
            placeholder={language === "en" ? "Search…" : "Пошук…"}
            className="w-full h-8 rounded-xl px-3 text-sm bg-transparent"
            style={{
              border: isDark
                ? "1px solid rgba(255,255,255,0.18)"
                : "1px solid rgba(0,0,0,0.14)",
              color: isDark ? "#e5e7eb" : "#111827",
            }}
          />
        </div>

        {/* list */}
        {filteredSavedVehicleConfigs.length === 0 ? (
          <div className="text-sm opacity-45 px-3 pb-3">
            {savedVehicleConfigs.length === 0
              ? garageT("catalogEmpty", language)
              : garageT("catalogEmptySearch", language)}
          </div>
        ) : (
          <div
            className="flex-1 overflow-y-auto flex flex-col gap-1.5 px-3 pb-3"
            style={{
              scrollbarWidth: "thin",
              scrollbarColor: isDark
                ? "rgba(148,163,184,0.5) transparent"
                : "rgba(100,116,139,0.4) transparent",
            }}
          >
            {filteredSavedVehicleConfigs.map((item) => {
              const isEditing = editingVehiclePresetId === item.id;
              return (
                <div
                  key={item.id}
                  className="rounded-xl p-2.5 text-sm flex flex-col gap-1.5"
                  style={{
                    background: isDark
                      ? "rgba(255,255,255,0.05)"
                      : "rgba(255,255,255,0.64)",
                    border: isDark
                      ? "1px solid rgba(255,255,255,0.09)"
                      : "1px solid rgba(0,0,0,0.06)",
                  }}
                >
                  {/* name */}
                  {isEditing ? (
                    <input
                      value={editingVehiclePresetNameDraft}
                      onChange={(e) =>
                        setEditingVehiclePresetNameDraft(e.target.value)
                      }
                      className="w-full h-7 rounded-lg px-2 text-sm bg-transparent"
                      style={{
                        border: isDark
                          ? "1px solid rgba(255,255,255,0.22)"
                          : "1px solid rgba(0,0,0,0.16)",
                        color: isDark ? "#e5e7eb" : "#111827",
                      }}
                    />
                  ) : (
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span
                        className="flex h-10 w-14 shrink-0 items-center justify-center rounded-lg px-1.5 py-1 box-border"
                        style={{
                          background: isDark
                            ? "rgba(255,255,255,0.08)"
                            : "rgba(255,255,255,0.92)",
                          border: isDark
                            ? "1px solid rgba(255,255,255,0.12)"
                            : "1px solid rgba(0,0,0,0.08)",
                        }}
                      >
                        <VehicleTypeIcon
                          type={normalizeVehicleType(
                            mergeVehicleParams(item.vehicle).vehicleType,
                          )}
                          isDark={isDark}
                          variant="thumb"
                          className="max-h-[26px] max-w-[52px]"
                        />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold truncate leading-snug">
                          {item.name}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* meta */}
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className="text-[10px] font-mono opacity-55 px-1.5 py-0.5 rounded-md"
                      style={{
                        background: isDark
                          ? "rgba(255,255,255,0.07)"
                          : "rgba(0,0,0,0.05)",
                      }}
                    >
                      {item.vehicle.height.toFixed(1)}m ·{" "}
                      {item.vehicle.width.toFixed(1)}m ·{" "}
                      {item.vehicle.length.toFixed(1)}m ·{" "}
                      {item.vehicle.mass.toFixed(1)}t
                    </span>
                  </div>

                  {/* actions */}
                  {isEditing ? (
                    <div className="flex gap-1 flex-wrap">
                      <button
                        className="px-2 py-1 rounded-lg text-xs"
                        style={overlayStyle}
                        onClick={() => saveVehiclePresetName(item.id)}
                      >
                        {language === "en" ? "Save" : "Зберегти"}
                      </button>
                      <button
                        className="px-2 py-1 rounded-lg text-xs"
                        style={overlayStyle}
                        onClick={() =>
                          overwriteVehiclePresetFromCurrent(item.id)
                        }
                      >
                        {language === "en" ? "Update" : "Оновити"}
                      </button>
                      <button
                        className="px-2 py-1 rounded-lg text-xs opacity-60"
                        style={overlayStyle}
                        onClick={cancelEditVehiclePreset}
                      >
                        {language === "en" ? "Cancel" : "Скасувати"}
                      </button>
                    </div>
                  ) : (
                    <div className="flex gap-1 items-center">
                      <button
                        className="flex-1 py-1 rounded-lg text-xs font-medium"
                        style={overlayStyle}
                        onClick={() => loadVehiclePreset(item)}
                      >
                        {garageT("useForRouting", language)}
                      </button>
                      <button
                        className="w-7 h-7 flex items-center justify-center rounded-lg"
                        style={overlayStyle}
                        onClick={() => startEditVehiclePreset(item)}
                        title={language === "en" ? "Edit" : "Редагувати"}
                      >
                        <svg
                          width="13"
                          height="13"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                          <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                        </svg>
                      </button>
                      <button
                        className="w-7 h-7 flex items-center justify-center rounded-lg"
                        style={{
                          ...overlayStyle,
                          color: isDark ? "#fca5a5" : "#b91c1c",
                        }}
                        onClick={() => deleteVehiclePreset(item.id)}
                        title={language === "en" ? "Delete" : "Видалити"}
                      >
                        <svg
                          width="13"
                          height="13"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <polyline points="3 6 5 6 21 6" />
                          <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                          <path d="M10 11v6M14 11v6" />
                          <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                        </svg>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* VRP analytics panel */}
      <div
        className={`absolute bottom-3 z-17 rounded-3xl overflow-hidden flex flex-col min-h-0 ${
          vrpAnalyticsPanelOpen ? "pointer-events-auto" : "pointer-events-none"
        }`}
        style={{
          top: SIDEBAR_TOP,
          bottom: SIDEBAR_EDGE_INSET,
          left: vrpAnalyticsPanelLeft,
          right: vrpAnalyticsPanelRight,
          ...overlayStyle,
          opacity: vrpAnalyticsPanelOpen ? 1 : 0,
          transform: vrpAnalyticsPanelOpen
            ? "translateX(0)"
            : "translateX(10px)",
          transition: `opacity 300ms cubic-bezier(0.22,1,0.36,1), transform 300ms cubic-bezier(0.22,1,0.36,1), left ${SIDEBAR_MOTION_MS}ms ${SIDEBAR_MOTION_EASE}, right ${SIDEBAR_MOTION_MS}ms ${SIDEBAR_MOTION_EASE}`,
        }}
      >
        <div className="flex items-center justify-between px-3 pt-3 pb-1 shrink-0">
          <span className="flex items-center gap-1.5 text-[13px] font-semibold uppercase tracking-wider opacity-65">
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 3v18h18" />
              <path d="M6 15l4-4 3 3 5-6" />
            </svg>
            {language === "en"
              ? "VRP algorithms comparison"
              : "Порівняння VRP алгоритмів"}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              className="w-7 h-7 flex items-center justify-center rounded-lg opacity-80 hover:opacity-100 transition-opacity cursor-pointer"
              style={overlayStyle}
              onClick={() => {
                if (vrpAnalyticsPanelExpanded) {
                  setVrpAnalyticsPanelExpanded(false);
                } else {
                  expandVrpAnalyticsPanel();
                }
              }}
              title={
                vrpAnalyticsPanelExpanded
                  ? language === "en"
                    ? "Normal width"
                    : "Звичайна ширина"
                  : language === "en"
                    ? "Expand"
                    : "Розгорнути"
              }
              aria-label={
                vrpAnalyticsPanelExpanded
                  ? language === "en"
                    ? "Normal width"
                    : "Звичайна ширина"
                  : language === "en"
                    ? "Expand"
                    : "Розгорнути"
              }
            >
              {vrpAnalyticsPanelExpanded ? (
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden
                >
                  <path d="M4 14h6v6M14 4h6v6M14 10l7-7M3 21l7-7" />
                </svg>
              ) : (
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden
                >
                  <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
                </svg>
              )}
            </button>
            <button
              className="w-6 h-6 flex items-center justify-center rounded-lg opacity-50 hover:opacity-90 transition-opacity"
              style={overlayStyle}
              onClick={() => {
                setVrpAnalyticsPanelOpen(false);
                setVrpAnalyticsPanelExpanded(false);
                setVrpAnalyticsFleetId(null);
              }}
              title={language === "en" ? "Close" : "Закрити"}
            >
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
              >
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
        <div
          className="flex-1 min-h-0 h-0 overflow-y-auto overflow-x-hidden"
          style={{
            scrollbarWidth: "thin",
            scrollbarColor: isDark
              ? "rgba(148,163,184,0.5) transparent"
              : "rgba(100,116,139,0.4) transparent",
          }}
        >
          <VrpAlgorithmsComparison
            runs={vrpAnalyticsFleet?.runs ?? []}
            fleet={vrpAnalyticsFleet?.fleet}
            hospitals={vrpAnalyticsHospitals}
            isDark={isDark}
            language={language}
            fleetName={vrpAnalyticsFleet?.name}
            onDeleteRun={
              vrpAnalyticsFleetId
                ? (runId) => deleteSavedVrpRun(vrpAnalyticsFleetId, runId)
                : undefined
            }
          />
        </div>
      </div>

      {/* Saved VRP fleets panel */}
      <div
        className={`absolute bottom-3 z-18 rounded-3xl overflow-hidden flex flex-col ${
          savedVrpFleetsVisible
            ? "pointer-events-auto"
            : "pointer-events-none"
        }`}
        style={{
          top: SIDEBAR_TOP,
          width: savedVrpFleetPanelWidth,
          right: floatingCatalogRight(panelOpen),
          ...overlayStyle,
          opacity: savedVrpFleetsVisible ? 1 : 0,
          transform:
            savedVrpFleetsVisible
              ? "translateX(0)"
              : "translateX(10px)",
          transition: `opacity 300ms cubic-bezier(0.22,1,0.36,1), transform 300ms cubic-bezier(0.22,1,0.36,1), right ${SIDEBAR_MOTION_MS}ms ${SIDEBAR_MOTION_EASE}`,
        }}
      >
        <div className="flex items-center justify-between px-3 pt-3 pb-1 shrink-0">
          <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider opacity-60">
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 7h18M3 12h18M3 17h18" />
            </svg>
            {language === "en" ? "Saved VRP fleets" : "Збережені флоти VRP"}
            {savedVrpFleets.length > 0 && (
              <span
                className="ml-1 px-1.5 py-0.5 rounded-full text-[10px]"
                style={{
                  background: isDark
                    ? "rgba(255,255,255,0.1)"
                    : "rgba(0,0,0,0.07)",
                }}
              >
                {filteredSavedVrpFleets.length}
                {savedVrpFleetSearch ? `/${savedVrpFleets.length}` : ""}
              </span>
            )}
          </span>
          <button
            className="w-6 h-6 flex items-center justify-center rounded-lg opacity-50 hover:opacity-90 transition-opacity"
            style={overlayStyle}
            onClick={() => setSavedVrpFleetsPanelOpen(false)}
            title={language === "en" ? "Close" : "Закрити"}
          >
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
              >
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="px-3 pb-2 shrink-0">
          <input
            value={savedVrpFleetSearch}
            onChange={(e) => setSavedVrpFleetSearch(e.target.value)}
            placeholder={language === "en" ? "Search fleet or algorithm…" : "Пошук флоту або алгоритму…"}
            className="w-full h-8 rounded-xl px-3 text-sm bg-transparent"
            style={{
              border: isDark
                ? "1px solid rgba(255,255,255,0.18)"
                : "1px solid rgba(0,0,0,0.14)",
              color: isDark ? "#e5e7eb" : "#111827",
            }}
          />
        </div>

        {filteredSavedVrpFleets.length === 0 ? (
          <div className="text-sm opacity-45 px-3 pb-3">
            {savedVrpFleets.length === 0
              ? language === "en"
                ? "No saved VRP fleets yet."
                : "Ще немає збережених VRP флотів."
              : language === "en"
                ? "Nothing found by this query."
                : "Нічого не знайдено за запитом."}
          </div>
        ) : (
          <div
            className="flex-1 overflow-y-auto flex flex-col gap-1.5 px-3 pb-3"
            style={{
              scrollbarWidth: "thin",
              scrollbarColor: isDark
                ? "rgba(148,163,184,0.5) transparent"
                : "rgba(100,116,139,0.4) transparent",
            }}
          >
            {filteredSavedVrpFleets.map((fleetItem) => (
              <div
                key={fleetItem.id}
                className="rounded-xl p-2.5 text-sm flex flex-col gap-1.5"
                style={{
                  background: isDark
                    ? "rgba(255,255,255,0.05)"
                    : "rgba(255,255,255,0.64)",
                  border: isDark
                    ? "1px solid rgba(255,255,255,0.09)"
                    : "1px solid rgba(0,0,0,0.06)",
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="font-semibold truncate leading-snug">
                    {fleetItem.name}
                  </div>
                  <span
                    className="px-1.5 py-0.5 rounded-full text-[14px] leading-snug shrink-0"
                    style={{
                      background: isDark
                        ? "rgba(255,255,255,0.1)"
                        : "rgba(0,0,0,0.07)",
                    }}
                  >
                    {fleetItem.runs.length} {language === "en" ? "runs" : "запусків"}
                  </span>
                </div>
                <div className="text-[14px] opacity-70 leading-snug">
                  {language === "en"
                    ? `Vehicles: ${fleetItem.fleet.length}`
                    : `Транспорт: ${fleetItem.fleet.length}`}
                </div>
                <div className="flex flex-wrap gap-1">
                  {fleetItem.runs.slice(0, 8).map((run) => (
                    <span
                      key={run.id}
                      className="px-1 py-0.5 rounded-md text-[8px] leading-tight"
                      style={{
                        background: isDark
                          ? "rgba(255,255,255,0.1)"
                          : "rgba(0,0,0,0.06)",
                      }}
                      title={formatVrpRunLabel(
                        run.solver,
                        run.routingAlg,
                        run.gaInitMode,
                      )}
                    >
                      {formatVrpRunTag(
                        run.solver,
                        run.routingAlg,
                        run.gaInitMode,
                      )}
                    </span>
                  ))}
                  {fleetItem.runs.length === 0 ? (
                    <span className="text-[10px] opacity-50">
                      {language === "en" ? "No runs yet" : "Ще без запусків"}
                    </span>
                  ) : null}
                </div>
                <button
                  type="button"
                  className="mt-1 h-8 w-full rounded-lg text-[14px] font-semibold opacity-90 hover:opacity-100 transition-opacity cursor-pointer"
                  style={overlayStyle}
                  onClick={() => openVrpAnalyticsPanel(fleetItem.id)}
                  title={language === "en" ? "Analytics" : "Аналітика"}
                >
                  {language === "en" ? "Analytics" : "Аналітика"}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {taskSwitchPrompt && (
        <div className="absolute inset-0 z-30 flex items-center justify-center px-4">
          <div
            className="absolute inset-0 bg-black/30"
            onClick={() => setTaskSwitchPrompt(null)}
          />
          <div
            className="relative w-full max-w-[380px] rounded-2xl p-4"
            style={overlayStyle}
          >
            <div
              className="text-base font-bold uppercase tracking-[0.03em] mb-3 leading-tight"
              style={{ color: isDark ? "#f4f4f5" : "#18181b" }}
            >
              {taskSwitchPrompt === "route-to-vrp"
                ? language === "en"
                  ? "Save current route?"
                  : "Зберегти поточний маршрут?"
                : language === "en"
                  ? "Save current VRP result?"
                  : "Зберегти поточний результат VRP?"}
            </div>
            <input
              value={taskSwitchNameDraft}
              onChange={(e) => setTaskSwitchNameDraft(e.target.value)}
              placeholder={
                taskSwitchPrompt === "route-to-vrp"
                  ? language === "en"
                    ? "Route name (optional)"
                    : "Назва маршруту (необов'язково)"
                  : language === "en"
                    ? "Run name (optional)"
                    : "Назва запуску (необов'язково)"
              }
              className="w-full h-10 rounded-xl px-3 text-sm mb-3 outline-none ring-0 focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0"
              style={{
                background: isDark
                  ? "rgba(255,255,255,0.06)"
                  : "rgba(255,255,255,0.88)",
                border: isDark
                  ? "1px solid rgba(255,255,255,0.18)"
                  : "1px solid rgba(0,0,0,0.14)",
                color: isDark ? "#e5e7eb" : "#111827",
                boxShadow: "none",
              }}
            />
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                className="h-10 rounded-xl text-sm font-semibold cursor-pointer transition-[filter,box-shadow] duration-200 hover:brightness-110 hover:shadow-sm"
                style={{
                  ...overlayStyle,
                  border: "1px solid rgba(16,185,129,0.45)",
                  color: isDark ? "#6ee7b7" : "#047857",
                }}
                onClick={() => {
                  if (taskSwitchPrompt === "route-to-vrp") {
                    saveRouteToHistoryWithFeedback(taskSwitchNameDraft);
                    completeSwitchToVrp();
                  } else {
                    saveVrpRunWithFeedback(taskSwitchNameDraft);
                    completeSwitchToPath();
                  }
                }}
              >
                {language === "en" ? "Save" : "Зберегти"}
              </button>
              <button
                type="button"
                className="h-10 rounded-xl text-sm font-semibold cursor-pointer transition-[filter,box-shadow] duration-200 hover:brightness-110 hover:shadow-sm"
                style={overlayStyle}
                onClick={() => {
                  if (taskSwitchPrompt === "route-to-vrp") {
                    completeSwitchToVrp();
                  } else {
                    completeSwitchToPath();
                  }
                }}
              >
                {language === "en" ? "Cancel" : "Скасувати"}
              </button>
            </div>
          </div>
        </div>
      )}

      {showSaveBeforeNewRouteModal && (
        <div className="absolute inset-0 z-30 flex items-center justify-center px-4">
          <div
            className="absolute inset-0 bg-black/30"
            onClick={() => setShowSaveBeforeNewRouteModal(false)}
          />
          <div
            className="relative w-full max-w-[380px] rounded-2xl p-4"
            style={overlayStyle}
          >
            <div
              className="text-base font-bold uppercase tracking-[0.03em] mb-1.5 leading-tight"
              style={{ color: isDark ? "#f4f4f5" : "#18181b" }}
            >
              {language === "en"
                ? "Save current route?"
                : "Зберегти поточний маршрут?"}
            </div>
            <div className="text-[15px] opacity-80 mb-3 leading-snug">
              {language === "en"
                ? "You're starting a new route. Save it with the active vehicle and algorithm first?"
                : "Ви запускаєте побудову нового маршруту. Зберегти поточний маршрут разом із обраним ТЗ та алгоритмом?"}
            </div>
            <input
              value={saveRouteNameDraft}
              onChange={(e) => setSaveRouteNameDraft(e.target.value)}
              placeholder={
                language === "en"
                  ? "Route name (optional)"
                  : "Назва маршруту (необов'язково)"
              }
              className="w-full h-10 rounded-xl px-3 text-sm mb-3 outline-none ring-0 focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0"
              style={{
                background: isDark
                  ? "rgba(255,255,255,0.06)"
                  : "rgba(255,255,255,0.88)",
                border: isDark
                  ? "1px solid rgba(255,255,255,0.18)"
                  : "1px solid rgba(0,0,0,0.14)",
                color: isDark ? "#e5e7eb" : "#111827",
                boxShadow: "none",
              }}
              onFocus={(e) => {
                e.currentTarget.style.border = isDark
                  ? "1px solid rgba(255,255,255,0.95)"
                  : "1px solid rgba(255,255,255,1)";
                e.currentTarget.style.boxShadow = isDark
                  ? "none"
                  : "0 0 0 1px rgba(15,23,42,0.08)";
              }}
              onBlur={(e) => {
                e.currentTarget.style.border = isDark
                  ? "1px solid rgba(255,255,255,0.18)"
                  : "1px solid rgba(0,0,0,0.14)";
                e.currentTarget.style.boxShadow = "none";
              }}
            />
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                className="h-10 rounded-xl text-sm font-semibold cursor-pointer transition-[filter,box-shadow] duration-200 hover:brightness-110 hover:shadow-sm"
                style={{
                  ...overlayStyle,
                  border: "1px solid rgba(16,185,129,0.45)",
                  color: isDark ? "#6ee7b7" : "#047857",
                }}
                onClick={() => {
                  saveRouteToHistoryWithFeedback(saveRouteNameDraft);
                  continueToNewRouteBuilder();
                }}
              >
                {language === "en"
                  ? "Save and build new route"
                  : "Зберегти і побудувати новий маршрут"}
              </button>
              <button
                type="button"
                className="h-10 rounded-xl text-sm font-semibold cursor-pointer transition-[filter,box-shadow] duration-200 hover:brightness-110 hover:shadow-sm"
                style={overlayStyle}
                onClick={continueToNewRouteBuilder}
              >
                {language === "en"
                  ? "Build new route without saving"
                  : "Будувати новий маршрут без збереження"}
              </button>
              <button
                type="button"
                className="h-10 rounded-xl text-sm font-semibold cursor-pointer transition-[filter,box-shadow] duration-200 hover:brightness-110 hover:shadow-sm"
                style={overlayStyle}
                onClick={() => setShowSaveBeforeNewRouteModal(false)}
              >
                {language === "en" ? "Cancel" : "Скасувати"}
              </button>
            </div>
          </div>
        </div>
      )}

      {showSaveBeforeClearRouteModal && (
        <div className="absolute inset-0 z-30 flex items-center justify-center px-4">
          <div
            className="absolute inset-0 bg-black/30"
            onClick={() => setShowSaveBeforeClearRouteModal(false)}
          />
          <div
            className="relative w-full max-w-[380px] rounded-2xl p-4"
            style={overlayStyle}
          >
            <div
              className="text-base font-bold uppercase tracking-[0.03em] mb-3 leading-tight"
              style={{ color: isDark ? "#f4f4f5" : "#18181b" }}
            >
              {language === "en"
                ? "Save current route?"
                : "Зберегти поточний маршрут?"}
            </div>
            <input
              value={saveRouteNameDraft}
              onChange={(e) => setSaveRouteNameDraft(e.target.value)}
              placeholder={
                language === "en"
                  ? "Route name (optional)"
                  : "Назва маршруту (необов'язково)"
              }
              className="w-full h-10 rounded-xl px-3 text-sm mb-3 outline-none ring-0 focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0"
              style={{
                background: isDark
                  ? "rgba(255,255,255,0.06)"
                  : "rgba(255,255,255,0.88)",
                border: isDark
                  ? "1px solid rgba(255,255,255,0.18)"
                  : "1px solid rgba(0,0,0,0.14)",
                color: isDark ? "#e5e7eb" : "#111827",
                boxShadow: "none",
              }}
              onFocus={(e) => {
                e.currentTarget.style.border = isDark
                  ? "1px solid rgba(255,255,255,0.95)"
                  : "1px solid rgba(255,255,255,1)";
                e.currentTarget.style.boxShadow = isDark
                  ? "none"
                  : "0 0 0 1px rgba(15,23,42,0.08)";
              }}
              onBlur={(e) => {
                e.currentTarget.style.border = isDark
                  ? "1px solid rgba(255,255,255,0.18)"
                  : "1px solid rgba(0,0,0,0.14)";
                e.currentTarget.style.boxShadow = "none";
              }}
            />
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                className="h-10 rounded-xl text-sm font-semibold cursor-pointer transition-[filter,box-shadow] duration-200 hover:brightness-110 hover:shadow-sm"
                style={{
                  ...overlayStyle,
                  border: "1px solid rgba(16,185,129,0.45)",
                  color: isDark ? "#6ee7b7" : "#047857",
                }}
                onClick={() => {
                  saveRouteToHistoryWithFeedback(saveRouteNameDraft);
                  setShowSaveBeforeClearRouteModal(false);
                  clearRoute();
                }}
              >
                {language === "en" ? "Save" : "Зберегти"}
              </button>
              <button
                type="button"
                className="h-10 rounded-xl text-sm font-semibold cursor-pointer transition-[filter,box-shadow] duration-200 hover:brightness-110 hover:shadow-sm"
                style={overlayStyle}
                onClick={() => setShowSaveBeforeClearRouteModal(false)}
              >
                {language === "en" ? "Cancel" : "Скасувати"}
              </button>
            </div>
          </div>
        </div>
      )}

      {trafficEnabled &&
        hasIncidents &&
        !trafficLoading &&
        !showRoadPriority && (
          <div
            className="absolute bottom-20 left-4 z-10 max-h-48 overflow-y-auto px-3 py-2 rounded-xl text-xs"
            style={overlayStyle}
          >
            <div className="font-medium mb-1 opacity-60 text-[10px] uppercase tracking-wider">
              {language === "en" ? "Traffic Snapshot" : "Дорожня ситуація"}
            </div>
            {Object.entries(TOMTOM_ICON_CATEGORIES).map(
              ([code, cat]) => {
                const count = trafficData!.features.filter(
                  (f) => f.properties?.iconCategory === Number(code),
                ).length;
                if (!count) return null;
                return (
                  <div key={code} className="flex items-center gap-1.5 py-0.5">
                    <span className="text-[11px]">{cat.icon}</span>
                    <span style={{ color: cat.color }}>
                      {tomtomCategoryLabel(cat, language === "en" ? "en" : "uk")}
                    </span>
                    <span className="opacity-40 ml-auto pl-2">{count}</span>
                  </div>
                );
              },
            )}
          </div>
        )}

      {showRoadPriority && (
        <div
          className="absolute bottom-20 left-4 z-10 px-3 py-2.5 rounded-xl text-xs"
          style={{
            background: "rgba(13,13,13,0.88)",
            border: "1px solid rgba(255,255,255,0.12)",
            backdropFilter: "blur(20px)",
            color: "#e4e4e7",
          }}
        >
          <div className="font-semibold mb-2 opacity-50 text-[10px] uppercase tracking-widest">
            Пріоритети доріг
          </div>
          {[...ROAD_PRIORITY_LAYERS]
            .reverse()
            .map(({ id, label, color, colorDark }) => {
              const c = isDark ? colorDark : color;
              return (
                <div key={id} className="flex items-center gap-2 py-0.5">
                  <span
                    className="w-5 h-1.5 rounded-full shrink-0"
                    style={{ background: c, boxShadow: `0 0 6px ${c}88` }}
                  />
                  <span style={{ color: c }}>{label}</span>
                </div>
              );
            })}
          <div
            className="mt-2 pt-2 opacity-40 text-[9px]"
            style={{ borderTop: "1px solid rgba(255,255,255,0.1)" }}
          >
            Класифікація: Lviv RL Environment
          </div>
        </div>
      )}
    </div>
  );
}
