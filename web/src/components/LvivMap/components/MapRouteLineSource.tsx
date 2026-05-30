"use client";

import { Source, Layer } from "react-map-gl/mapbox";
import type { Feature, FeatureCollection } from "geojson";
import type { ExpressionSpecification } from "mapbox-gl";

/** Fixed hex or Mapbox expression (e.g. `["get", "lineColor"]`). */
export type RouteLineColor = string | ExpressionSpecification;

type MapRouteLineSourceProps = {
  sourceId: string;
  data: Feature | FeatureCollection;
  lineColor: RouteLineColor;
  isDark: boolean;
  /** Reveal line from trimStart to trimEnd (0–1 along path length). */
  lineTrimOffset?: [number, number];
};

/**
 * Three-layer route line (glow → casing → line) — shared by A→B and VRP routes.
 */
export function MapRouteLineSource({
  sourceId,
  data,
  lineColor,
  isDark,
  lineTrimOffset,
}: MapRouteLineSourceProps) {
  const glowOpacity = isDark ? 0.28 : 0.12;
  const casingOpacity = isDark ? 0.82 : 0.6;
  const emissiveGlow = isDark ? 1.45 : 1;
  const emissiveLine = isDark ? 1.25 : 1;
  const trimPaint = lineTrimOffset
    ? ({ "line-trim-offset": lineTrimOffset } as const)
    : {};

  return (
    <Source
      id={sourceId}
      type="geojson"
      data={data}
      lineMetrics={lineTrimOffset != null}
    >
      <Layer
        id={`${sourceId}-glow`}
        type="line"
        layout={{ "line-join": "round", "line-cap": "round" }}
        paint={{
          "line-color": lineColor,
          "line-width": 16,
          "line-opacity": glowOpacity,
          "line-blur": 6,
          "line-emissive-strength": emissiveGlow,
          ...trimPaint,
        }}
      />
      <Layer
        id={`${sourceId}-casing`}
        type="line"
        layout={{ "line-join": "round", "line-cap": "round" }}
        paint={{
          "line-color": "#ffffff",
          "line-width": 7,
          "line-opacity": casingOpacity,
          ...trimPaint,
        }}
      />
      <Layer
        id={`${sourceId}-line`}
        type="line"
        layout={{ "line-join": "round", "line-cap": "round" }}
        paint={{
          "line-color": lineColor,
          "line-width": 4.5,
          "line-opacity": 1,
          "line-emissive-strength": emissiveLine,
          ...trimPaint,
        }}
      />
    </Source>
  );
}
