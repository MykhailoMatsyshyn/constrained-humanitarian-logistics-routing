import { useState, useEffect } from "react";
import { normalizeFleetAssignments } from "../vrpFleet";
import type { SavedVrpFleet } from "../localTypes";

const SAVED_VRP_FLEETS_KEY = "bkr_saved_vrp_fleets_v1";

/** Persists and hydrates the saved VRP fleet history from localStorage. */
export function useSavedVrpFleets() {
  const [savedVrpFleets, setSavedVrpFleets] = useState<SavedVrpFleet[]>([]);
  const [savedVrpFleetsHydrated, setSavedVrpFleetsHydrated] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(SAVED_VRP_FLEETS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as SavedVrpFleet[];
      if (!Array.isArray(parsed)) return;
      const normalized = parsed
        .map((item) => ({
          ...item,
          fleet: Array.isArray(item.fleet)
            ? normalizeFleetAssignments(item.fleet)
            : [],
          runs: Array.isArray(item.runs)
            ? item.runs.map((run) => ({
                ...run,
                gaInitMode: run.gaInitMode ?? "seeded",
              }))
            : [],
        }))
        .filter((item) => item.fleet.length > 0);
      setSavedVrpFleets(normalized);
    } catch {
      /* ignore corrupted localStorage payload */
    } finally {
      setSavedVrpFleetsHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!savedVrpFleetsHydrated) return;
    try {
      window.localStorage.setItem(
        SAVED_VRP_FLEETS_KEY,
        JSON.stringify(savedVrpFleets),
      );
    } catch {
      /* ignore write errors */
    }
  }, [savedVrpFleets, savedVrpFleetsHydrated]);

  return { savedVrpFleets, setSavedVrpFleets, savedVrpFleetsHydrated };
}
