import { useState, useEffect, useCallback, useRef, type RefObject } from "react";
import type { MapRef } from "react-map-gl/mapbox";
import { MAP_STYLES } from "../map-styles";
import { applyFog, getTimePreset } from "../helpers";
import type { ColorTheme, LightPreset } from "../types";

type TerrainCapableMap = {
  getSource: (id: string) => unknown;
  addSource: (id: string, source: Record<string, unknown>) => void;
  setTerrain: (
    terrain: { source: string; exaggeration?: number } | null,
  ) => void;
};

/**
 * Mapbox Standard basemap config. Facades add windows and wall detail to the
 * 3D buildings; trees and landmark models make the 3D view look real.
 */
function basemapConfig(lightPreset: LightPreset, colorTheme: ColorTheme) {
  return {
    lightPreset,
    colorTheme,
    show3dObjects: true,
    show3dBuildings: true,
    show3dFacades: true,
    show3dTrees: true,
    show3dLandmarks: true,
    showTransitLabels: true,
    showPointOfInterestLabels: true,
    showRoadLabels: true,
    showPlaceLabels: true,
  };
}

interface UseMapStyleParams {
  darkMode: boolean;
  mapRef: RefObject<MapRef | null>;
}

/** Manages map style selection, 3D terrain, light presets, and fog. */
export function useMapStyle({ darkMode, mapRef }: UseMapStyleParams) {
  const [pickedStyleId, setPickedStyleId] = useState<string | null>(null);
  const [is3D, setIs3D] = useState(false);
  // When true, the next 3D on/off change does not move the camera (the route
  // drive view runs its own camera).
  const keepCameraRef = useRef(false);
  const set3DKeepCamera = useCallback(
    (v: boolean) => {
      if (v === is3D) return;
      keepCameraRef.current = true;
      setIs3D(v);
    },
    [is3D],
  );
  const [lightPreset, setLightPreset] = useState<LightPreset>(getTimePreset);
  const [colorTheme, setColorTheme] = useState<ColorTheme>("default");
  const [styleReady, setStyleReady] = useState(false);

  const activeStyle = pickedStyleId
    ? MAP_STYLES.find((s) => s.id === pickedStyleId) ?? MAP_STYLES.find((s) => s.id === "standard")!
    : MAP_STYLES.find((s) => s.id === "standard")!;

  const isStandard = activeStyle.isStandard;
  const isDark = isStandard
    ? lightPreset === "dusk" || lightPreset === "night"
    : activeStyle.dark;

  // Sync light preset with the app-level dark-mode toggle.
  useEffect(() => {
    if (isStandard) setLightPreset(darkMode ? "night" : "day");
  }, [darkMode, isStandard]);

  // Reset style-ready whenever the active URL changes.
  useEffect(() => {
    setStyleReady(false);
  }, [activeStyle.url]);

  const onAfterStyleLoad = useCallback(
    (map: unknown) => {
      const terrainMap = map as TerrainCapableMap;
      try {
        if (!terrainMap.getSource("mapbox-dem")) {
          terrainMap.addSource("mapbox-dem", {
            type: "raster-dem",
            url: "mapbox://mapbox.mapbox-terrain-dem-v1",
            tileSize: 512,
            maxzoom: 14,
          });
        }
        terrainMap.setTerrain(
          is3D ? { source: "mapbox-dem", exaggeration: 1.12 } : null,
        );
      } catch {
        /* ignore terrain setup failures */
      }

      setStyleReady(true);
      if (isStandard) {
        try {
          (
            map as {
              setConfig?: (
                scope: string,
                config: Record<string, unknown>,
              ) => void;
            }
          ).setConfig?.("basemap", basemapConfig(lightPreset, colorTheme));
        } catch {
          /* ignore */
        }
      } else {
        applyFog(map, is3D, isDark);
      }
    },
    [isStandard, lightPreset, colorTheme, is3D, isDark],
  );

  const removeMapboxBottomLeftControl = useCallback(() => {
    const map = mapRef.current?.getMap();
    if (!map) return;
    const container = map.getContainer();
    container
      .querySelectorAll(
        ".mapboxgl-ctrl-bottom-left, .mapboxgl-ctrl-logo, .mapboxgl-ctrl-attrib",
      )
      .forEach((node) => node.remove());
  }, [mapRef]);

  const handleMapLoad = useCallback(() => {
    const map = mapRef.current?.getMap();
    if (!map) return;
    onAfterStyleLoad(map);
    removeMapboxBottomLeftControl();
    map.on("style.load", () => {
      onAfterStyleLoad(mapRef.current?.getMap());
      removeMapboxBottomLeftControl();
    });
  }, [onAfterStyleLoad, removeMapboxBottomLeftControl, mapRef]);

  // Remove Mapbox attribution control via mutation observer.
  useEffect(() => {
    const map = mapRef.current?.getMap();
    if (!map) return;
    const container = map.getContainer();

    removeMapboxBottomLeftControl();
    const observer = new MutationObserver(() => {
      removeMapboxBottomLeftControl();
    });

    observer.observe(container, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [removeMapboxBottomLeftControl, mapRef]);

  // Apply basemap config changes after style is ready.
  useEffect(() => {
    if (!styleReady || !isStandard) return;
    const map = mapRef.current?.getMap();
    if (!map) return;
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (map as any).setConfig("basemap", basemapConfig(lightPreset, colorTheme));
    } catch {
      /* ignore */
    }
  }, [styleReady, isStandard, lightPreset, colorTheme, mapRef]);

  // Apply 3D terrain and fog when toggled.
  useEffect(() => {
    if (!styleReady) return;
    const map = mapRef.current?.getMap();
    if (!map) return;
    const terrainMap = map as unknown as TerrainCapableMap;
    // Set terrain one frame later. Mapbox fills the new terrain's properties
    // only on its next frame; a source removed before that (e.g. React's
    // dev double-mount of the sources that appear with styleReady) crashes
    // in updateTerrain.
    const raf = requestAnimationFrame(() => {
      try {
        if (!terrainMap.getSource("mapbox-dem")) {
          terrainMap.addSource("mapbox-dem", {
            type: "raster-dem",
            url: "mapbox://mapbox.mapbox-terrain-dem-v1",
            tileSize: 512,
            maxzoom: 14,
          });
        }
        terrainMap.setTerrain(
          is3D ? { source: "mapbox-dem", exaggeration: 1.12 } : null,
        );
      } catch {
        /* ignore terrain setup failures */
      }
    });
    if (!isStandard) applyFog(map, is3D, isDark);
    if (keepCameraRef.current) {
      keepCameraRef.current = false;
      return () => cancelAnimationFrame(raf);
    }
    map.easeTo({
      pitch: is3D ? (isStandard ? 55 : 52) : 0,
      bearing: is3D ? -10 : 0,
      zoom: is3D ? 14 : 12,
      duration: 900,
    });
    return () => cancelAnimationFrame(raf);
  }, [is3D, styleReady, isStandard, isDark, mapRef]);

  return {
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
    onAfterStyleLoad,
    removeMapboxBottomLeftControl,
  };
}
