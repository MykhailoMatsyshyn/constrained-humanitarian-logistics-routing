/**
 * Build vehicle-panel analytics from the same OSM layers rendered on the map
 * (width / height / weight ways + weight-bearing bridges), not LAYERS_QUERY points.
 */

import {
  effectiveBridgeWeight,
} from "@/components/LvivMap/helpers";
import type {
  BridgeWay,
  HeightLimitWay,
  WeightWay,
  WidthLimitWay,
} from "@/components/LvivMap/types";
import type { RoadRestrictionLike } from "@/lib/restrictionAccess";

function emptyEntry(): RoadRestrictionLike {
  return {
    maxheight: null,
    maxweight: null,
    maxwidth: null,
    maxaxleload: null,
    isBridge: false,
    isTunnel: false,
  };
}

function ensure(
  byId: Map<number, RoadRestrictionLike>,
  id: number,
): RoadRestrictionLike {
  let entry = byId.get(id);
  if (!entry) {
    entry = emptyEntry();
    byId.set(id, entry);
  }
  return entry;
}

function hasAnyLimit(r: RoadRestrictionLike): boolean {
  return (
    r.maxheight !== null ||
    r.maxweight !== null ||
    r.maxwidth !== null ||
    r.maxaxleload != null
  );
}

/** Same sources as map badges/lines: width ways, height ways, weight ways, weight bridges. */
export function buildAnalyticsRestrictionsFromMapLayers(
  widthLimitWays: WidthLimitWay[],
  heightLimitWays: HeightLimitWay[],
  weightWays: WeightWay[],
  bridges: BridgeWay[],
): RoadRestrictionLike[] {
  const byId = new Map<number, RoadRestrictionLike>();
  const weightWaySegmentIds = new Set(
    weightWays.flatMap((w) => w.segmentIds),
  );

  for (const w of widthLimitWays) {
    if (w.maxwidth === null) continue;
    const entry = ensure(byId, w.id);
    entry.maxwidth = w.maxwidth;
    const tunnel = (w.tags.tunnel ?? "").toLowerCase();
    if (tunnel === "yes" || tunnel === "building_passage") {
      entry.isTunnel = true;
    }
  }

  for (const h of heightLimitWays) {
    if (h.maxheight === null) continue;
    const entry = ensure(byId, h.id);
    entry.maxheight = h.maxheight;
    if (h.isTunnel) entry.isTunnel = true;
  }

  for (const w of weightWays) {
    const entry = ensure(byId, w.id);
    if (w.maxweight !== null) entry.maxweight = w.maxweight;
    if (w.maxaxleload != null) entry.maxaxleload = w.maxaxleload;
    if (w.isBridge) entry.isBridge = true;
  }

  for (const b of bridges) {
    if (b.segmentIds.some((id) => weightWaySegmentIds.has(id))) continue;
    const { tons } = effectiveBridgeWeight(b);
    if (tons === null) continue;
    const entry = ensure(byId, b.id);
    entry.maxweight = tons;
    entry.isBridge = true;
  }

  return Array.from(byId.values()).filter(hasAnyLimit);
}
