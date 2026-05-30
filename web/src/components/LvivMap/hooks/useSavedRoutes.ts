import { useState, useEffect } from "react";
import type { SavedRouteItem } from "../localTypes";

const SAVED_ROUTES_KEY = "bkr_saved_routes_v1";

/** Persists and hydrates the saved-routes list from localStorage. */
export function useSavedRoutes() {
  const [savedRoutes, setSavedRoutes] = useState<SavedRouteItem[]>([]);
  const [savedRoutesHydrated, setSavedRoutesHydrated] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(SAVED_ROUTES_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as SavedRouteItem[];
      if (Array.isArray(parsed)) setSavedRoutes(parsed);
    } catch {
      /* ignore corrupted localStorage payload */
    } finally {
      setSavedRoutesHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!savedRoutesHydrated) return;
    try {
      window.localStorage.setItem(SAVED_ROUTES_KEY, JSON.stringify(savedRoutes));
    } catch {
      /* ignore write errors */
    }
  }, [savedRoutes, savedRoutesHydrated]);

  return { savedRoutes, setSavedRoutes, savedRoutesHydrated };
}
