"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { CSSProperties, ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { Layer, Marker, Source, useMap } from "react-map-gl/mapbox";
import type { MapRef } from "react-map-gl/mapbox";
import type { Map as MapboxMap, MapMouseEvent, PointLike } from "mapbox-gl";
import type {
  Feature,
  FeatureCollection,
  LineString,
  Point,
  Polygon,
} from "geojson";
import { groupBlockersForZoom } from "../routeBlockers";
import type { BlockerGroup, BlockReason, RouteBlocker } from "../routeBlockers";
import { makeProjector } from "../restrictionPlaces";
import type { Gate, RestrictionPlace } from "../restrictionPlaces";
import { HeightLimitSign } from "./HeightLimitSign";
import { WidthRoadSign } from "./WidthRoadSign";

export type MapRouteBlocker = RouteBlocker<RestrictionPlace>;

/**
 * The real route compared with the same trip for a small car (no vehicle
 * limits): where the car would go another way, and what the detour costs.
 */
export type RouteDetour = {
  /** Parts of the car route that the real route does not follow. */
  parts: [number, number][][];
  /** Real route minus car route; null when the API gave no number. */
  extraM: number | null;
  extraSec: number | null;
};

const RED = "#e30613";
const WHITE = "#f8fafc";

/** Layer ids (index.tsx skips its own click handling when one is hit). */
const SIGN_LAYER = "route-blockers-signs";
const SECTION_LAYER = "route-blockers-section";
const GATE_LAYER = "route-blockers-gates";
export const ROUTE_BLOCKER_LAYERS = [SIGN_LAYER, SECTION_LAYER, GATE_LAYER];

/** True when a map click hit a blocker sign, section or gate. */
export function hitsRouteBlocker(map: MapboxMap | undefined, point: PointLike) {
  if (!map) return false;
  const layers = ROUTE_BLOCKER_LAYERS.filter((id) => !!map.getLayer(id));
  return (
    layers.length > 0 && map.queryRenderedFeatures(point, { layers }).length > 0
  );
}

// ─── 3D sizes (metres) ──────────────────────────────────────────────────────

/** Gates and roadside poles appear from this zoom. */
const GATE_MINZOOM = 15;
/** Height of the striped beam above the limit. */
const BEAM_H = 0.42;
/** Beam depth along the road. */
const BEAM_T = 0.3;
/** Length of one red or white stripe on the beam. */
const STRIPE_M = 0.9;
/** Post size and stripe length on the posts. */
const POST_W = 0.32;
const POST_STRIPE = 0.5;
/** Roadside pole for weight / width signs. */
const POLE_H = 2.4;
const POLE_W = 0.1;

// ─── Text helpers ───────────────────────────────────────────────────────────

function num(v: number, en: boolean) {
  const s = Number.isInteger(v) ? String(v) : v.toFixed(1);
  return en ? s : s.replace(".", ",");
}

export function reasonLabel(x: BlockReason, en: boolean) {
  const unit =
    x.key === "mass" || x.key === "axle" ? (en ? "t" : "т") : en ? "m" : "м";
  const name = {
    height: en ? "Height" : "Висота",
    width: en ? "Width" : "Ширина",
    mass: en ? "Weight" : "Маса",
    axle: en ? "Axle load" : "Навантаження на вісь",
  }[x.key];
  return {
    name,
    unit,
    limit: `${num(x.limit, en)} ${unit}`,
    value: `${num(x.value, en)} ${unit}`,
    over: `+${num(Math.round((x.value - x.limit) * 10) / 10, en)} ${unit}`,
  };
}

/** Price of the detour, like "+2,7 км · +3 хв". Empty when it costs nothing. */
export function detourCost(d: RouteDetour | null | undefined, en: boolean) {
  if (!d) return "";
  const out: string[] = [];
  if (d.extraM != null && d.extraM >= 50)
    out.push(
      d.extraM >= 1000
        ? `+${num(Math.round(d.extraM / 100) / 10, en)} ${en ? "km" : "км"}`
        : `+${Math.round(d.extraM / 10) * 10} ${en ? "m" : "м"}`,
    );
  if (d.extraSec != null && d.extraSec >= 20)
    out.push(
      d.extraSec >= 60
        ? `+${Math.round(d.extraSec / 60)} ${en ? "min" : "хв"}`
        : `+${Math.round(d.extraSec / 10) * 10} ${en ? "s" : "с"}`,
    );
  return out.join(" · ");
}

/** Short text like "height ≤ 3 m" for badges and alerts. */
export function blockerShort(b: MapRouteBlocker, en: boolean) {
  const x = b.reasons[0];
  const l = reasonLabel(x, en);
  return `${l.name.toLowerCase()} ≤ ${l.limit}`;
}

/** What the place is: "Railway bridge", "Tunnel", "Height barrier"… */
function placeKindLabel(r: RestrictionPlace, en: boolean) {
  if (r.kind === "crossing")
    return r.structure === "rail"
      ? en
        ? "Railway bridge"
        : "Залізничний міст"
      : en
        ? "Bridge over the road"
        : "Міст над дорогою";
  if (r.kind === "tunnel") {
    const passage = r.parts.every((p) => p.isCovered && !p.isTunnel);
    return passage
      ? en
        ? "Passage under a building"
        : "Проїзд під будівлею"
      : en
        ? "Tunnel"
        : "Тунель";
  }
  if (r.kind === "barrier") return en ? "Height barrier" : "Обмежувач висоти";
  if (r.isBridge) return en ? "Bridge" : "Міст";
  return en ? "Road section" : "Ділянка дороги";
}

// ─── Signs ──────────────────────────────────────────────────────────────────

function WeightSign({
  tonnes,
  size,
  en,
}: {
  tonnes: number;
  size: number;
  en: boolean;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      style={{ display: "block" }}
      aria-hidden
    >
      <circle
        cx="50"
        cy="50"
        r="47"
        fill="#fff"
        stroke="#1a1a1a"
        strokeWidth="2"
      />
      <circle
        cx="50"
        cy="50"
        r="40"
        fill="#fff"
        stroke={RED}
        strokeWidth="11"
      />
      <text
        x="50"
        y="60"
        textAnchor="middle"
        fontSize="30"
        fontWeight="700"
        fill="#0a0a0a"
        fontFamily="system-ui, sans-serif"
      >
        {num(tonnes, en)}
        <tspan fontSize="16">{en ? "t" : "т"}</tspan>
      </text>
    </svg>
  );
}

function BlockerSign({
  x,
  size,
  en,
  flat,
}: {
  x: BlockReason;
  size: number;
  en: boolean;
  /** No CSS shadow (map images draw their own). */
  flat?: boolean;
}) {
  const dec = en ? "." : ",";
  const unit = en ? "m" : "м";
  const style = flat ? { filter: "none" } : undefined;
  if (x.key === "height")
    return (
      <HeightLimitSign
        meters={x.limit}
        size={size}
        decimal={dec}
        unitChar={unit}
        style={style}
      />
    );
  if (x.key === "width")
    return (
      <WidthRoadSign
        meters={x.limit}
        size={size}
        decimal={dec}
        unitChar={unit}
        style={style}
      />
    );
  return <WeightSign tonnes={x.limit} size={size} en={en} />;
}

/*
 * Map sign images. The road sign SVG is drawn once into a canvas with a soft
 * shadow (a red glow when the route goes through the place) and an optional
 * count chip, then added to the map style as an image.
 */
const DPR = 2;
/** Room around the sign for the shadow and the count chip (px). */
const PAD = 9;
const SIGN_PX = 30;
const SIGN_HOT_PX = 34;

type SignSpec = {
  id: string;
  x: BlockReason;
  hot: boolean;
  count: number;
  en: boolean;
};

function signSpec(
  x: BlockReason,
  hot: boolean,
  count: number,
  en: boolean,
): SignSpec {
  return {
    id: `bkr-blk:${x.key}:${x.limit}:${hot ? 1 : 0}:${count}:${en ? "en" : "uk"}`,
    x,
    hot,
    count,
    en,
  };
}

const signImages = new Map<string, ImageData>();
const signJobs = new Map<string, Promise<ImageData | null>>();

/** Render a React SVG element to markup (outside React's render cycle). */
function svgMarkup(node: ReactElement) {
  const host = document.createElement("div");
  const root = createRoot(host);
  flushSync(() => root.render(node));
  const svg = host.querySelector("svg");
  const s = svg ? new XMLSerializer().serializeToString(svg) : "";
  root.unmount();
  return s;
}

async function drawSign(s: SignSpec): Promise<ImageData | null> {
  // Leave the current React commit before rendering another root.
  await Promise.resolve();
  const size = s.hot ? SIGN_HOT_PX : SIGN_PX;
  const markup = svgMarkup(<BlockerSign x={s.x} size={size} en={s.en} flat />);
  if (!markup) return null;
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
  try {
    await img.decode();
  } catch {
    return null;
  }
  const W = size + PAD * 2;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = W * DPR;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.scale(DPR, DPR);
  const c = W / 2;

  if (s.hot) {
    // Soft red glow behind the sign: "the route goes through here".
    ctx.save();
    ctx.shadowColor = "rgba(227, 6, 19, 0.6)";
    ctx.shadowBlur = 9;
    ctx.fillStyle = "rgba(227, 6, 19, 0.22)";
    ctx.beginPath();
    ctx.arc(c, c, size / 2 + 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.save();
  ctx.shadowColor = "rgba(15, 23, 42, 0.34)";
  ctx.shadowBlur = 5;
  ctx.shadowOffsetY = 1.5;
  ctx.drawImage(img, PAD, PAD, size, size);
  ctx.restore();

  if (s.count > 1) {
    const text = String(s.count);
    ctx.font = "700 10px ui-sans-serif, system-ui, -apple-system, sans-serif";
    const h = 15;
    const w = Math.max(h, ctx.measureText(text).width + 8);
    const x = Math.min(W - 1 - w, PAD + size * 0.72);
    const y = PAD - 3;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, h / 2);
    ctx.save();
    ctx.shadowColor = "rgba(15, 23, 42, 0.3)";
    ctx.shadowBlur = 3;
    ctx.shadowOffsetY = 1;
    ctx.fillStyle = "#0f172a";
    ctx.fill();
    ctx.restore();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, x + w / 2, y + h / 2 + 0.5);
  }
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

function loadSign(s: SignSpec) {
  let job = signJobs.get(s.id);
  if (!job) {
    job = drawSign(s).then((data) => {
      if (data) signImages.set(s.id, data);
      else signJobs.delete(s.id);
      return data;
    });
    signJobs.set(s.id, job);
  }
  return job;
}

function addSignImage(map: MapboxMap, id: string) {
  const data = signImages.get(id);
  if (!data || map.hasImage(id)) return;
  map.addImage(id, data, { pixelRatio: DPR });
}

// ─── 3D geometry ────────────────────────────────────────────────────────────

type BoxProps = { color: string; base: number; top: number; bid: number };
type Projector = ReturnType<typeof makeProjector>;

/** A box around point `c` (metres), turned to the road direction. */
function box(
  P: Projector,
  c: [number, number],
  bearing: number,
  across: [number, number],
  along: [number, number],
  props: BoxProps,
): Feature<Polygon, BoxProps> {
  const b = (bearing * Math.PI) / 180;
  const u: [number, number] = [Math.sin(b), Math.cos(b)]; // along the road
  const v: [number, number] = [Math.cos(b), -Math.sin(b)]; // across the road
  const at = (s: number, t: number) =>
    P.ll([c[0] + v[0] * s + u[0] * t, c[1] + v[1] * s + u[1] * t]);
  const ring = [
    at(across[0], along[0]),
    at(across[1], along[0]),
    at(across[1], along[1]),
    at(across[0], along[1]),
    at(across[0], along[0]),
  ];
  return {
    type: "Feature",
    properties: props,
    geometry: { type: "Polygon", coordinates: [ring] },
  };
}

/**
 * A height gate: a red-and-white beam across the whole road whose lower edge
 * is exactly at the limit height, on two striped posts at the road edges.
 */
function gateBoxes(g: Gate, limitM: number, bid: number) {
  const P = makeProjector(g.lat);
  const c = P.xy([g.lng, g.lat]);
  const half = g.widthM / 2 + 0.5;
  const top = limitM + BEAM_H;
  const out: Feature<Polygon, BoxProps>[] = [];
  // An odd number of stripes, so both ends are red.
  let n = Math.max(5, Math.round((half * 2) / STRIPE_M));
  if (n % 2 === 0) n += 1;
  const step = (half * 2) / n;
  for (let i = 0; i < n; i++)
    out.push(
      box(
        P,
        c,
        g.bearing,
        [-half + i * step, -half + (i + 1) * step],
        [-BEAM_T / 2, BEAM_T / 2],
        { color: i % 2 === 0 ? RED : WHITE, base: limitM, top, bid },
      ),
    );
  for (const side of [-half, half])
    for (let z = 0, k = 0; z < top; z += POST_STRIPE, k++)
      out.push(
        box(
          P,
          c,
          g.bearing,
          [side - POST_W / 2, side + POST_W / 2],
          [-POST_W / 2, POST_W / 2],
          {
            color: k % 2 === 0 ? RED : WHITE,
            base: z,
            top: Math.min(top, z + POST_STRIPE),
            bid,
          },
        ),
      );
  return out;
}

/** Where a roadside pole stands: at the road edge, next to the place. */
function poleSpot(r: RestrictionPlace): [number, number] {
  const P = makeProjector(r.lat);
  const c = P.xy([r.lng, r.lat]);
  const off = (r.roadWidthM ?? 6) / 2 + 0.8;
  const b = (r.bearing * Math.PI) / 180;
  return P.ll([c[0] + Math.cos(b) * off, c[1] - Math.sin(b) * off]);
}

function poleBox(spot: [number, number], bid: number) {
  const P = makeProjector(spot[1]);
  const w: [number, number] = [-POLE_W / 2, POLE_W / 2];
  return box(P, P.xy(spot), 0, w, w, {
    color: "#94a3b8",
    base: 0,
    top: POLE_H,
    bid,
  });
}

// ─── Layer ──────────────────────────────────────────────────────────────────

type SignProps = {
  icon: string;
  anchor: "center" | "bottom";
  z: number;
  scale: number;
  sort: number;
  gkey: string;
};

/**
 * Why the route goes the way it does. For each place near the route where the
 * vehicle does not fit:
 * - the real road sign stands at the place (close places share one sign with
 *   a count when zoomed out);
 * - the road part the vehicle can't use is a thin red-and-white dashed line;
 * - in 3D, a striped height gate hangs across the road at exactly the limit
 *   height, with the sign on top (weight / width signs stand on a pole).
 * Clicking a sign opens a small card under the place.
 */
export function RouteBlockersLayer({
  blockers,
  activeId,
  onSelect,
  isDark,
  language,
  overlayStyle,
  show3D,
  detour,
}: {
  blockers: MapRouteBlocker[];
  /** Comparison with the car route (for the text on the card). */
  detour?: RouteDetour | null;
  activeId: number | null;
  onSelect: (id: number | null) => void;
  isDark: boolean;
  language: string;
  overlayStyle: CSSProperties;
  /** Draw 3D gates and lift the signs (only useful when the map is tilted). */
  show3D: boolean;
}) {
  const en = language === "en";
  const { current: mapRef } = useMap();
  const zoom = useMapZoom(mapRef);
  const groups = useMemo(
    () => groupBlockersForZoom(blockers, zoom),
    [blockers, zoom],
  );
  const near3D = show3D && zoom >= GATE_MINZOOM;

  // Sign images the map needs now, and the ones already added.
  const specs = useMemo(() => {
    const m = new Map<string, SignSpec>();
    for (const g of groups) {
      const s = signSpec(
        g.lead.reasons[0],
        g.members.some((x) => x.onRoute),
        g.members.length,
        en,
      );
      m.set(s.id, s);
    }
    return [...m.values()];
  }, [groups, en]);
  const [ready, setReady] = useState<ReadonlySet<string>>(() => new Set());
  useEffect(() => {
    const map = mapRef?.getMap();
    if (!map) return;
    let alive = true;
    Promise.all(specs.map(loadSign)).then(() => {
      if (!alive) return;
      for (const s of specs) addSignImage(map, s.id);
      setReady((prev) => {
        const ids = specs.map((s) => s.id).filter((id) => signImages.has(id));
        return ids.every((id) => prev.has(id))
          ? prev
          : new Set([...prev, ...ids]);
      });
    });
    return () => {
      alive = false;
    };
  }, [mapRef, specs]);
  // A new map style drops all images: add ours back when it asks for them.
  useEffect(() => {
    const map = mapRef?.getMap();
    if (!map) return;
    const onMissing = (e: { id: string }) => addSignImage(map, e.id);
    map.on("styleimagemissing", onMissing);
    return () => {
      map.off("styleimagemissing", onMissing);
    };
  }, [mapRef]);

  const signs = useMemo<FeatureCollection<Point, SignProps>>(() => {
    const features: Feature<Point, SignProps>[] = [];
    const add = (p: SignProps, at: [number, number]) =>
      features.push({
        type: "Feature",
        properties: p,
        geometry: { type: "Point", coordinates: at },
      });
    for (const g of groups) {
      const hot = g.members.some((m) => m.onRoute);
      const s = signSpec(g.lead.reasons[0], hot, g.members.length, en);
      if (!ready.has(s.id)) continue;
      const active = g.members.some((m) => m.r.id === activeId);
      const base = {
        icon: s.id,
        scale: active ? 1.12 : 1,
        sort: (active ? 4 : 0) + (hot ? 2 : 0),
        gkey: g.key,
      };
      const single = g.members.length === 1 ? g.lead : null;
      const height = single?.reasons.find((x) => x.key === "height");
      if (near3D && single && height && single.gates.length > 0) {
        // On top of each gate (a tunnel has one at each mouth).
        for (const gate of single.gates)
          add(
            { ...base, anchor: "bottom", z: height.limit + BEAM_H + 0.05 },
            [gate.lng, gate.lat],
          );
      } else if (near3D && single) {
        add({ ...base, anchor: "bottom", z: POLE_H }, poleSpot(single.r));
      } else {
        add({ ...base, anchor: "center", z: 0 }, [g.lng, g.lat]);
      }
    }
    return { type: "FeatureCollection", features };
  }, [groups, ready, activeId, near3D, en]);

  const sections = useMemo<FeatureCollection<LineString>>(
    () => ({
      type: "FeatureCollection",
      features: blockers.flatMap((b) =>
        b.section
          .filter((line) => line.length > 1)
          .map((line) => ({
            type: "Feature" as const,
            properties: {
              hot: b.onRoute,
              active: b.r.id === activeId,
              bid: b.r.id,
            },
            geometry: { type: "LineString" as const, coordinates: line },
          })),
      ),
    }),
    [blockers, activeId],
  );

  const gates = useMemo<FeatureCollection<Polygon, BoxProps>>(() => {
    const features: Feature<Polygon, BoxProps>[] = [];
    if (show3D)
      for (const b of blockers) {
        const h = b.reasons.find((x) => x.key === "height");
        if (h && b.gates.length > 0)
          for (const g of b.gates) features.push(...gateBoxes(g, h.limit, b.r.id));
        else features.push(poleBox(poleSpot(b.r), b.r.id));
      }
    return { type: "FeatureCollection", features };
  }, [blockers, show3D]);

  // Clicks and the hand cursor. A ref keeps one listener with fresh data.
  const live = useRef({ groups, activeId, onSelect });
  useEffect(() => {
    live.current = { groups, activeId, onSelect };
  });
  useEffect(() => {
    const map = mapRef?.getMap();
    if (!map) return;
    const hit = (e: MapMouseEvent) => {
      const layers = ROUTE_BLOCKER_LAYERS.filter((id) => !!map.getLayer(id));
      return layers.length
        ? map.queryRenderedFeatures(e.point, { layers })[0]
        : undefined;
    };
    const onClick = (e: MapMouseEvent) => {
      const f = hit(e);
      if (!f) return;
      const { groups: gs, activeId: cur, onSelect: select } = live.current;
      const p = f.properties ?? {};
      if (f.layer?.id === SIGN_LAYER) {
        const g = gs.find((x) => x.key === p.gkey);
        if (!g) return;
        const isOpen = g.members.some((m) => m.r.id === cur);
        if (g.members.length > 1 && !isOpen) zoomInto(map, g);
        else select(isOpen ? null : g.lead.r.id);
        return;
      }
      // A gate, a pole or the dashed section: open that place's card.
      if (typeof p.bid === "number") select(p.bid === cur ? null : p.bid);
    };
    let pointer = false;
    const onMove = (e: MapMouseEvent) => {
      const over = !!hit(e);
      if (over === pointer) return;
      pointer = over;
      map.getCanvas().style.cursor = over ? "pointer" : "";
    };
    map.on("click", onClick);
    map.on("mousemove", onMove);
    return () => {
      map.off("click", onClick);
      map.off("mousemove", onMove);
      if (pointer) map.getCanvas().style.cursor = "";
    };
  }, [mapRef]);

  const active = blockers.find((b) => b.r.id === activeId) ?? null;

  // Keep the open card on screen: it hangs under the place.
  const activeLngLat = active ? ([active.r.lng, active.r.lat] as const) : null;
  useEffect(() => {
    const map = mapRef?.getMap();
    if (!map || !activeLngLat || map.isMoving()) return;
    const p = map.project([activeLngLat[0], activeLngLat[1]]);
    const h = map.getContainer().clientHeight;
    if (p.y > h * 0.56) map.panBy([0, p.y - h * 0.42], { duration: 600 });
    // Only when another place opens, not on every map move.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId, mapRef]);

  if (blockers.length === 0) return null;

  return (
    <>
      <Source id="route-blockers-sections" type="geojson" data={sections}>
        <Layer
          id="route-blockers-section-glow"
          type="line"
          minzoom={12}
          layout={{ "line-join": "round", "line-cap": "round" }}
          paint={{
            "line-color": RED,
            "line-opacity": [
              "case",
              ["get", "active"],
              0.42,
              ["get", "hot"],
              0.3,
              0.16,
            ],
            "line-width": ["interpolate", ["linear"], ["zoom"], 12, 5, 18, 20],
            "line-blur": ["interpolate", ["linear"], ["zoom"], 12, 2, 18, 7],
            "line-emissive-strength": 1,
          }}
        />
        <Layer
          id="route-blockers-section-base"
          type="line"
          minzoom={12}
          layout={{ "line-join": "round", "line-cap": "round" }}
          paint={{
            "line-color": "#ffffff",
            "line-opacity": ["case", ["get", "hot"], 0.95, 0.8],
            "line-width": ["interpolate", ["linear"], ["zoom"], 12, 1.5, 18, 5],
            "line-emissive-strength": 1,
          }}
        />
        <Layer
          id={SECTION_LAYER}
          type="line"
          minzoom={12}
          layout={{ "line-join": "round", "line-cap": "butt" }}
          paint={{
            "line-color": RED,
            "line-opacity": ["case", ["get", "hot"], 1, 0.75],
            "line-width": ["interpolate", ["linear"], ["zoom"], 12, 1.5, 18, 5],
            "line-dasharray": [1.6, 1.4],
            "line-emissive-strength": 1,
          }}
        />
      </Source>

      <Source id="route-blockers-gates" type="geojson" data={gates}>
        <Layer
          id={GATE_LAYER}
          type="fill-extrusion"
          minzoom={GATE_MINZOOM}
          paint={{
            "fill-extrusion-color": ["get", "color"],
            "fill-extrusion-base": ["get", "base"],
            "fill-extrusion-height": ["get", "top"],
            "fill-extrusion-opacity": 1,
            "fill-extrusion-emissive-strength": 0.55,
          }}
        />
      </Source>

      <Source id="route-blockers-signs" type="geojson" data={signs}>
        <Layer
          id={SIGN_LAYER}
          type="symbol"
          layout={{
            "icon-image": ["get", "icon"],
            "icon-anchor": ["get", "anchor"],
            "icon-offset": [
              "case",
              ["==", ["get", "anchor"], "bottom"],
              ["literal", [0, PAD - 1]],
              ["literal", [0, 0]],
            ],
            "icon-size": [
              "interpolate",
              ["linear"],
              ["zoom"],
              12,
              ["*", 0.82, ["get", "scale"]],
              16,
              ["get", "scale"],
              19,
              ["*", 1.3, ["get", "scale"]],
            ],
            "icon-allow-overlap": true,
            "icon-ignore-placement": true,
            "symbol-sort-key": ["get", "sort"],
          }}
          paint={{
            "symbol-z-offset": ["coalesce", ["get", "z"], 0],
            "icon-occlusion-opacity": 0.4,
            "icon-emissive-strength": 1,
          }}
        />
      </Source>

      {active && (
        <Marker
          longitude={active.r.lng}
          latitude={active.r.lat}
          anchor="top"
          offset={[0, near3D ? 14 : SIGN_HOT_PX / 2 + 8]}
          style={{ zIndex: 30 }}
        >
          <BlockerCard
            b={active}
            cost={detourCost(detour, en)}
            en={en}
            isDark={isDark}
            overlayStyle={overlayStyle}
            onClose={() => onSelect(null)}
          />
        </Marker>
      )}
    </>
  );
}

const BASELINE_SOURCE = "route-baseline";

/** Point in the middle of a line (by length), for a label. */
function midOf(line: [number, number][]): [number, number] {
  const P = makeProjector(line[0][1]);
  const xy = line.map(P.xy);
  const seg = xy.slice(1).map((p, i) => Math.hypot(p[0] - xy[i][0], p[1] - xy[i][1]));
  let left = seg.reduce((a, b) => a + b, 0) / 2;
  for (let i = 0; i < seg.length; i++) {
    if (left <= seg[i] && seg[i] > 0) {
      const t = left / seg[i];
      return [
        line[i][0] + t * (line[i + 1][0] - line[i][0]),
        line[i][1] + t * (line[i + 1][1] - line[i][1]),
      ];
    }
    left -= seg[i];
  }
  return line[Math.floor(line.length / 2)];
}

function CarIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M5 11l1.6-4.2A2 2 0 0 1 8.5 5.5h7a2 2 0 0 1 1.9 1.3L19 11m-14 0h14m-14 0a2 2 0 0 0-2 2v3.5h2m14-5.5a2 2 0 0 1 2 2v3.5h-2m-12 0h10m-10 0v1.2a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-1.2m12 0v1.2a1 1 0 0 0 1 1h0a1 1 0 0 0 1-1v-1.2M7.5 14h.01M16.5 14h.01"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * The way a small car would take, drawn as a grey dashed line under the real
 * route, only where the two differ. Together with the sign of the place that
 * stops the vehicle, it shows the detour and its reason at a glance.
 */
export function RouteBaselineLayer({
  detour,
  beforeId,
  isDark,
  language,
  overlayStyle,
}: {
  detour: RouteDetour | null;
  /** The first layer of the real route: the grey line stays under it. */
  beforeId: string;
  isDark: boolean;
  language: string;
  overlayStyle: CSSProperties;
}) {
  const en = language === "en";
  const data = useMemo<Feature>(
    () => ({
      type: "Feature",
      properties: {},
      geometry: { type: "MultiLineString", coordinates: detour?.parts ?? [] },
    }),
    [detour],
  );
  const label = useMemo(() => {
    const parts = detour?.parts ?? [];
    if (parts.length === 0) return null;
    return midOf(parts.reduce((a, b) => (b.length > a.length ? b : a)));
  }, [detour]);
  if (!detour || !label) return null;
  return (
    <>
      <Source id={BASELINE_SOURCE} type="geojson" data={data}>
        <Layer
          id={`${BASELINE_SOURCE}-casing`}
          type="line"
          beforeId={beforeId}
          layout={{ "line-join": "round", "line-cap": "round" }}
          paint={{
            "line-color": isDark ? "#0f172a" : "#ffffff",
            "line-width": ["interpolate", ["linear"], ["zoom"], 11, 4.5, 17, 8],
            "line-opacity": isDark ? 0.55 : 0.8,
            "line-emissive-strength": 1,
          }}
        />
        <Layer
          id={`${BASELINE_SOURCE}-line`}
          type="line"
          beforeId={beforeId}
          layout={{ "line-join": "round", "line-cap": "butt" }}
          paint={{
            "line-color": isDark ? "#cbd5e1" : "#475569",
            "line-width": ["interpolate", ["linear"], ["zoom"], 11, 2.5, 17, 4.5],
            "line-opacity": 0.9,
            "line-dasharray": [1.4, 1.2],
            "line-emissive-strength": 1,
          }}
        />
      </Source>
      <Marker longitude={label[0]} latitude={label[1]} anchor="center" style={{ zIndex: 5 }}>
        <div
          className="pointer-events-none flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-medium select-none"
          style={{
            ...overlayStyle,
            color: isDark ? "#e2e8f0" : "#334155",
            boxShadow: "0 4px 14px -4px rgba(15,23,42,0.35)",
          }}
        >
          <CarIcon />
          {en ? "A car would go this way" : "Так поїхав би легковик"}
        </div>
      </Marker>
    </>
  );
}

function zoomInto(map: MapboxMap, g: BlockerGroup<MapRouteBlocker>) {
  const lngs = g.members.map((m) => m.r.lng);
  const lats = g.members.map((m) => m.r.lat);
  map.fitBounds(
    [
      [Math.min(...lngs), Math.min(...lats)],
      [Math.max(...lngs), Math.max(...lats)],
    ],
    {
      padding: 140,
      maxZoom: 18,
      duration: 900,
      pitch: map.getPitch(),
      bearing: map.getBearing(),
    },
  );
}

/** Map zoom in 0.25 steps (so signs regroup without a render every frame). */
function useMapZoom(mapRef: MapRef | undefined) {
  return useSyncExternalStore(
    (cb) => {
      const map = mapRef?.getMap();
      if (!map) return () => {};
      map.on("zoom", cb);
      return () => {
        map.off("zoom", cb);
      };
    },
    () => Math.round((mapRef?.getMap().getZoom() ?? 14) * 4) / 4,
    () => 14,
  );
}

// ─── Card ───────────────────────────────────────────────────────────────────

function CloseIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden>
      <path
        d="M6 6l12 12M18 6L6 18"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function WarnIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      aria-hidden
      className="shrink-0"
    >
      <path
        d="M10.3 3.9 2.4 17.6A2 2 0 0 0 4.1 20.6h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"
        fill="currentColor"
        fillOpacity="0.16"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M12 9v4.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="12" cy="17" r="1.2" fill="currentColor" />
    </svg>
  );
}

function DetourIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      aria-hidden
      className="shrink-0"
    >
      <circle
        cx="12"
        cy="12"
        r="9.2"
        fill="currentColor"
        fillOpacity="0.16"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path
        d="m8 12.4 2.7 2.6L16 9.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function BlockerCard({
  b,
  cost,
  en,
  isDark,
  overlayStyle,
  onClose,
}: {
  b: MapRouteBlocker;
  /** Price of the detour ("+2,7 км · +3 хв"), shown on the place that causes it. */
  cost: string;
  en: boolean;
  isDark: boolean;
  overlayStyle: CSSProperties;
  onClose: () => void;
}) {
  const title = [placeKindLabel(b.r, en), b.r.name]
    .filter(Boolean)
    .join(" · ");
  const dist = Math.round(b.distM);
  const crossesOnly = !b.onRoute && b.distM < 15;
  const status = b.onRoute
    ? en
      ? "The route goes through here. Check this place or pick another route."
      : "Маршрут проходить тут. Перевір це місце або обери інший маршрут."
    : b.cause
      ? en
        ? `The shortest way goes through here, so the route takes a detour${cost ? `: ${cost}` : ""}.`
        : `Найкоротший шлях іде тут, тому маршрут іде в обхід${cost ? `: ${cost}` : ""}.`
      : crossesOnly
        ? en
          ? "The route only crosses this road. It doesn't drive along it."
          : "Маршрут лише перетинає цю дорогу, а не їде нею."
        : en
          ? `The route doesn't go here (${dist} m away).`
          : `Маршрут сюди не заходить (${dist} м звідси).`;
  const tone = b.onRoute
    ? {
        background: isDark ? "rgba(127,29,29,0.42)" : "#fef2f2",
        color: isDark ? "#fecaca" : "#991b1b",
      }
    : {
        background: isDark ? "rgba(6,78,59,0.45)" : "#ecfdf5",
        color: isDark ? "#a7f3d0" : "#065f46",
      };
  return (
    <div
      role="dialog"
      aria-label={en ? "Restriction details" : "Деталі обмеження"}
      className="relative w-[300px] rounded-2xl p-3 text-left text-[13px] leading-snug cursor-default"
      style={{
        ...overlayStyle,
        boxShadow:
          "0 12px 32px -8px rgba(15,23,42,0.35), 0 2px 6px rgba(15,23,42,0.12)",
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-start gap-2.5">
        <div className="shrink-0 pt-0.5">
          <BlockerSign x={b.reasons[0]} size={38} en={en} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="font-semibold">
            {en ? "Your vehicle doesn't fit here" : "Твоя машина тут не проїде"}
          </div>
          {title && (
            <div
              className="text-[11.5px] opacity-65 mt-0.5 truncate"
              title={title}
            >
              {title}
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="-mr-1 -mt-1 h-7 w-7 shrink-0 rounded-full inline-flex items-center justify-center opacity-55 hover:opacity-100 transition-opacity cursor-pointer"
          aria-label={en ? "Close" : "Закрити"}
        >
          <CloseIcon />
        </button>
      </div>
      <div className="mt-2.5 flex flex-col gap-1">
        {b.reasons.map((x) => {
          const l = reasonLabel(x, en);
          return (
            <div
              key={x.key}
              className="flex items-baseline justify-between gap-2 tabular-nums"
            >
              <span className="opacity-70">{l.name}</span>
              <span className="whitespace-nowrap">
                {en ? "limit" : "ліміт"} <b>{l.limit}</b>
                <span className="opacity-60"> · {en ? "yours" : "твоя"} </span>
                <b>{l.value}</b>{" "}
                <span
                  className="font-semibold"
                  style={{ color: isDark ? "#fca5a5" : "#b91c1c" }}
                >
                  {l.over}
                </span>
              </span>
            </div>
          );
        })}
      </div>
      <div
        className="mt-2.5 flex items-start gap-2 rounded-xl px-2.5 py-2 text-[12px]"
        style={tone}
      >
        {b.onRoute ? <WarnIcon /> : <DetourIcon />}
        <span>{status}</span>
      </div>
    </div>
  );
}

/** Alert above the map while driving, when a blocker is close ahead. */
export function DriveBlockerAlert({
  blocker,
  aheadM,
  isDark,
  overlayStyle,
  language,
  onShow,
}: {
  blocker: MapRouteBlocker;
  aheadM: number;
  isDark: boolean;
  overlayStyle: CSSProperties;
  language: string;
  onShow: () => void;
}) {
  const en = language === "en";
  const x = blocker.reasons[0];
  const l = reasonLabel(x, en);
  const where =
    aheadM < 15
      ? en
        ? "here"
        : "тут"
      : en
        ? `in ${Math.round(aheadM / 10) * 10} m`
        : `через ${Math.round(aheadM / 10) * 10} м`;
  return (
    <button
      type="button"
      onClick={onShow}
      aria-live="polite"
      className="absolute top-24 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 pl-2 pr-4 py-2 rounded-2xl cursor-pointer text-left"
      style={{
        ...overlayStyle,
        border: isDark
          ? "1px solid rgba(248,113,113,0.45)"
          : "1px solid rgba(239,68,68,0.4)",
      }}
    >
      <BlockerSign x={x} size={40} en={en} />
      <span className="flex flex-col leading-tight">
        <span className="font-semibold text-sm">
          {l.name} ≤ {l.limit} {where}
        </span>
        <span className="text-xs opacity-75">
          {en ? `Your vehicle: ${l.value}` : `Твоя машина: ${l.value}`} ·{" "}
          {blocker.onRoute
            ? en
              ? "the route goes through it!"
              : "маршрут іде через нього!"
            : en
              ? "the route goes around it"
              : "маршрут його обʼїжджає"}
        </span>
      </span>
    </button>
  );
}
