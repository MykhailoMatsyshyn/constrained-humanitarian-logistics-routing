import { useState, useEffect } from "react";
import type { SavedVehicleConfig } from "../localTypes";

const SAVED_VEHICLE_CONFIGS_KEY = "bkr_saved_vehicle_configs_v1";

/** Persists and hydrates the saved-vehicle-configs list from localStorage. */
export function useSavedVehicles() {
  const [savedVehicleConfigs, setSavedVehicleConfigs] = useState<
    SavedVehicleConfig[]
  >([]);
  const [savedVehicleConfigsHydrated, setSavedVehicleConfigsHydrated] =
    useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(SAVED_VEHICLE_CONFIGS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as SavedVehicleConfig[];
      if (Array.isArray(parsed)) setSavedVehicleConfigs(parsed);
    } catch {
      /* ignore corrupted localStorage payload */
    } finally {
      setSavedVehicleConfigsHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!savedVehicleConfigsHydrated) return;
    try {
      window.localStorage.setItem(
        SAVED_VEHICLE_CONFIGS_KEY,
        JSON.stringify(savedVehicleConfigs),
      );
    } catch {
      /* ignore write errors */
    }
  }, [savedVehicleConfigs, savedVehicleConfigsHydrated]);

  return {
    savedVehicleConfigs,
    setSavedVehicleConfigs,
    savedVehicleConfigsHydrated,
  };
}
