import { describe, expect, it } from "vitest";
import { computeRestrictionAccessStats } from "./restrictionAccess";
import { buildAnalyticsRestrictionsFromMapLayers } from "./mapRestrictionAnalytics";
import type {
  BridgeWay,
  HeightLimitWay,
  WeightWay,
  WidthLimitWay,
} from "@/components/LvivMap/types";

const widthWays: WidthLimitWay[] = [
  {
    id: 333067751,
    segmentIds: [333067751],
    segments: [[[24.0, 49.84]]],
    center: [24.0, 49.84],
    length_m: 10,
    maxwidth: 2,
    widthMetersFrom: "maxwidth",
    tags: { tunnel: "building_passage" },
  },
  {
    id: 32847602,
    segmentIds: [32847602],
    segments: [[[24.01, 49.85]]],
    center: [24.01, 49.85],
    length_m: 20,
    maxwidth: 3.5,
    widthMetersFrom: "width",
    tags: {},
  },
  {
    id: 1392978377,
    segmentIds: [1392978377],
    segments: [[[24.02, 49.86]]],
    center: [24.02, 49.86],
    length_m: 15,
    maxwidth: 3.5,
    widthMetersFrom: "width",
    tags: {},
  },
  {
    id: 1394930468,
    segmentIds: [1394930468],
    segments: [[[24.03, 49.87]]],
    center: [24.03, 49.87],
    length_m: 12,
    maxwidth: 3.5,
    widthMetersFrom: "width",
    tags: {},
  },
];

describe("buildAnalyticsRestrictionsFromMapLayers", () => {
  it("uses width-limit ways only (not LAYERS_QUERY bollards)", () => {
    const list = buildAnalyticsRestrictionsFromMapLayers(
      widthWays,
      [],
      [],
      [],
    );
    expect(list).toHaveLength(4);
    const widthDim = computeRestrictionAccessStats(list, {
      height: 1.3,
      width: 1.5,
      mass: 2,
      axle_load_t: 1,
    }).dimensions.find((d) => d.key === "width");
    expect(widthDim?.withLimit).toBe(4);
    expect(widthDim?.fits.ok).toBe(4);
    expect(widthDim?.fits.no).toBe(0);
  });

  it("merges height and width on the same OSM way id", () => {
    const heightWays: HeightLimitWay[] = [
      {
        id: 333067751,
        segmentIds: [333067751],
        segments: [[[24.0, 49.84]]],
        center: [24.0, 49.84],
        length_m: 10,
        maxheight: 3,
        tags: { tunnel: "building_passage" },
        isTunnel: true,
      },
    ];
    const list = buildAnalyticsRestrictionsFromMapLayers(
      widthWays,
      heightWays,
      [],
      [],
    );
    const merged = list.find(
      (r) => r.maxwidth === 2 && r.maxheight === 3,
    );
    expect(merged).toBeDefined();
    expect(merged?.isTunnel).toBe(true);
  });

  it("includes weight ways and bridges without duplicate segment ids", () => {
    const weightWays: WeightWay[] = [
      {
        id: 100,
        segmentIds: [100],
        segments: [[[24.04, 49.88]]],
        center: [24.04, 49.88],
        length_m: 30,
        maxweight: 7.5,
        maxaxleload: null,
        isBridge: false,
        tags: {},
      },
    ];
    const bridges: BridgeWay[] = [
      {
        id: 100,
        segmentIds: [100],
        segments: [[[24.04, 49.88]]],
        center: [24.04, 49.88],
        length_m: 30,
        tags: { maxweight: "20", bridge: "yes", highway: "primary" },
      },
      {
        id: 200,
        segmentIds: [200],
        segments: [[[24.05, 49.89]]],
        center: [24.05, 49.89],
        length_m: 40,
        tags: { maxweight: "15", bridge: "yes", highway: "secondary" },
      },
    ];
    const list = buildAnalyticsRestrictionsFromMapLayers(
      [],
      [],
      weightWays,
      bridges,
    );
    expect(list.filter((r) => r.maxweight === 7.5)).toHaveLength(1);
    expect(list.filter((r) => r.maxweight === 15)).toHaveLength(1);
  });
});
