"use client";

/**
 * Optional "drive the route" view: a 3D vehicle with the real size of the
 * selected vehicle drives along the built route, the camera follows it, and
 * the swept path (the ground the vehicle body covers) is drawn behind it.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from "react";
import { Layer, Source, type MapRef } from "react-map-gl/mapbox";
import { AASHTO_TABLE, normalizeVehicleType } from "@/lib/aashto";
import {
  angleDelta,
  buildDrivePath,
  buildSweptPath,
  type DrivePath,
  type DriveVehicle,
  type LngLat,
  modelToGeoJSON,
} from "@/lib/routeDrive";
import type { LightPreset, VehicleParams } from "../types";

/** Simulated speed at 1×, metres per second (≈ 50 km/h). */
const BASE_SPEED_MPS = 14;
export const DRIVE_SPEEDS = [1, 2, 4, 8] as const;
const INTRO_PITCH = 66;
const INTRO_MS = 1800;
/**
 * Camera modes while following the vehicle:
 * - chase: low and close behind the vehicle, looking ahead;
 * - orbit: circles around the vehicle as it drives;
 * - cinema: cuts between angles (behind, side, front, high) every few seconds;
 * - free: the camera stays where the user puts it (normal map controls).
 * In the first three, dragging turns the camera around the vehicle and the
 * wheel zooms, while the camera keeps following.
 */
export type DriveCamMode = "chase" | "orbit" | "cinema" | "free";
export const DRIVE_CAM_MODES: DriveCamMode[] = ["chase", "orbit", "cinema", "free"];
const MIN_PITCH = 25;
const MAX_PITCH = 78;
const MIN_ZOOM = 15.5;
const MAX_ZOOM = 20;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** Orbit speed, degrees per second of real time. */
const ORBIT_DEG_S = 16;
/** One cinema shot lasts this long, seconds of real time. */
const CINEMA_SHOT_S = 7;
/** Bearing offset from the heading (deg), pitch, and how far the camera looks ahead (× vehicle length). */
type Shot = { off: number; pitch: number; ahead: number };
const CHASE_SHOT: Shot = { off: 0, pitch: 74, ahead: 0.9 };
const ORBIT_PITCH = 68;
const CINEMA_SHOTS: Shot[] = [
  CHASE_SHOT,
  { off: 70, pitch: 70, ahead: 0 },
  { off: 165, pitch: 66, ahead: -0.2 },
  { off: -105, pitch: 72, ahead: 0 },
  { off: 20, pitch: 48, ahead: 0.5 },
];

/** Close camera zoom for a vehicle: a car fills more of the screen than a truck does. */
export function chaseZoom(length: number): number {
  return Math.max(18.3, Math.min(19.7, 19.7 - Math.log2(Math.max(length, 4.5) / 4.5) * 0.75));
}

/** Night headlight glow is drawn this far ahead of the front bumper, metres. */
const BEAM_AHEAD_M = 7;

const SRC_BODY = "route-drive-body";
const SRC_TRAIL = "route-drive-trail";
const SRC_SWEPT = "route-drive-swept";
const LAYER_SWEPT = "route-drive-swept-fill";

const modelData = (path: DrivePath, veh: DriveVehicle, s: number) =>
  modelToGeoJSON(path.modelAt(s, veh), path.pointAt(s + BEAM_AHEAD_M));

export function toDriveVehicle(v: VehicleParams): DriveVehicle {
  const type = normalizeVehicleType(v.vehicleType);
  const articulated = type ? AASHTO_TABLE[type].articulated : false;
  return {
    length: v.length > 0 ? v.length : 5,
    width: v.width > 0 ? v.width : 2,
    height: v.height > 0 ? v.height : 1.5,
    articulated,
  };
}

const emptyFC: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

type GeoJSONSourceLike = { setData: (d: unknown) => void };

interface UseRouteDriveParams {
  mapRef: RefObject<MapRef | null>;
  route: LngLat[] | null;
  vehicle: VehicleParams;
  onStart?: () => void;
  onStop?: () => void;
}

export function useRouteDrive({ mapRef, route, vehicle, onStart, onStop }: UseRouteDriveParams) {
  const [active, setActive] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<number>(2);
  const [camMode, setCamModeState] = useState<DriveCamMode>("chase");
  const follow = camMode !== "free";
  const [distance, setDistance] = useState(0);
  const [session, setSession] = useState<{
    path: DrivePath;
    veh: DriveVehicle;
    swept: GeoJSON.FeatureCollection;
  } | null>(null);

  // Mutable animation state (changes every frame, no React re-render).
  const sRef = useRef(0);
  /** Smoothed vehicle heading the camera works from. */
  const camBearingRef = useRef(0);
  const camZoomRef = useRef(18.5);
  const camModeRef = useRef<DriveCamMode>("chase");
  /** Current (smoothed) bearing offset, pitch and look-ahead of the camera. */
  const camOffRef = useRef(0);
  const camPitchRef = useRef(CHASE_SHOT.pitch);
  const camAheadRef = useRef(CHASE_SHOT.ahead);
  /** Real seconds spent in the current camera mode (drives orbit and cinema). */
  const camClockRef = useRef(0);
  const playingRef = useRef(false);
  const speedRef = useRef(speed);
  const followRef = useRef(true);
  // True while a finger / mouse button is down on the map: the camera waits,
  // so Mapbox can start its own drag without being cancelled.
  const holdRef = useRef(false);
  const lastFollowRef = useRef<DriveCamMode>("chase");
  const setCamModeRef = useRef<(m: DriveCamMode) => void>(() => {});
  /** Extra bearing / pitch the user adds by dragging (deg). */
  const userOffRef = useRef(0);
  const userPitchRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const lastTsRef = useRef<number | null>(null);
  const lastUiRef = useRef(0);
  const introTimerRef = useRef<number | null>(null);

  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  const getMap = useCallback(() => mapRef.current?.getMap() ?? null, [mapRef]);

  /** Push the current position to the map sources. */
  const renderFrame = useCallback(
    (s: number, dt: number, snapCamera = false) => {
      const map = getMap();
      if (!map || !session) return;
      const { path, veh } = session;
      const body = map.getSource(SRC_BODY) as GeoJSONSourceLike | undefined;
      body?.setData(modelData(path, veh, s));
      const trail = map.getSource(SRC_TRAIL) as GeoJSONSourceLike | undefined;
      trail?.setData({
        type: "Feature",
        properties: {},
        geometry: { type: "LineString", coordinates: path.sliceTo(Math.max(s - veh.length, 0)) },
      });
      if (map.getLayer(LAYER_SWEPT)) {
        map.setFilter(LAYER_SWEPT, ["<=", ["get", "d"], s]);
      }
      if (followRef.current && !holdRef.current) {
        const target = path.bearingBetween(s - veh.length, s + 25);
        const k = snapCamera ? 1 : Math.min(1, dt * 2.2);
        camBearingRef.current =
          (camBearingRef.current + angleDelta(camBearingRef.current, target) * k + 360) % 360;

        camClockRef.current += dt;
        const mode = camModeRef.current;
        let shot: Shot;
        if (mode === "orbit") {
          shot = { off: (camClockRef.current * ORBIT_DEG_S) % 360, pitch: ORBIT_PITCH, ahead: 0 };
        } else if (mode === "cinema") {
          const i = Math.floor(camClockRef.current / CINEMA_SHOT_S) % CINEMA_SHOTS.length;
          shot = CINEMA_SHOTS[i];
        } else {
          shot = CHASE_SHOT;
        }
        // Orbit moves on its own clock, so it follows the target closely;
        // the other modes glide to a new angle in about a second.
        const kc = snapCamera ? 1 : Math.min(1, dt * (mode === "orbit" ? 6 : 1.4));
        camOffRef.current = (camOffRef.current + angleDelta(camOffRef.current, shot.off) * kc + 360) % 360;
        camPitchRef.current += (shot.pitch - camPitchRef.current) * kc;
        camAheadRef.current += (shot.ahead - camAheadRef.current) * kc;

        // Pass zoom only when it changes: every zoom event re-renders the
        // React map state, which must not happen on every frame.
        const zoomOff = Math.abs(map.getZoom() - camZoomRef.current) > 0.05;
        map.jumpTo({
          center: path.pointAt(s - veh.length * 0.5 + camAheadRef.current * veh.length + (camAheadRef.current > 0 ? 3 : 0)),
          bearing: (camBearingRef.current + camOffRef.current + userOffRef.current + 720) % 360,
          pitch: clamp(camPitchRef.current + userPitchRef.current, MIN_PITCH, MAX_PITCH),
          ...(zoomOff ? { zoom: camZoomRef.current } : {}),
        });
      }
    },
    [getMap, session],
  );

  const stopLoop = () => {
    if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    lastTsRef.current = null;
  };

  // Animation loop.
  useEffect(() => {
    if (!session || !playing) return;
    playingRef.current = true;
    const tick = (ts: number) => {
      if (!playingRef.current) return;
      const last = lastTsRef.current ?? ts;
      const dt = Math.min((ts - last) / 1000, 0.1);
      lastTsRef.current = ts;
      const end = session.path.length;
      sRef.current = Math.min(sRef.current + BASE_SPEED_MPS * speedRef.current * dt, end);
      renderFrame(sRef.current, dt);
      if (ts - lastUiRef.current > 100 || sRef.current >= end) {
        lastUiRef.current = ts;
        setDistance(sRef.current);
      }
      if (sRef.current >= end) {
        playingRef.current = false;
        setPlaying(false);
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      playingRef.current = false;
      stopLoop();
    };
  }, [session, playing, renderFrame]);

  // A style change (e.g. Map -> Satellite) re-creates the sources with their
  // first data. Redraw the current frame once the new style has settled.
  useEffect(() => {
    const map = getMap();
    if (!map || !active) return;
    let pending = false;
    const onStyle = () => {
      pending = true;
    };
    const onIdle = () => {
      if (!pending) return;
      pending = false;
      renderFrame(sRef.current, 0, true);
    };
    map.on("style.load", onStyle);
    map.on("idle", onIdle);
    return () => {
      map.off("style.load", onStyle);
      map.off("idle", onIdle);
    };
  }, [active, getMap, renderFrame]);

  // While the camera follows the vehicle it is moved every frame. To feel like
  // Google Maps navigation, touching the map pauses that; if the user then
  // drags, the camera goes "free" (normal map) and a "Back to vehicle" button
  // appears. The wheel zooms around the vehicle without leaving follow.
  useEffect(() => {
    const map = getMap();
    if (!map || !active || !follow) return;
    const zoomHandlers = [map.scrollZoom, map.doubleClickZoom];
    const wasOn = zoomHandlers.map((h) => h.isEnabled());
    zoomHandlers.forEach((h) => h.disable());

    const box = map.getContainer();
    const canvas = map.getCanvasContainer();
    let start: { id: number; x: number; y: number } | null = null;
    const down = (e: PointerEvent) => {
      if (!canvas.contains(e.target as Node)) return;
      start = { id: e.pointerId, x: e.clientX, y: e.clientY };
      holdRef.current = true;
    };
    const move = (e: PointerEvent) => {
      if (!start || e.pointerId !== start.id) return;
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 4) {
        start = null;
        setCamModeRef.current("free");
      }
    };
    const up = (e: PointerEvent) => {
      if (start && e.pointerId !== start.id) return;
      start = null;
      holdRef.current = false;
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      camZoomRef.current = clamp(camZoomRef.current - e.deltaY * 0.0025, MIN_ZOOM, MAX_ZOOM);
      if (!playingRef.current) renderFrame(sRef.current, 0);
    };
    box.addEventListener("pointerdown", down, true);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    canvas.addEventListener("wheel", wheel, { passive: false });
    return () => {
      box.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      canvas.removeEventListener("wheel", wheel);
      holdRef.current = false;
      zoomHandlers.forEach((h, i) => (wasOn[i] ? h.enable() : h.disable()));
    };
  }, [active, follow, getMap, renderFrame]);

  const start = useCallback(() => {
    if (!route || route.length < 2) return;
    let path: DrivePath;
    try {
      path = buildDrivePath(route);
    } catch {
      return;
    }
    const veh = toDriveVehicle(vehicle);
    const swept = buildSweptPath(path, veh);
    // The vehicle starts with its rear bumper at the start point.
    const s0 = Math.min(veh.length, path.length);
    sRef.current = s0;
    setDistance(s0);
    camBearingRef.current = path.bearingBetween(0, s0 + 25);
    camZoomRef.current = chaseZoom(veh.length);
    camClockRef.current = 0;
    camOffRef.current = 0;
    camPitchRef.current = INTRO_PITCH;
    camAheadRef.current = 0;
    setSession({ path, veh, swept });
    userOffRef.current = 0;
    userPitchRef.current = 0;
    if (camModeRef.current === "free") {
      camModeRef.current = "chase";
      setCamModeState("chase");
    }
    followRef.current = true;
    setActive(true);
    setPlaying(false);
    onStart?.();

    const map = getMap();
    const reduce =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const cam = {
      center: path.pointAt(s0 - veh.length * 0.5),
      zoom: camZoomRef.current,
      pitch: INTRO_PITCH,
      bearing: camBearingRef.current,
    };
    if (map) {
      if (reduce) map.jumpTo(cam);
      else map.flyTo({ ...cam, duration: INTRO_MS, essential: true });
    }
    if (introTimerRef.current) window.clearTimeout(introTimerRef.current);
    introTimerRef.current = window.setTimeout(() => setPlaying(true), reduce ? 50 : INTRO_MS + 100);
  }, [route, vehicle, getMap, onStart]);

  const stop = useCallback(() => {
    if (introTimerRef.current) window.clearTimeout(introTimerRef.current);
    playingRef.current = false;
    stopLoop();
    setPlaying(false);
    setActive(false);
    const map = getMap();
    const path = session?.path;
    // The trail is set imperatively, so clear it by hand.
    (map?.getSource(SRC_TRAIL) as GeoJSONSourceLike | undefined)?.setData(emptyFC);
    setSession(null);
    onStop?.();
    if (map && route && route.length >= 2 && path) {
      let minLng = Infinity, minLat = Infinity, maxLng = -Infinity, maxLat = -Infinity;
      for (const [lng, lat] of route) {
        minLng = Math.min(minLng, lng);
        minLat = Math.min(minLat, lat);
        maxLng = Math.max(maxLng, lng);
        maxLat = Math.max(maxLat, lat);
      }
      map.fitBounds(
        [
          [minLng, minLat],
          [maxLng, maxLat],
        ],
        { padding: 120, pitch: 0, bearing: 0, duration: 1200 },
      );
    }
  }, [getMap, onStop, route, session]);

  // Leave drive mode when the route disappears or changes.
  const routeKey = route ? `${route.length}:${route[0]?.join(",")}:${route[route.length - 1]?.join(",")}` : "";
  const routeKeyRef = useRef(routeKey);
  useEffect(() => {
    if (routeKeyRef.current !== routeKey) {
      routeKeyRef.current = routeKey;
      if (!active) return;
      // Deferred so the exit runs outside the effect body.
      const id = window.setTimeout(stop, 0);
      return () => window.clearTimeout(id);
    }
  }, [routeKey, active, stop]);

  useEffect(
    () => () => {
      if (introTimerRef.current) window.clearTimeout(introTimerRef.current);
      stopLoop();
    },
    [],
  );

  const togglePlay = useCallback(() => {
    if (!session) return;
    if (!playing && sRef.current >= session.path.length - 0.01) {
      sRef.current = Math.min(session.veh.length, session.path.length);
      setDistance(sRef.current);
    }
    setPlaying((p) => !p);
  }, [playing, session]);

  const seek = useCallback(
    (frac: number) => {
      if (!session) return;
      const s = Math.max(0, Math.min(1, frac)) * session.path.length;
      sRef.current = Math.max(s, Math.min(session.veh.length, session.path.length));
      setDistance(sRef.current);
      renderFrame(sRef.current, 0, true);
    },
    [renderFrame, session],
  );

  const setCamMode = useCallback(
    (m: DriveCamMode) => {
      camModeRef.current = m;
      camClockRef.current = 0;
      setCamModeState(m);
      followRef.current = m !== "free";
      holdRef.current = false;
      if (m === "free") return;
      lastFollowRef.current = m;
      userOffRef.current = 0;
      userPitchRef.current = 0;
      if (session) camZoomRef.current = chaseZoom(session.veh.length) - (m === "chase" ? 0 : 0.4);
      // While paused there is no frame loop, so jump to the new angle now.
      if (!playing) renderFrame(sRef.current, 0, true);
    },
    [playing, renderFrame, session],
  );
  useEffect(() => {
    setCamModeRef.current = setCamMode;
  }, [setCamMode]);
  const backToVehicle = useCallback(() => setCamMode(lastFollowRef.current), [setCamMode]);

  return {
    active,
    playing,
    camMode,
    setCamMode,
    backToVehicle,
    speed,
    setSpeed,
    follow,
    distance,
    total: session?.path.length ?? 0,
    session,
    start,
    stop,
    togglePlay,
    seek,
  };
}

export type RouteDriveState = ReturnType<typeof useRouteDrive>;

/** Map sources and layers. Data is pushed imperatively every frame. */
export function RouteDriveLayers({
  drive,
  color,
  isDark,
}: {
  drive: RouteDriveState;
  color: string;
  isDark: boolean;
}) {
  const session = drive.session;
  const initialBody = useMemo(
    () => (session ? modelData(session.path, session.veh, session.veh.length) : emptyFC),
    [session],
  );
  // Keep the sources mounted all the time. Adding/removing a source in the
  // same frame as terrain turns on crashes mapbox-gl (updateTerrain).
  const on = drive.active && !!session;
  return (
    <>
      <Source id={SRC_SWEPT} type="geojson" data={on ? session.swept : emptyFC}>
        <Layer
          id={LAYER_SWEPT}
          type="fill"
          filter={["<=", ["get", "d"], 0]}
          paint={{
            "fill-color": color,
            "fill-opacity": isDark ? 0.16 : 0.14,
            "fill-emissive-strength": 1,
          }}
        />
      </Source>
      <Source id={SRC_TRAIL} type="geojson" data={emptyFC}>
        <Layer
          id="route-drive-trail-line"
          type="line"
          layout={{ "line-join": "round", "line-cap": "round" }}
          paint={{
            "line-color": color,
            "line-width": 3,
            "line-opacity": 0.95,
            "line-emissive-strength": 1,
          }}
        />
      </Source>
      <Source id={SRC_BODY} type="geojson" data={on ? initialBody : emptyFC}>
        {/* Night headlight glow on the road ahead. */}
        <Layer
          id="route-drive-beam"
          type="circle"
          filter={["==", ["get", "kind"], "beam"]}
          paint={{
            "circle-pitch-alignment": "map",
            "circle-radius": ["interpolate", ["exponential", 2], ["zoom"], 15, 2.2, 18, 17, 20, 68],
            "circle-color": "#fff1c2",
            "circle-blur": 1,
            "circle-opacity": isDark ? 0.42 : 0,
            "circle-emissive-strength": 1,
          }}
        />
        <Layer
          id="route-drive-body-3d"
          type="fill-extrusion"
          filter={[
            "match",
            ["get", "kind"],
            ["paint", "cargo", "glass", "chassis"],
            true,
            false,
          ]}
          paint={{
            "fill-extrusion-color": [
              "match",
              ["get", "kind"],
              "paint",
              isDark ? "#fbbf24" : "#f59e0b",
              "cargo",
              isDark ? "#dfe5ec" : "#f4f6f8",
              "glass",
              isDark ? "#1c2a3d" : "#22324a",
              "chassis",
              "#15181d",
              "#999999",
            ],
            "fill-extrusion-base": ["get", "base"],
            "fill-extrusion-height": ["get", "height"],
            "fill-extrusion-opacity": 1,
            "fill-extrusion-emissive-strength": isDark ? 0.45 : 0.15,
            "fill-extrusion-ambient-occlusion-intensity": 0.35,
            "fill-extrusion-vertical-gradient": true,
          }}
        />
        {/* Lamps glow at full strength, also at night. */}
        <Layer
          id="route-drive-lamps-3d"
          type="fill-extrusion"
          filter={["match", ["get", "kind"], ["headlight", "taillight"], true, false]}
          paint={{
            "fill-extrusion-color": ["match", ["get", "kind"], "headlight", "#fff6d8", "#ff3b30"],
            "fill-extrusion-base": ["get", "base"],
            "fill-extrusion-height": ["get", "height"],
            "fill-extrusion-opacity": 1,
            "fill-extrusion-emissive-strength": 1,
          }}
        />
      </Source>
    </>
  );
}

const fmtKm = (m: number, en: boolean) =>
  m >= 1000 ? `${(m / 1000).toFixed(2)} ${en ? "km" : "км"}` : `${Math.round(m)} ${en ? "m" : "м"}`;

/** Player bar: play / pause, progress, speed, camera, exit. */
export function RouteDriveControls({
  drive,
  isDark,
  overlayStyle,
  language,
  color,
  look,
}: {
  drive: RouteDriveState;
  isDark: boolean;
  overlayStyle: CSSProperties;
  language: string;
  color: string;
  /** Map look while driving: satellite on/off and time of day. */
  look?: DriveLook;
}) {
  if (!drive.active) return null;
  const en = language === "en";
  const frac = drive.total > 0 ? drive.distance / drive.total : 0;
  const btn =
    "h-9 min-w-9 px-2.5 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer";
  const btnBg = isDark ? "rgba(255,255,255,0.08)" : "rgba(15,23,42,0.06)";
  const veh = drive.session?.veh;

  return (
    <div
      role="group"
      aria-label={en ? "Route drive controls" : "Керування проїздом маршрутом"}
      className="relative flex flex-wrap items-center gap-2.5 px-3 py-2 rounded-2xl w-[min(96vw,1000px)]"
      style={{
        ...overlayStyle,
        border: isDark ? "1px solid rgba(255,255,255,0.14)" : "1px solid rgba(255,255,255,0.92)",
      }}
    >
      {!drive.follow && (
        <button
          type="button"
          onClick={drive.backToVehicle}
          className="absolute -top-12 right-0 h-10 px-4 rounded-full text-sm font-semibold inline-flex items-center gap-2 cursor-pointer shadow-lg"
          style={{ background: color, color: isDark ? "#0b0f14" : "#fff" }}
        >
          <ChaseIcon />
          {en ? "Back to vehicle" : "Назад до машини"}
        </button>
      )}

      <button
        type="button"
        onClick={drive.togglePlay}
        className={btn}
        style={{ background: color, color: isDark ? "#0b0f14" : "#fff" }}
        aria-label={drive.playing ? (en ? "Pause" : "Пауза") : en ? "Play" : "Їхати"}
        title={drive.playing ? (en ? "Pause" : "Пауза") : en ? "Play" : "Їхати"}
      >
        {drive.playing ? <PauseIcon /> : <PlayIcon />}
      </button>

      <div className="flex-1 min-w-0 flex flex-col gap-1">
        <input
          type="range"
          min={0}
          max={1000}
          value={Math.round(frac * 1000)}
          onChange={(e) => drive.seek(Number(e.target.value) / 1000)}
          aria-label={en ? "Position on route" : "Позиція на маршруті"}
          className="w-full cursor-pointer"
          style={{ accentColor: color }}
        />
        <div className="flex justify-between text-[11px] tabular-nums opacity-70">
          <span>
            {fmtKm(drive.distance, en)} / {fmtKm(drive.total, en)}
          </span>
          {veh && (
            <span>
              {en ? "swept path" : "слід габариту"} · {veh.length.toFixed(1)}×{veh.width.toFixed(2)}×
              {veh.height.toFixed(1)} {en ? "m" : "м"}
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center rounded-xl p-0.5" style={{ background: btnBg }}>
        {DRIVE_SPEEDS.map((sp) => (
          <button
            key={sp}
            type="button"
            onClick={() => drive.setSpeed(sp)}
            aria-pressed={drive.speed === sp}
            className="h-8 px-2 rounded-lg text-xs font-semibold tabular-nums cursor-pointer transition-colors"
            style={
              drive.speed === sp
                ? { background: isDark ? "rgba(255,255,255,0.16)" : "#fff", color }
                : { opacity: 0.7 }
            }
          >
            {sp}×
          </button>
        ))}
      </div>

      <div
        className="flex items-center rounded-xl p-0.5"
        style={{ background: btnBg }}
        role="group"
        aria-label={en ? "Camera" : "Камера"}
      >
        {CAM_OPTIONS.map(({ id, en: le, uk, short, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => drive.setCamMode(id)}
            aria-pressed={drive.camMode === id}
            title={en ? le : uk}
            className="h-8 px-2 rounded-lg inline-flex items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer transition-colors"
            style={
              drive.camMode === id
                ? { background: isDark ? "rgba(255,255,255,0.16)" : "#fff", color }
                : { opacity: 0.7 }
            }
          >
            <Icon />
            <span>{en ? short.en : short.uk}</span>
          </button>
        ))}
      </div>

      {look && (
        <div
          className="flex items-center rounded-xl p-0.5"
          style={{ background: btnBg }}
          role="group"
          aria-label={en ? "Map look" : "Вигляд карти"}
        >
          <button
            type="button"
            onClick={() => look.onSatellite(!look.satellite)}
            aria-pressed={look.satellite}
            title={en ? "Satellite photo" : "Супутникове фото"}
            className="h-8 px-2 rounded-lg inline-flex items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer transition-colors"
            style={
              look.satellite
                ? { background: isDark ? "rgba(255,255,255,0.16)" : "#fff", color }
                : { opacity: 0.7 }
            }
          >
            <SatelliteIcon />
            <span>{en ? "Photo" : "Фото"}</span>
          </button>
          <span className="w-px h-5 mx-0.5" style={{ background: isDark ? "rgba(255,255,255,0.14)" : "rgba(15,23,42,0.12)" }} />
          {LOOK_LIGHTS.map(({ id, en: le, uk, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => look.onLight(id)}
              aria-pressed={look.light === id}
              title={en ? le : uk}
              aria-label={en ? le : uk}
              className="h-8 w-8 rounded-lg inline-flex items-center justify-center cursor-pointer transition-colors"
              style={
                look.light === id
                  ? { background: isDark ? "rgba(255,255,255,0.16)" : "#fff", color }
                  : { opacity: 0.7 }
              }
            >
              <Icon />
            </button>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={drive.stop}
        className={btn}
        style={{ background: btnBg }}
        title={en ? "Exit drive view" : "Вийти з проїзду"}
        aria-label={en ? "Exit drive view" : "Вийти з проїзду"}
      >
        ✕
      </button>

      <p className="basis-full text-[11px] leading-tight opacity-65 px-1" aria-live="polite">
        {drive.follow
          ? en
            ? "Scroll to zoom · drag the map to look around freely (right-drag or Ctrl+drag turns it)"
            : "Коліщатко — зум · тягни карту, щоб роздивитись (права кнопка або Ctrl+тягни — поворот)"
          : en
            ? "You move the map yourself, like a normal map · “Back to vehicle” follows the car again"
            : "Ти сам рухаєш карту, як звичайну · «Назад до машини» — знову за машиною"}
      </p>
    </div>
  );
}

/** Small button for the route panel that opens the drive view. */
export function RouteDriveButton({
  onClick,
  language,
  color,
}: {
  onClick: () => void;
  language: string;
  color: string;
}) {
  const en = language === "en";
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-semibold cursor-pointer transition-opacity hover:opacity-85 shrink-0"
      style={{ background: `${color}22`, color, border: `1px solid ${color}55` }}
      title={en ? "Drive the route in 3D" : "Проїхати маршрут у 3D"}
    >
      <PlayIcon />
      {en ? "Drive in 3D" : "Проїзд у 3D"}
    </button>
  );
}

export interface DriveLook {
  satellite: boolean;
  onSatellite: (v: boolean) => void;
  light: LightPreset;
  onLight: (p: LightPreset) => void;
}

const CAM_OPTIONS: {
  id: DriveCamMode;
  en: string;
  uk: string;
  short: { en: string; uk: string };
  Icon: typeof SunIcon;
}[] = [
  { id: "chase", en: "Camera close behind the vehicle", uk: "Камера близько позаду машини", short: { en: "Behind", uk: "Ззаду" }, Icon: ChaseIcon },
  { id: "orbit", en: "Camera slowly circles the vehicle", uk: "Камера повільно кружляє навколо машини", short: { en: "Orbit", uk: "Навколо" }, Icon: OrbitIcon },
  { id: "cinema", en: "Cinema: a new angle every few seconds", uk: "Кіно: новий ракурс кожні кілька секунд", short: { en: "Cinema", uk: "Кіно" }, Icon: CinemaIcon },
  { id: "free", en: "Free camera: move the map yourself", uk: "Вільна камера: рухай карту сам", short: { en: "Free", uk: "Вільна" }, Icon: FollowIcon },
];

function ChaseIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="8" y="3" width="8" height="11" rx="2" />
      <path d="M12 17v4M9 19l3 2 3-2" />
    </svg>
  );
}

function OrbitIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9.5" y="8" width="5" height="8" rx="1.5" />
      <path d="M19.5 9A8 8 0 0 0 6 5.6M4.5 15A8 8 0 0 0 18 18.4" />
      <path d="M19.5 4.5V9H15M4.5 19.5V15H9" />
    </svg>
  );
}

function CinemaIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="7" width="13" height="11" rx="2" />
      <path d="m16 11 5-3v9l-5-3z" />
    </svg>
  );
}

const LOOK_LIGHTS: { id: LightPreset; en: string; uk: string; Icon: typeof SunIcon }[] = [
  { id: "day", en: "Day", uk: "День", Icon: SunIcon },
  { id: "dusk", en: "Sunset", uk: "Захід сонця", Icon: SunsetIcon },
  { id: "night", en: "Night", uk: "Ніч", Icon: MoonIcon },
];

function SunIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  );
}

function SunsetIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M7 17a5 5 0 0 1 10 0" />
      <path d="M2 21h20M12 3v5M4.9 9.9l1.4 1.4M19.1 9.9l-1.4 1.4M2 17h2M20 17h2" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" />
    </svg>
  );
}

function SatelliteIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m4.5 9.5 5-5 3 3-5 5z" />
      <path d="m14.5 19.5 5-5-3-3-5 5z" />
      <path d="m10 14 4-4" />
      <path d="M17 3a4 4 0 0 1 4 4M17 6.5a.5.5 0 0 1 .5.5" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5Z" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <rect x="6" y="4" width="4.5" height="16" rx="1.2" />
      <rect x="13.5" y="4" width="4.5" height="16" rx="1.2" />
    </svg>
  );
}

function FollowIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3" strokeLinecap="round" />
    </svg>
  );
}
