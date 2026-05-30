import type { AashtoVehicleType } from "./aashto";

/** Static SVG path under `public/icons/vehicles/` (filename = AASHTO type code). */
export function vehicleTypeIconPath(type: AashtoVehicleType): string {
  return `/icons/vehicles/${type}.svg`;
}
