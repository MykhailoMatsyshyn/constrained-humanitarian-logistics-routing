import { useState, useEffect } from "react";
import { VRP_FLEET_STORAGE_KEY, parseStoredFleet } from "../vrpFleet";
import type { VrpFleetVehicle } from "../vrpFleet";

/** Persists and hydrates the active (current) VRP fleet from localStorage. */
export function useVrpFleet() {
  const [vrpFleet, setVrpFleet] = useState<VrpFleetVehicle[]>([]);
  const [vrpFleetHydrated, setVrpFleetHydrated] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(VRP_FLEET_STORAGE_KEY);
      setVrpFleet(parseStoredFleet(raw));
    } catch {
      /* ignore corrupted localStorage payload */
    } finally {
      setVrpFleetHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!vrpFleetHydrated) return;
    try {
      window.localStorage.setItem(
        VRP_FLEET_STORAGE_KEY,
        JSON.stringify(vrpFleet),
      );
    } catch {
      /* ignore write errors */
    }
  }, [vrpFleet, vrpFleetHydrated]);

  return { vrpFleet, setVrpFleet, vrpFleetHydrated };
}
