"use client";

import { useTheme } from "next-themes";
import { useCallback, useEffect, useRef, useState } from "react";
import { LvivMap } from "@/components/LvivMap";
import { Header } from "@/components/Header";
import { useLanguage } from "@/components/LanguageProvider";
import {
  VehiclePanel,
  mergeVehicleParams,
  type VehicleParams,
} from "@/components/VehiclePanel";
import type { RoadRestrictionLike } from "@/lib/restrictionAccess";
import type {
  RouteAlgorithm,
  SavedRouteSummary,
  SavedVehicleSummary,
  VehicleParams as MapVehicleParams,
} from "@/components/LvivMap/types";

export default function Home() {
  const { resolvedTheme } = useTheme();
  const { language } = useLanguage();
  const [mounted, setMounted] = useState(false);
  const [ready, setReady] = useState(false);
  const [algorithm, setAlgorithm] = useState<RouteAlgorithm>("dijkstra");
  const [vehicleParams, setVehicleParams] = useState<VehicleParams>(() =>
    mergeVehicleParams({}),
  );
  const [restrictions, setRestrictions] = useState<RoadRestrictionLike[]>([]);
  const [panelOpen, setPanelOpen] = useState(true);
  const [leftPanelOpen, setLeftPanelOpen] = useState(true);
  const [vehiclePanelOpen, setVehiclePanelOpen] = useState(false);
  const [savedRoutes, setSavedRoutes] = useState<SavedRouteSummary[]>([]);
  const [savedVehicles, setSavedVehicles] = useState<SavedVehicleSummary[]>([]);
  const [selectedSavedRouteId, setSelectedSavedRouteId] = useState<
    string | null
  >(null);
  const [selectedSavedVehicleId, setSelectedSavedVehicleId] = useState<
    string | null
  >(null);
  const saveVehicleToCatalogRef = useRef<
    ((name?: string) => string | undefined) | null
  >(null);

  useEffect(() => setMounted(true), []);

  const onSavedEntitiesChange = useCallback(
    ({
      routes,
      vehicles,
    }: {
      routes: SavedRouteSummary[];
      vehicles: SavedVehicleSummary[];
    }) => {
      setSavedRoutes(routes);
      setSavedVehicles(vehicles);
      setSelectedSavedRouteId((id) =>
        id && !routes.some((route) => route.id === id) ? null : id,
      );
      setSelectedSavedVehicleId((id) =>
        id && !vehicles.some((vehicle) => vehicle.id === id) ? null : id,
      );
    },
    [],
  );

  const onMapReady = useCallback(() => setReady(true), []);

  const onVehicleParamsChange = useCallback((v: MapVehicleParams) => {
    setVehicleParams(mergeVehicleParams(v));
  }, []);

  return (
    <div className="relative w-full h-screen overflow-hidden bg-white dark:bg-zinc-950">
      {/* Loading overlay */}
      {!ready && (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-white dark:bg-zinc-950 transition-opacity duration-500">
          <div className="w-8 h-8 rounded-full border-2 border-zinc-200 border-t-zinc-800 dark:border-zinc-700 dark:border-t-zinc-200 animate-spin" />
          <span className="text-xs text-zinc-400 dark:text-zinc-500 tracking-widest uppercase">
            {language === "en" ? "Loading" : "Завантаження"}
          </span>
        </div>
      )}

      {ready && (
        <VehiclePanel
          params={vehicleParams}
          onParamsChange={setVehicleParams}
          restrictions={restrictions}
          panelOpen={vehiclePanelOpen}
          onPanelOpenChange={setVehiclePanelOpen}
          onSaveVehicle={(name) => {
            const id = saveVehicleToCatalogRef.current?.(name);
            if (id) setSelectedSavedVehicleId(id);
            return id;
          }}
          showTrigger={false}
          leftSidebarOpen={leftPanelOpen}
          rightSidebarOpen={panelOpen}
        />
      )}
      {ready && (
        <Header
          algorithm={algorithm}
          onAlgorithmChange={setAlgorithm}
          savedRoutes={savedRoutes}
          savedVehicles={savedVehicles}
          selectedSavedRouteId={selectedSavedRouteId}
          selectedSavedVehicleId={selectedSavedVehicleId}
          onSelectSavedRoute={setSelectedSavedRouteId}
          onSelectSavedVehicle={setSelectedSavedVehicleId}
        />
      )}

      {/* Map */}
      <div className="w-full h-full">
        {mounted && (
          <LvivMap
            darkMode={resolvedTheme === "dark"}
            onReady={onMapReady}
            algorithm={algorithm}
            onAlgorithmChange={setAlgorithm}
            vehicleParams={vehicleParams}
            onVehicleParamsChange={onVehicleParamsChange}
            onRestrictionsLoaded={setRestrictions}
            panelOpen={panelOpen}
            onTogglePanel={() => setPanelOpen((v) => !v)}
            leftPanelOpen={leftPanelOpen}
            onToggleLeftPanel={() => setLeftPanelOpen((v) => !v)}
            onOpenVehiclePanel={() => setVehiclePanelOpen(true)}
            selectedSavedRouteId={selectedSavedRouteId}
            selectedSavedVehicleId={selectedSavedVehicleId}
            onSavedEntitiesChange={onSavedEntitiesChange}
            onRegisterSaveVehicle={(save) => {
              saveVehicleToCatalogRef.current = save;
            }}
          />
        )}
      </div>
    </div>
  );
}
