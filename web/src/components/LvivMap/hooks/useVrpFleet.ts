import { useState, useEffect } from "react";
import {
  VRP_DEMO_FLEET_SEEDED_KEY,
  VRP_FLEET_STORAGE_KEY,
  buildDemoFleet,
  parseStoredFleet,
} from "../vrpFleet";
import type { VrpFleetVehicle } from "../vrpFleet";

/** Persists and hydrates the active (current) VRP fleet from localStorage. */
export function useVrpFleet() {
  const [vrpFleet, setVrpFleet] = useState<VrpFleetVehicle[]>([]);
  const [vrpFleetHydrated, setVrpFleetHydrated] = useState(false);
  const [demoFleetAutoLoaded, setDemoFleetAutoLoaded] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(VRP_FLEET_STORAGE_KEY);
      if (raw === null) {
        setVrpFleet(buildDemoFleet());
        setDemoFleetAutoLoaded(true);
        return;
      }
      const fleet = parseStoredFleet(raw);
      const demoDeclined =
        window.localStorage.getItem(VRP_DEMO_FLEET_SEEDED_KEY) === "1";
      if (fleet.length === 0 && !demoDeclined) {
        setVrpFleet(buildDemoFleet());
        setDemoFleetAutoLoaded(true);
        return;
      }
      setVrpFleet(fleet);
    } catch {
      setVrpFleet(buildDemoFleet());
      setDemoFleetAutoLoaded(true);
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

  return {
    vrpFleet,
    setVrpFleet,
    vrpFleetHydrated,
    demoFleetAutoLoaded,
  };
}
