"use client";

import { useState, useEffect, type CSSProperties, type ReactNode } from "react";
import { useTheme } from "next-themes";
import { useLanguage } from "./LanguageProvider";
import {
  corridorBetweenSidebarsStyle,
  SIDEBAR_MOTION_MS,
  SIDEBAR_MOTION_EASE,
} from "@/components/SidebarPanelToggle";
import type { VehicleCategory } from "@/components/LvivMap/types";
import { t as garageT } from "@/components/vehicleGarageCopy";
import { VehicleTypePicker } from "@/components/VehicleTypePicker";
import { VehicleManualConfig } from "@/components/VehicleManualConfig";
import { AccessStats } from "@/components/AccessStats";
import {
  applyAashtoDimensions,
  inferClosestAashtoType,
  isArticulatedVehicleType,
  normalizeVehicleType,
} from "@/lib/aashto";
import { withDerivedVehicleFields } from "@/lib/vehicleDerived";

// ─── Types ───────────────────────────────────────────────────────────────────

interface Params {
  vehicleType: VehicleCategory;
  height: number;
  width: number;
  length: number;
  mass: number;
  tareMass: number;
  payloadMass: number;
  axleCount: number;
  /** Wheelbase, metres */
  wheelbase: number;
  /** Articulated: front unit wheelbase, metres */
  wheelbase_f: number;
  /** Articulated: rear / trailer unit wheelbase, metres */
  wheelbase_r: number;
  /** Per-axle load (tonnes) — used for maxaxleload checks */
  axle_load_t: number;
}

export type { Params as VehicleParams };

export interface RoadRestriction {
  id: number;
  maxheight: number | null;
  maxweight: number | null;
  maxwidth: number | null;
  maxaxleload?: number | null;
  isBridge: boolean;
  isTunnel: boolean;
}

function isArticulatedBus(t: VehicleCategory): boolean {
  return isArticulatedVehicleType(t);
}

const DEFAULTS: Params = withDerivedVehicleFields(
  applyAashtoDimensions(
    {
      vehicleType: "P",
      tareMass: 1.5,
      payloadMass: 0.5,
      mass: 2.0,
      axleCount: 2,
      axle_load_t: 1.0,
    } as Params,
    "P",
  ),
);

export const DEFAULT_VEHICLE_PARAMS: Params = DEFAULTS;

/** Merge saved catalog vehicles with defaults when new fields are added in an app update. */
export function mergeVehicleParams(
  partial: Partial<Params> | undefined,
): Params {
  const merged = { ...DEFAULTS, ...(partial ?? {}) } as Params;
  merged.vehicleType = normalizeVehicleType(
    partial?.vehicleType ?? merged.vehicleType,
  );
  return withDerivedVehicleFields(merged);
}


// ─── Main Panel ───────────────────────────────────────────────────────────────

interface VehiclePanelProps {
  params?: Params;
  onParamsChange?: (p: Params) => void;
  restrictions?: RoadRestriction[];
  panelOpen?: boolean;
  onPanelOpenChange?: (open: boolean) => void;
  /** Persist current configuration to the catalog; returns the saved entry id. */
  onSaveVehicle?: (name: string) => string | undefined;
  showTrigger?: boolean;
  /** @deprecated use rightSidebarOpen */
  sidebarOpen?: boolean;
  leftSidebarOpen?: boolean;
  rightSidebarOpen?: boolean;
}

export function VehiclePanel({
  params: extParams,
  onParamsChange,
  restrictions = [],
  panelOpen,
  onPanelOpenChange,
  onSaveVehicle,
  showTrigger = true,
  sidebarOpen,
  leftSidebarOpen = false,
  rightSidebarOpen = true,
}: VehiclePanelProps = {}) {
  const rightOpen = rightSidebarOpen ?? sidebarOpen ?? true;
  const leftOpen = leftSidebarOpen;
  const corridorStyle = corridorBetweenSidebarsStyle(leftOpen, rightOpen);
  const { resolvedTheme } = useTheme();
  const { language } = useLanguage();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const dark = mounted && resolvedTheme === "dark";

  const [internalParams, setInternalParams] = useState<Params>(() => ({
    ...DEFAULTS,
  }));
  const [internalOpen, setInternalOpen] = useState(false);
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [saveNameDraft, setSaveNameDraft] = useState("");
  const open = panelOpen ?? internalOpen;
  const setOpen = (next: boolean) => {
    if (onPanelOpenChange) onPanelOpenChange(next);
    else setInternalOpen(next);
  };

  useEffect(() => {
    if (!open) setSaveModalOpen(false);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (saveModalOpen) setSaveModalOpen(false);
        else setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, saveModalOpen]);

  const openSaveModal = () => {
    setSaveNameDraft("");
    setSaveModalOpen(true);
  };

  const confirmSaveVehicle = () => {
    const name = saveNameDraft.trim();
    if (!name || !onSaveVehicle) return;
    onSaveVehicle(name);
    setSaveModalOpen(false);
    setSaveNameDraft("");
  };

  const params = extParams ?? internalParams;
  const setParams = (updater: (p: Params) => Params) => {
    const next = withDerivedVehicleFields(updater(params));
    if (onParamsChange) onParamsChange(next);
    else setInternalParams(next);
  };

  const glass = dark
    ? {
        background:
          "linear-gradient(180deg, rgba(18, 18, 24, 0.68) 0%, rgba(18, 18, 24, 0.62) 100%)",
        border: "1px solid rgba(255, 255, 255, 0.08)",
        backdropFilter: "blur(28px) saturate(1.35)",
        WebkitBackdropFilter: "blur(28px) saturate(1.35)",
      }
    : {
        background:
          "linear-gradient(175deg, rgba(255,255,255,0.84) 0%, rgba(255,255,255,0.64) 62%, rgba(238,247,255,0.56) 100%)",
        border: "1px solid rgba(255,255,255,0.96)",
        boxShadow:
          "0 18px 40px rgba(15,23,42,0.14), 0 2px 0 rgba(255,255,255,0.95) inset, 0 -1px 0 rgba(148,163,184,0.16) inset",
        backdropFilter: "blur(30px) saturate(1.9)",
        WebkitBackdropFilter: "blur(30px) saturate(1.9)",
      };

  const overlayStyle: CSSProperties = dark
    ? {
        background:
          "linear-gradient(180deg, rgba(18, 18, 24, 0.78) 0%, rgba(18, 18, 24, 0.68) 100%)",
        border: "1px solid rgba(255, 255, 255, 0.1)",
        backdropFilter: "blur(24px) saturate(1.35)",
        WebkitBackdropFilter: "blur(24px) saturate(1.35)",
        color: "#e4e4e7",
      }
    : {
        background:
          "linear-gradient(175deg, rgba(255,255,255,0.84) 0%, rgba(255,255,255,0.64) 62%, rgba(238,247,255,0.56) 100%)",
        border: "1px solid rgba(255,255,255,0.96)",
        backdropFilter: "blur(28px) saturate(1.9)",
        WebkitBackdropFilter: "blur(28px) saturate(1.9)",
        boxShadow:
          "0 8px 24px rgba(15,23,42,0.08), inset 0 1px 0 rgba(255,255,255,0.95)",
        color: "#3f3f46",
      };

  return (
    <>
      {/* ── Expanded panel (between sidebars) ── */}
      {open && (
        <div className="absolute inset-0 z-20 pointer-events-none">
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute rounded-3xl overflow-hidden shadow-2xl shadow-black/40 flex flex-col pointer-events-auto motion-reduce:transition-none"
            style={{
              ...corridorStyle,
              transition: `left ${SIDEBAR_MOTION_MS}ms ${SIDEBAR_MOTION_EASE}, right ${SIDEBAR_MOTION_MS}ms ${SIDEBAR_MOTION_EASE}`,
            }}
          >
            <div
              className="relative h-full flex flex-col rounded-3xl overflow-hidden"
              style={{
                ...glass,
              }}
            >
              {/* Header bar — separate layer so it does not blend into the glass panel */}
              <div
                className="flex items-center justify-between gap-4 px-5 py-4 shrink-0"
                style={{
                  borderBottom: dark
                    ? "1px solid rgba(255,255,255,0.12)"
                    : "1px solid rgba(0,0,0,0.1)",
                  background: dark
                    ? "linear-gradient(180deg, rgba(39,39,42,0.72) 0%, rgba(24,24,27,0.45) 100%)"
                    : "linear-gradient(180deg, rgba(255,255,255,0.92) 0%, rgba(248,250,252,0.75) 100%)",
                  boxShadow: dark
                    ? "inset 0 -1px 0 rgba(0,0,0,0.2)"
                    : "inset 0 -1px 0 rgba(0,0,0,0.04)",
                }}
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div
                    className="relative flex shrink-0 items-center justify-center w-[52px] h-[52px] rounded-2xl"
                    style={{
                      background: dark
                        ? "linear-gradient(145deg, #52525b 0%, #27272a 55%, #18181b 100%)"
                        : "linear-gradient(145deg, #ffffff 0%, #f1f5f9 100%)",
                      border: dark
                        ? "1px solid rgba(255,255,255,0.16)"
                        : "1px solid rgba(15,23,42,0.12)",
                      boxShadow: dark
                        ? "0 6px 18px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.1)"
                        : "0 6px 16px rgba(15,23,42,0.12), inset 0 1px 0 rgba(255,255,255,1)",
                    }}
                    aria-hidden
                  >
                    <svg
                      width="28"
                      height="28"
                      viewBox="0 0 32 32"
                      fill="none"
                      className={dark ? "text-zinc-100" : "text-zinc-700"}
                    >
                      <rect
                        x="3"
                        y="11"
                        width="17"
                        height="11"
                        rx="2"
                        fill="currentColor"
                        fillOpacity={dark ? 0.12 : 0.08}
                        stroke="currentColor"
                        strokeWidth="1.6"
                      />
                      <path
                        d="M20 14h4.2l2.3 2.4V22H20v-4.2z"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        strokeLinejoin="round"
                      />
                      <circle
                        cx="9"
                        cy="23.5"
                        r="2.2"
                        fill="currentColor"
                        fillOpacity="0.35"
                        stroke="currentColor"
                        strokeWidth="1.4"
                      />
                      <circle
                        cx="22.5"
                        cy="23.5"
                        r="2.2"
                        fill="currentColor"
                        fillOpacity="0.35"
                        stroke="currentColor"
                        strokeWidth="1.4"
                      />
                    </svg>
                    <span
                      className="absolute -right-1 -top-1 flex h-[22px] w-[22px] items-center justify-center rounded-full text-[13px] font-bold leading-none"
                      style={{
                        background: dark ? "#fafafa" : "#ffffff",
                        color: dark ? "#18181b" : "#27272a",
                        border: dark
                          ? "2px solid #27272a"
                          : "2px solid #ffffff",
                        boxShadow: dark
                          ? "0 2px 8px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.85)"
                          : "0 2px 8px rgba(15,23,42,0.12), inset 0 1px 0 rgba(255,255,255,1)",
                      }}
                    >
                      +
                    </span>
                  </div>
                  <h2 className="text-[17px] font-semibold tracking-tight text-zinc-900 dark:text-zinc-50 truncate leading-tight">
                    {garageT("createVehicleTitle", language)}
                  </h2>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {onSaveVehicle ? (
                    <button
                      type="button"
                      onClick={openSaveModal}
                      className="group flex shrink-0 items-center justify-center gap-1.5 h-10 px-3.5 rounded-xl cursor-pointer transition-[box-shadow,background-color] duration-150"
                      style={{
                        background: dark ? "#3f3f46" : "#ffffff",
                        border: dark
                          ? "1px solid rgba(255,255,255,0.2)"
                          : "1px solid rgba(15,23,42,0.14)",
                        boxShadow: dark
                          ? "0 2px 10px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.08)"
                          : "0 2px 10px rgba(15,23,42,0.1), inset 0 1px 0 rgba(255,255,255,1)",
                        color: dark ? "#fafafa" : "#27272a",
                      }}
                      aria-label={garageT("saveVehicle", language)}
                    >
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.25"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden
                      >
                        <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
                        <polyline points="17 21 17 13 7 13 7 21" />
                        <polyline points="7 3 7 8 15 8" />
                      </svg>
                      <span className="text-[13px] font-semibold leading-none">
                        {garageT("saveVehicle", language)}
                      </span>
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="group flex shrink-0 items-center justify-center w-10 h-10 rounded-xl cursor-pointer transition-[box-shadow,background-color] duration-150"
                    style={{
                      background: dark ? "#3f3f46" : "#ffffff",
                      border: dark
                        ? "1px solid rgba(255,255,255,0.2)"
                        : "1px solid rgba(15,23,42,0.14)",
                      boxShadow: dark
                        ? "0 2px 10px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.08)"
                        : "0 2px 10px rgba(15,23,42,0.1), inset 0 1px 0 rgba(255,255,255,1)",
                      color: dark ? "#fafafa" : "#27272a",
                    }}
                    aria-label={language === "en" ? "Close" : "Закрити"}
                  >
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.25"
                      strokeLinecap="round"
                      className="opacity-90 group-hover:opacity-100"
                    >
                      <path d="M18 6L6 18M6 6l12 12" />
                    </svg>
                  </button>
                </div>
              </div>

              {/* Scrollable body */}
              <div className="overflow-y-auto flex-1">
                {/* Two-column grid: left = truck + config, right = analytics */}
                <div className="grid grid-cols-1 gap-6 p-6">
                  <div className="flex flex-col gap-3">
                    <VehicleTypePicker
                      value={params.vehicleType}
                      isDark={dark}
                      language={language}
                      onChange={(id: VehicleCategory) =>
                        setParams((p) =>
                          withDerivedVehicleFields(applyAashtoDimensions(p, id)),
                        )
                      }
                    />

                    <VehicleManualConfig
                      params={params}
                      isDark={dark}
                      language={language}
                      articulated={isArticulatedBus(params.vehicleType)}
                      onPatch={(patch) =>
                        setParams((p) => {
                          const merged = { ...p, ...patch };
                          const vehicleType = inferClosestAashtoType(
                            merged,
                            p.vehicleType,
                          );
                          return withDerivedVehicleFields({
                            ...merged,
                            vehicleType,
                          });
                        })
                      }
                    />
                  </div>

                  {/* Right column: statistics */}
                  <div className="flex flex-col gap-3">
                    <AccessStats
                      restrictions={restrictions}
                      params={params}
                      dark={dark}
                    />
                  </div>
                </div>
              </div>
            </div>

            {saveModalOpen && onSaveVehicle ? (
              <div className="absolute inset-0 z-30 flex items-center justify-center px-4 pointer-events-auto">
                <div
                  className="absolute inset-0 bg-black/30"
                  onClick={() => setSaveModalOpen(false)}
                />
                <div
                  className="relative w-full max-w-[380px] rounded-2xl p-4"
                  style={overlayStyle}
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="vehicle-save-dialog-title"
                >
                  <div
                    id="vehicle-save-dialog-title"
                    className="text-base font-bold uppercase tracking-[0.03em] mb-1.5 leading-tight"
                    style={{ color: dark ? "#f4f4f5" : "#18181b" }}
                  >
                    {garageT("saveVehicleDialogTitle", language)}
                  </div>
                  <div className="text-[15px] opacity-80 mb-3 leading-snug">
                    {garageT("saveVehicleDialogHint", language)}
                  </div>
                  <input
                    type="text"
                    value={saveNameDraft}
                    onChange={(e) => setSaveNameDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") confirmSaveVehicle();
                    }}
                    placeholder={garageT("vehicleNamePlaceholder", language)}
                    autoFocus
                    className="w-full h-10 rounded-xl px-3 text-sm mb-3 outline-none ring-0 focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0"
                    style={{
                      background: dark
                        ? "rgba(255,255,255,0.06)"
                        : "rgba(255,255,255,0.88)",
                      border: dark
                        ? "1px solid rgba(255,255,255,0.18)"
                        : "1px solid rgba(0,0,0,0.14)",
                      color: dark ? "#e5e7eb" : "#111827",
                      boxShadow: "none",
                    }}
                    onFocus={(e) => {
                      e.currentTarget.style.border = dark
                        ? "1px solid rgba(255,255,255,0.95)"
                        : "1px solid rgba(255,255,255,1)";
                      e.currentTarget.style.boxShadow = dark
                        ? "none"
                        : "0 0 0 1px rgba(15,23,42,0.08)";
                    }}
                    onBlur={(e) => {
                      e.currentTarget.style.border = dark
                        ? "1px solid rgba(255,255,255,0.18)"
                        : "1px solid rgba(0,0,0,0.14)";
                      e.currentTarget.style.boxShadow = "none";
                    }}
                  />
                  <div className="grid grid-cols-1 gap-2">
                    <button
                      type="button"
                      disabled={!saveNameDraft.trim()}
                      className="h-10 rounded-xl text-sm font-semibold cursor-pointer transition-[filter,box-shadow] duration-200 hover:brightness-110 hover:shadow-sm disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:brightness-100 disabled:hover:shadow-none"
                      style={{
                        ...overlayStyle,
                        border: "1px solid rgba(16,185,129,0.45)",
                        color: dark ? "#6ee7b7" : "#047857",
                      }}
                      onClick={confirmSaveVehicle}
                    >
                      {garageT("saveVehicle", language)}
                    </button>
                    <button
                      type="button"
                      className="h-10 rounded-xl text-sm font-semibold cursor-pointer transition-[filter,box-shadow] duration-200 hover:brightness-110 hover:shadow-sm"
                      style={overlayStyle}
                      onClick={() => setSaveModalOpen(false)}
                    >
                      {garageT("cancel", language)}
                    </button>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </>
  );
}
