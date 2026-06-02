"use client";

import { useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { LVIV_HUBS } from "../constants";
import type { VehicleParams } from "../types";
import type { VrpFleetVehicle } from "../vrpFleet";
import { VehicleTypeIcon } from "@/components/VehicleTypeIcon";
import { isLongVehicleIconType, normalizeVehicleType } from "@/lib/aashto";
import type {
  AcoParams,
  GaInitMode,
  HybridParams,
  MmasParams,
  VrpRoutingAlg,
  VrpSolver,
} from "@/lib/api/vrp";
import { t as garageT } from "@/components/vehicleGarageCopy";
import {
  canAssignFleetToHub,
  fleetCatalogIds,
  fleetHubCapacityLabel,
  fleetVehicleSummary,
  hubById,
  hubHasFleetCapacity,
  hubsWithAvailableSlots,
  MAX_VEHICLES_PER_HUB,
  vehiclesAtHub,
} from "../vrpFleet";
import {
  sidebarActionButtonClass,
  sidebarActionButtonStyle,
  taskSectionSubheadingClass,
} from "./sidebarLayerUi";

type CatalogVehicle = {
  id: string;
  name: string;
  vehicle: VehicleParams;
};

type InfraCounts = { hospital: number; hub: number };

type VrpFleetSetupSectionProps = {
  isDark: boolean;
  overlayStyle: CSSProperties;
  language: "en" | "uk";
  infraCounts: InfraCounts;
  fleet: VrpFleetVehicle[];
  catalogVehicles: CatalogVehicle[];
  catalogVehicleId: string;
  onCatalogVehicleIdChange: (id: string) => void;
  selectedFleetId: string | null;
  hubPickVehicleId: string | null;
  onSelectFleet: (id: string | null) => void;
  onAddToHub: (hubId: string) => void;
  onRemoveVehicle: (id: string) => void;
  onAssignHub: (vehicleId: string, hubId: string) => void;
  onStartHubPick: (vehicleId: string) => void;
  onCancelHubPick: () => void;
  onClearFleet: () => void;
  onOpenVehiclePanel?: () => void;
  onOpenVehicleCatalog?: () => void;
  vrpSolver: VrpSolver;
  onVrpSolverChange: (value: VrpSolver) => void;
  vrpGaInitMode: GaInitMode;
  onVrpGaInitModeChange: (value: GaInitMode) => void;
  vrpAcoParams: Partial<AcoParams>;
  onVrpAcoParamsChange: (value: Partial<AcoParams>) => void;
  vrpMmasParams: Partial<MmasParams>;
  onVrpMmasParamsChange: (value: Partial<MmasParams>) => void;
  vrpHybridParams: Partial<HybridParams>;
  onVrpHybridParamsChange: (value: Partial<HybridParams>) => void;
  vrpRoutingAlg: VrpRoutingAlg;
  onVrpRoutingAlgChange: (value: VrpRoutingAlg) => void;
  headerAlgorithm: string;
  hospitalCount: number;
  vrpSolving: boolean;
  vrpError: string | null;
  vrpSummary: string | null;
  onSolveVrp: () => void;
  onCancelVrpSolve: () => void;
  onClearVrpRoutes: () => void;
  hasVrpRoutes: boolean;
  savedVrpFleetOptions: Array<{
    id: string;
    name: string;
    runsCount: number;
  }>;
  selectedSavedVrpFleetId: string;
  onSelectSavedVrpFleet: (id: string) => void;
  onSaveCurrentVrpFleet: () => void;
  onLoadSelectedSavedVrpFleet: () => void;
  onOpenSavedVrpFleetCatalog?: () => void;
  canSaveCurrentVrpRun: boolean;
  onSaveCurrentVrpRun: () => void;
  vrpFleetSavedToHistory: boolean;
  savedRunsCountForSelectedFleet: number;
};

function hubDisplayName(
  name: string,
  max = 32,
): { text: string; title?: string } {
  const s = name.replace(/«|»/g, "").trim();
  if (s.length > max) {
    return { text: `${s.slice(0, max)}…`, title: name };
  }
  return { text: s };
}

/** Constant border width so the hub grid does not shift on selection. */
const HUB_CARD_BORDER_PX = 2;

function hubCardStyle(
  overlayStyle: CSSProperties,
  state: "picking" | "selected" | "occupied" | "free-add" | "free-idle",
  isDark: boolean,
): CSSProperties {
  const { border: _omit, ...surface } = overlayStyle;
  const w = `${HUB_CARD_BORDER_PX}px`;

  if (state === "picking") {
    return {
      ...surface,
      background: isDark ? "rgba(255,255,255,0.14)" : "rgba(15,23,42,0.72)",
      border: `${w} solid rgba(255,255,255,0.95)`,
      color: "#ffffff",
    };
  }
  if (state === "selected") {
    return {
      ...surface,
      background: isDark ? "rgba(255,255,255,0.12)" : "rgba(255,255,255,0.95)",
      border: `${w} solid rgba(16,185,129,0.62)`,
      color: isDark ? "#86efac" : "#047857",
      boxShadow: isDark
        ? "inset 0 0 0 1px rgba(52,211,153,0.35)"
        : "inset 0 0 0 1px rgba(16,185,129,0.2)",
    };
  }
  if (state === "occupied") {
    return {
      ...surface,
      background: isDark ? "rgba(255,255,255,0.1)" : "rgba(255,255,255,0.92)",
      border: isDark
        ? `${w} solid rgba(255,255,255,0.24)`
        : `${w} solid rgba(0,0,0,0.16)`,
    };
  }
  if (state === "free-add") {
    return {
      ...surface,
      background: isDark ? "rgba(255,255,255,0.06)" : "rgba(255,255,255,0.88)",
      border: isDark
        ? `${w} dashed rgba(255,255,255,0.28)`
        : `${w} dashed rgba(0,0,0,0.2)`,
    };
  }
  return {
    ...surface,
    background: isDark ? "rgba(255,255,255,0.04)" : "rgba(255,255,255,0.5)",
    border: isDark
      ? `${w} solid rgba(255,255,255,0.1)`
      : `${w} solid rgba(0,0,0,0.08)`,
  };
}

function fieldSelectStyle(isDark: boolean): CSSProperties {
  return {
    cursor: "pointer",
    background: isDark ? "rgba(255,255,255,0.08)" : "rgba(255,255,255,0.88)",
    border: isDark
      ? "1px solid rgba(255,255,255,0.24)"
      : "1px solid rgba(0,0,0,0.2)",
    color: isDark ? "#e5e7eb" : "#111827",
    boxShadow: "none",
  };
}

function onSelectFocus(isDark: boolean, el: HTMLSelectElement) {
  el.style.border = isDark
    ? "1px solid rgba(255,255,255,0.95)"
    : "1px solid rgba(255,255,255,1)";
  el.style.boxShadow = isDark ? "none" : "0 0 0 1px rgba(15,23,42,0.08)";
}

function onSelectBlur(isDark: boolean, el: HTMLSelectElement) {
  el.style.border = isDark
    ? "1px solid rgba(255,255,255,0.24)"
    : "1px solid rgba(0,0,0,0.2)";
  el.style.boxShadow = "none";
}

const vrpAlgButtonClass =
  "h-9 rounded-xl text-sm font-semibold cursor-pointer transition-[filter,box-shadow,border-color,color,background] duration-200 hover:brightness-110 hover:shadow-sm outline-none ring-0 focus:outline-none";

function vrpAlgButtonStyle(
  isDark: boolean,
  overlayStyle: CSSProperties,
  active: boolean,
  accentBorder = "rgba(14,165,233,0.62)",
  accentTextDark = "#93c5fd",
  accentTextLight = "#0369a1",
): CSSProperties {
  if (active) {
    return {
      ...overlayStyle,
      background: isDark ? "rgba(255,255,255,0.12)" : "rgba(255,255,255,0.95)",
      border: `2px solid ${accentBorder}`,
      color: isDark ? accentTextDark : accentTextLight,
    };
  }
  return {
    ...overlayStyle,
    background: isDark ? "rgba(255,255,255,0.1)" : "rgba(255,255,255,0.9)",
    border: isDark
      ? "1px solid rgba(255,255,255,0.2)"
      : "1px solid rgba(0,0,0,0.14)",
    color: isDark ? "#e4e4e7" : "#27272a",
  };
}

const MAP_DOT = {
  hospital: "#f43f5e",
  hub: "#2563eb",
} as const;

function MapInfraLegend({
  uk,
  counts,
  isDark,
  overlayStyle,
}: {
  uk: boolean;
  counts: InfraCounts;
  isDark: boolean;
  overlayStyle: CSSProperties;
}) {
  const ink = isDark ? "#e4e4e7" : "#3f3f46";
  const rows = [
    {
      key: "hospital" as const,
      count: counts.hospital,
      label: uk ? "лікарень" : "hospitals",
    },
    {
      key: "hub" as const,
      count: counts.hub,
      label: uk ? "гум. хабів" : "humanitarian hubs",
    },
  ];

  return (
    <div className="relative space-y-2 px-1">
      <SidebarMapNote isDark={isDark}>
        {uk ? "На карті зображено:" : "On the map:"}
      </SidebarMapNote>
      <ul className="space-y-1.5">
        {rows.map(({ key, count, label }) => (
          <li key={key} className="flex items-center gap-3">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-white/30"
              style={{ background: MAP_DOT[key] }}
              aria-hidden
            />
            <span
              className="text-[14px] tabular-nums leading-snug"
              style={{ color: ink }}
            >
              <span className="font-semibold">{count}</span>
              <span className="opacity-75"> {label}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function SidebarMapNote({
  isDark,
  children,
  className,
}: {
  isDark: boolean;
  children: ReactNode;
  className?: string;
}) {
  const ink = isDark ? "#e4e4e7" : "#3f3f46";
  return (
    <p
      className={`text-[14px] leading-snug font-medium px-1 ${className ?? ""}`}
      style={{ color: ink, opacity: 0.88 }}
    >
      {children}
    </p>
  );
}

function AddVehicleHint({ uk, isDark }: { uk: boolean; isDark: boolean }) {
  const accent = isDark ? "#f4f4f5" : "#1d4ed8";
  const bg = isDark ? "rgba(255,255,255,0.1)" : "rgba(37,99,235,0.08)";
  const border = isDark ? "rgba(255,255,255,0.34)" : "rgba(37,99,235,0.35)";

  return (
    <span
      className="flex w-full items-center justify-center gap-1 rounded-lg px-1.5 py-1 text-[12px] font-semibold leading-tight transition-[background,border-color] duration-200 cursor-pointer"
      style={{
        background: bg,
        border: `1px dashed ${border}`,
        color: accent,
      }}
    >
      <svg
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        aria-hidden
      >
        <path d="M12 5v14M5 12h14" />
      </svg>
      {uk ? "Додати ТЗ" : "Add vehicle"}
    </span>
  );
}

export function VrpFleetSetupSection({
  isDark,
  overlayStyle,
  language,
  infraCounts,
  fleet,
  catalogVehicles,
  catalogVehicleId,
  onCatalogVehicleIdChange,
  selectedFleetId,
  hubPickVehicleId,
  onSelectFleet,
  onAddToHub,
  onRemoveVehicle,
  onAssignHub,
  onStartHubPick,
  onCancelHubPick,
  onClearFleet,
  onOpenVehiclePanel,
  onOpenVehicleCatalog,
  vrpSolver,
  onVrpSolverChange,
  vrpGaInitMode,
  onVrpGaInitModeChange,
  vrpAcoParams,
  onVrpAcoParamsChange,
  vrpMmasParams,
  onVrpMmasParamsChange,
  vrpHybridParams,
  onVrpHybridParamsChange,
  vrpRoutingAlg,
  onVrpRoutingAlgChange,
  headerAlgorithm,
  hospitalCount,
  vrpSolving,
  vrpError,
  vrpSummary,
  onSolveVrp,
  onCancelVrpSolve,
  onClearVrpRoutes,
  hasVrpRoutes,
  savedVrpFleetOptions,
  selectedSavedVrpFleetId,
  onSelectSavedVrpFleet,
  onSaveCurrentVrpFleet,
  onLoadSelectedSavedVrpFleet,
  onOpenSavedVrpFleetCatalog,
  canSaveCurrentVrpRun,
  onSaveCurrentVrpRun,
  vrpFleetSavedToHistory,
  savedRunsCountForSelectedFleet,
}: VrpFleetSetupSectionProps) {
  const uk = language === "uk";
  const availableHubs = hubsWithAvailableSlots(fleet);
  const catalogInFleet = fleetCatalogIds(fleet);
  const selectedCatalogInFleet = Boolean(
    catalogVehicleId && catalogInFleet.has(catalogVehicleId),
  );
  const canAddMore =
    availableHubs.length > 0 && !hubPickVehicleId && !selectedCatalogInFleet;
  const selected = fleet.find((v) => v.id === selectedFleetId);

  return (
    <div className="space-y-2.5">
      <MapInfraLegend
        uk={uk}
        counts={infraCounts}
        isDark={isDark}
        overlayStyle={overlayStyle}
      />

      {hubPickVehicleId ? (
        <div
          className="rounded-xl px-2.5 py-2 text-xs leading-snug"
          style={{
            background: isDark
              ? "rgba(255,255,255,0.08)"
              : "rgba(255,255,255,0.62)",
            border: isDark
              ? "1px solid rgba(255,255,255,0.22)"
              : "1px solid rgba(0,0,0,0.14)",
            color: isDark ? "#e5e7eb" : "#27272a",
          }}
        >
          {uk
            ? "Клікніть вільний хаб на карті (синя позначка), щоб призначити старт цьому ТЗ."
            : "Click a free hub on the map (blue marker) to assign this vehicle’s start."}
          <button
            type="button"
            className="mt-2 h-8 w-full rounded-lg text-xs font-semibold"
            style={overlayStyle}
            onClick={onCancelHubPick}
          >
            {garageT("cancel", language)}
          </button>
        </div>
      ) : null}

      <div className="space-y-1.5 pt-3.5">
        <div className={taskSectionSubheadingClass}>
          {uk ? "Збережені флоти VRP" : "Saved VRP fleets"}
        </div>
        <div className="relative min-w-0">
          <select
            className="h-9 w-full rounded-xl pl-3 pr-9 text-sm bg-transparent min-w-0 appearance-none transition-all duration-200 hover:brightness-110 outline-none ring-0 focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0"
            value={selectedSavedVrpFleetId}
            style={fieldSelectStyle(isDark)}
            onChange={(e) => onSelectSavedVrpFleet(e.target.value)}
            onFocus={(e) => onSelectFocus(isDark, e.currentTarget)}
            onBlur={(e) => onSelectBlur(isDark, e.currentTarget)}
          >
            <option value="__demo__">
              {uk ? "Демо-флот · 0 результатів" : "Demo fleet · 0 runs"}
            </option>
            {savedVrpFleetOptions.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} · {item.runsCount} {uk ? "результатів" : "runs"}
              </option>
            ))}
          </select>
          <span
            className="pointer-events-none absolute inset-y-0 right-3 flex items-center"
            aria-hidden
          >
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ color: isDark ? "#a1a1aa" : "#71717a" }}
            >
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </span>
        </div>
        <button
          type="button"
          className={`${sidebarActionButtonClass} h-8 cursor-pointer`}
          style={sidebarActionButtonStyle(isDark, overlayStyle)}
          onClick={onLoadSelectedSavedVrpFleet}
        >
          {uk ? "Завантажити вибраний флот" : "Load selected fleet"}
        </button>
        <button
          type="button"
          className={`${sidebarActionButtonClass} h-8 cursor-pointer`}
          style={sidebarActionButtonStyle(isDark, overlayStyle)}
          onClick={() => onOpenSavedVrpFleetCatalog?.()}
        >
          {uk ? "Каталог флотів" : "Fleet catalog"}
        </button>
        <p className="text-[14px] opacity-75 px-0.5 leading-snug">
          {uk
            ? `У вибраному флоті: ${savedRunsCountForSelectedFleet} збережених запусків`
            : `Selected fleet has ${savedRunsCountForSelectedFleet} saved runs`}
        </p>
      </div>

      <div className="space-y-1.5 pt-3.5">
        <div className={taskSectionSubheadingClass}>
          {garageT("routeVehicleSectionLabel", language)}
        </div>
        <SidebarMapNote isDark={isDark}>
          {garageT("fleetSetupHint", language)}
        </SidebarMapNote>
      </div>

      {catalogVehicles.length === 0 ? (
        <div
          className="rounded-xl px-2.5 py-2 text-xs"
          style={{
            background: isDark
              ? "rgba(255,255,255,0.05)"
              : "rgba(255,255,255,0.62)",
            border: isDark
              ? "1px solid rgba(255,255,255,0.1)"
              : "1px solid rgba(0,0,0,0.08)",
          }}
        >
          <div className="opacity-70">
            {uk
              ? "Спочатку збережіть транспортний засіб у каталозі (як у секції пошуку шляху)."
              : "Save a vehicle to the catalog first (same as in path search)."}
          </div>
          <button
            type="button"
            className="mt-2 h-9 px-2.5 rounded-xl text-xs font-semibold w-full"
            style={overlayStyle}
            onClick={() => onOpenVehiclePanel?.()}
          >
            {garageT("createVehicleTitle", language)}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-[1fr_auto_auto] gap-1.5">
          <div className="relative min-w-0">
            <select
              value={catalogVehicleId}
              onChange={(e) => onCatalogVehicleIdChange(e.target.value)}
              className="h-9 w-full rounded-xl pl-3 pr-9 text-sm bg-transparent min-w-0 appearance-none transition-all duration-200 hover:brightness-110 outline-none ring-0 focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0"
              style={fieldSelectStyle(isDark)}
              onFocus={(e) => onSelectFocus(isDark, e.currentTarget)}
              onBlur={(e) => onSelectBlur(isDark, e.currentTarget)}
            >
              {catalogVehicles.map((item) => {
                const inFleet = catalogInFleet.has(item.id);
                return (
                  <option key={item.id} value={item.id} disabled={inFleet}>
                    {inFleet
                      ? `${item.name} (${garageT("fleetCatalogOptionInFleet", language)})`
                      : item.name}
                  </option>
                );
              })}
            </select>
            <span
              className="pointer-events-none absolute inset-y-0 right-3 flex items-center"
              aria-hidden
            >
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{ color: isDark ? "#a1a1aa" : "#71717a" }}
              >
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </span>
          </div>
          <button
            type="button"
            className="h-9 px-3 rounded-xl text-sm font-semibold cursor-pointer transition-[filter,box-shadow] duration-200 hover:brightness-110 hover:shadow-sm outline-none ring-0 focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0"
            style={{
              ...overlayStyle,
              background: isDark
                ? "rgba(255,255,255,0.1)"
                : "rgba(255,255,255,0.92)",
              border: isDark
                ? "1px solid rgba(255,255,255,0.24)"
                : "1px solid rgba(0,0,0,0.16)",
            }}
            onClick={() => onOpenVehicleCatalog?.()}
          >
            {uk ? "Каталог" : "Catalog"}
          </button>
          <button
            type="button"
            className="h-9 px-3 rounded-xl text-sm font-semibold cursor-pointer transition-[filter,box-shadow] duration-200 hover:brightness-110 hover:shadow-sm outline-none ring-0 focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0"
            style={{
              ...overlayStyle,
              background: isDark
                ? "rgba(255,255,255,0.1)"
                : "rgba(255,255,255,0.92)",
              border: isDark
                ? "1px solid rgba(255,255,255,0.24)"
                : "1px solid rgba(0,0,0,0.16)",
            }}
            onClick={() => onOpenVehiclePanel?.()}
          >
            {uk ? "Новий" : "New"}
          </button>
        </div>
      )}

      {selectedCatalogInFleet ? (
        <SidebarMapNote isDark={isDark}>
          {garageT("fleetVehicleAlreadyOnHub", language)}
        </SidebarMapNote>
      ) : hubPickVehicleId ? (
        <SidebarMapNote isDark={isDark}>
          {garageT("fleetFinishHubPickFirst", language)}
        </SidebarMapNote>
      ) : null}

      <div className={`${taskSectionSubheadingClass} pt-3.5`}>
        {uk ? "Хаби та розміщення ТЗ" : "Hubs & vehicle placement"}
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        {LVIV_HUBS.map((hub) => {
          const atHub = vehiclesAtHub(fleet, hub.id);
          const hubFull = !hubHasFleetCapacity(fleet, hub.id);
          const isSelected = atHub.some((v) => v.id === selectedFleetId);
          const isPicking = atHub.some((v) => v.id === hubPickVehicleId);
          const canAddHere =
            canAddMore &&
            canAssignFleetToHub(fleet, hub.id, catalogVehicleId || undefined);
          const hubLabel = hubDisplayName(hub.name);
          const cardState = isPicking
            ? "picking"
            : isSelected
              ? "selected"
              : atHub.length > 0
                ? "occupied"
                : canAddHere
                  ? "free-add"
                  : "free-idle";

          return (
            <div
              key={hub.id}
              className="box-border rounded-xl p-2.5 text-left min-h-[88px] flex flex-col gap-1.5 transition-[filter,box-shadow,border-color,background] duration-200"
              style={hubCardStyle(overlayStyle, cardState, isDark)}
            >
              <div className="flex items-start justify-between gap-1">
                <span className="text-xs uppercase tracking-wider font-semibold opacity-70 leading-tight">
                  {uk ? "Хаб" : "Hub"} {hub.id.replace("hub-", "")}
                </span>
                {atHub.length > 0 ? (
                  <span className="text-[10px] font-semibold tabular-nums opacity-60 shrink-0">
                    {fleetHubCapacityLabel(atHub.length, language)}
                  </span>
                ) : null}
              </div>
              <span
                className="text-[13px] font-normal leading-snug line-clamp-2"
                style={{ opacity: isPicking ? 1 : 0.9 }}
                title={hubLabel.title}
              >
                {hubLabel.text}
              </span>
              <div className="mt-auto flex flex-col gap-1">
                {atHub.map((v) => {
                  const rowSelected = selectedFleetId === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      className={`flex w-full items-center gap-1.5 rounded-lg px-1.5 py-1 text-left cursor-pointer transition-[background,box-shadow] duration-150 outline-none ring-0 focus:outline-none ${
                        rowSelected
                          ? "ring-1 ring-emerald-500/50"
                          : "hover:brightness-110"
                      }`}
                      style={{
                        background: rowSelected
                          ? isDark
                            ? "rgba(255,255,255,0.12)"
                            : "rgba(255,255,255,0.75)"
                          : isDark
                            ? "rgba(255,255,255,0.06)"
                            : "rgba(255,255,255,0.45)",
                      }}
                      onClick={() => onSelectFleet(rowSelected ? null : v.id)}
                    >
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ background: v.color }}
                        aria-hidden
                      />
                      <span
                        className={
                          isLongVehicleIconType(v.vehicle.vehicleType)
                            ? "flex h-6 min-w-[52px] max-w-[68px] shrink-0 items-center justify-center"
                            : "flex h-5 w-8 shrink-0 items-center justify-center"
                        }
                      >
                        <VehicleTypeIcon
                          type={normalizeVehicleType(v.vehicle.vehicleType)}
                          isDark={isDark}
                          variant="mini"
                          className="max-h-full max-w-full"
                        />
                      </span>
                      <span className="text-[11px] font-semibold truncate min-w-0">
                        {v.name}
                      </span>
                    </button>
                  );
                })}
                {canAddHere ? (
                  <button
                    type="button"
                    className="w-full cursor-pointer outline-none ring-0 focus:outline-none"
                    onClick={() => onAddToHub(hub.id)}
                  >
                    <AddVehicleHint uk={uk} isDark={isDark} />
                  </button>
                ) : atHub.length === 0 ? (
                  <span
                    className="text-[14px] pt-0.5 font-medium leading-snug opacity-75"
                    style={{ color: isDark ? "#e4e4e7" : "#3f3f46" }}
                  >
                    {garageT("fleetHubFree", language)}
                  </span>
                ) : hubFull ? (
                  <span className="text-[11px] font-medium opacity-50 pt-0.5">
                    {garageT("fleetHubFull", language)}
                  </span>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      {selected ? (
        <div
          className="rounded-xl p-2.5 space-y-2"
          style={{
            background: isDark
              ? "rgba(255,255,255,0.06)"
              : "rgba(255,255,255,0.62)",
            border: isDark
              ? "1px solid rgba(255,255,255,0.12)"
              : "1px solid rgba(0,0,0,0.08)",
          }}
        >
          <div className="flex items-center gap-2">
            <span
              className={
                isLongVehicleIconType(selected.vehicle.vehicleType)
                  ? "flex h-9 min-w-[72px] max-w-[96px] shrink-0 items-center justify-center rounded-lg px-1"
                  : "flex h-8 w-11 shrink-0 items-center justify-center"
              }
            >
              <VehicleTypeIcon
                type={normalizeVehicleType(selected.vehicle.vehicleType)}
                isDark={isDark}
                variant="mini"
                className="max-h-full max-w-full"
              />
            </span>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="text-sm font-semibold truncate">
                {selected.name}
              </div>
              <div className="text-[14px] leading-snug font-medium opacity-90 line-clamp-2">
                {hubById(selected.hubId)?.name}
              </div>
              <div className="text-[13px] leading-snug opacity-75">
                {fleetVehicleSummary(selected.vehicle, language)}
              </div>
            </div>
          </div>
          <label className="text-[11px] uppercase tracking-wider opacity-60 block">
            {uk ? "Перенести на інший хаб" : "Move to another hub"}
          </label>
          <select
            value={selected.hubId}
            onChange={(e) => onAssignHub(selected.id, e.target.value)}
            className="h-9 w-full rounded-xl px-3 text-sm bg-transparent appearance-none outline-none ring-0"
            style={fieldSelectStyle(isDark)}
            onFocus={(e) => onSelectFocus(isDark, e.currentTarget)}
            onBlur={(e) => onSelectBlur(isDark, e.currentTarget)}
          >
            {LVIV_HUBS.map((h) => {
              if (!canAssignFleetToHub(fleet, h.id, undefined, selected.id)) {
                return null;
              }
              return (
                <option key={h.id} value={h.id}>
                  {h.name}
                  {vehiclesAtHub(fleet, h.id).length > 0
                    ? ` (${fleetHubCapacityLabel(vehiclesAtHub(fleet, h.id).length, language)})`
                    : ""}
                </option>
              );
            })}
          </select>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              className="h-9 rounded-xl text-sm font-semibold"
              style={{
                ...overlayStyle,
                background: isDark
                  ? "rgba(255,255,255,0.1)"
                  : "rgba(255,255,255,0.92)",
                border: isDark
                  ? "1px solid rgba(255,255,255,0.24)"
                  : "1px solid rgba(0,0,0,0.16)",
              }}
              onClick={() =>
                hubPickVehicleId === selected.id
                  ? onCancelHubPick()
                  : onStartHubPick(selected.id)
              }
            >
              {garageT("fleetPickHubOnMap", language)}
            </button>
            <button
              type="button"
              className="h-9 rounded-xl text-sm font-semibold"
              style={{
                ...overlayStyle,
                color: "#ef4444",
                border: "1px solid rgba(239,68,68,0.35)",
              }}
              onClick={() => onRemoveVehicle(selected.id)}
            >
              {uk ? "Прибрати" : "Remove"}
            </button>
          </div>
        </div>
      ) : null}

      {fleet.length > 0 ? (
        <div className="space-y-3 pt-3.5">
          <button
            type="button"
            className={`${sidebarActionButtonClass} h-9 cursor-pointer transition-[filter,box-shadow,border-color,color,background] duration-200 hover:brightness-110 hover:shadow-sm`}
            style={
              vrpFleetSavedToHistory
                ? {
                    ...sidebarActionButtonStyle(isDark, overlayStyle),
                    background: isDark
                      ? "rgba(255,255,255,0.12)"
                      : "rgba(255,255,255,0.95)",
                    border: "2px solid rgba(16,185,129,0.62)",
                    color: isDark ? "#86efac" : "#047857",
                  }
                : sidebarActionButtonStyle(isDark, overlayStyle)
            }
            disabled={fleet.length === 0}
            onClick={onSaveCurrentVrpFleet}
          >
            {uk ? "Зберегти поточний флот" : "Save current fleet"}
          </button>

          <div className="space-y-1.5 mt-8">
            <div className={taskSectionSubheadingClass}>
              {uk ? "Алгоритми VRP" : "VRP algorithms"}
            </div>
            <SidebarMapNote isDark={isDark}>
              {uk
                ? "Оберіть алгоритм маршрутизації та метод побудови маршрутів VRP."
                : "Select a routing algorithm and VRP solver method."}
            </SidebarMapNote>
          </div>

          {/* Routing algorithm */}
          <div className={taskSectionSubheadingClass}>
            {uk ? "Алгоритм маршрутизації" : "Routing algorithm"}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                ["dijkstra", "Dijkstra"],
                ["astar", "A*"],
              ] as const
            ).map(([alg, label]) => (
              <button
                key={alg}
                type="button"
                className={vrpAlgButtonClass}
                style={vrpAlgButtonStyle(
                  isDark,
                  overlayStyle,
                  vrpRoutingAlg === alg,
                )}
                onClick={() => onVrpRoutingAlgChange(alg)}
              >
                {label}
              </button>
            ))}
          </div>

          {headerAlgorithm === "google" ? (
            <div
              className="rounded-xl px-2.5 py-2 text-xs leading-snug"
              style={{
                background: isDark
                  ? "rgba(245,158,11,0.12)"
                  : "rgba(245,158,11,0.1)",
                border: "1px solid rgba(245,158,11,0.35)",
                color: isDark ? "#fcd34d" : "#92400e",
              }}
            >
              {uk
                ? `Google Maps вибрано в хедері — VRP використовує граф (${vrpRoutingAlg === "astar" ? "A*" : "Dijkstra"}). Виберіть Dijkstra або A* вище.`
                : `Google Maps is active in the header — VRP uses graph routing (${vrpRoutingAlg === "astar" ? "A*" : "Dijkstra"}). Select Dijkstra or A* above.`}
            </div>
          ) : null}

          {/* VRP solver */}
          <div className={taskSectionSubheadingClass}>
            {uk ? "Алгоритм VRP" : "VRP solver"}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                ["greedy", "Greedy NN"],
                ["greedy+2opt", "Greedy + 2-opt"],
                ["ga", "GA"],
                ["ga+2opt", "GA + 2-opt"],
                ["aco", "ACO (ACS)"],
                ["aco+2opt", "ACO + 2-opt"],
                ["mmas", "MMAS"],
                ["mmas+2opt", "MMAS + 2-opt"],
                ["hybrid_mmas", "Hybrid MMAS→GA"],
                ["hybrid_mmas+2opt", "MMAS→GA+2opt"],
                ["hybrid_aco", "Hybrid ACO→GA"],
                ["hybrid_aco+2opt", "ACO→GA+2opt"],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                className={`${vrpAlgButtonClass} leading-tight`}
                style={vrpAlgButtonStyle(
                  isDark,
                  overlayStyle,
                  vrpSolver === mode,
                  "rgba(16,185,129,0.62)",
                  "#86efac",
                  "#047857",
                )}
                onClick={() => onVrpSolverChange(mode)}
              >
                {label}
              </button>
            ))}
          </div>

          {/* GA init */}
          {vrpSolver === "ga" || vrpSolver === "ga+2opt" ? (
            <>
              <div className={taskSectionSubheadingClass}>
                {uk ? "Ініціалізація GA" : "GA initialization"}
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ["seeded", "Seeded"],
                    ["perturbed", "Perturbed"],
                    ["random", "Random"],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    className={vrpAlgButtonClass}
                    style={vrpAlgButtonStyle(
                      isDark,
                      overlayStyle,
                      vrpGaInitMode === mode,
                      "rgba(16,185,129,0.62)",
                      "#86efac",
                      "#047857",
                    )}
                    onClick={() => onVrpGaInitModeChange(mode)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </>
          ) : null}

          {/* ACO params */}
          {vrpSolver === "aco" || vrpSolver === "aco+2opt" ? (
            <>
              <div className={taskSectionSubheadingClass}>
                {uk ? "Параметри ACO" : "ACO parameters"}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ["nAnts", uk ? "Мурахи" : "Ants", 5, 50, 1],
                    [
                      "nIterations",
                      uk ? "Ітерації" : "Iterations",
                      20,
                      300,
                      10,
                    ],
                  ] as const
                ).map(([key, label, min, max, step]) => (
                  <div
                    key={key}
                    className="vrp-param-card flex flex-col gap-1.5 rounded-xl p-2"
                  >
                    <div className="flex items-center justify-between px-0.5">
                      <span className="text-sm font-medium opacity-75">
                        {label}
                      </span>
                      <span className="text-sm font-bold tabular-nums opacity-90">
                        {vrpAcoParams[key] ?? (key === "nAnts" ? 20 : 100)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={min}
                      max={max}
                      step={step}
                      value={vrpAcoParams[key] ?? (key === "nAnts" ? 20 : 100)}
                      onChange={(e) =>
                        onVrpAcoParamsChange({
                          ...vrpAcoParams,
                          [key]: Number(e.target.value),
                        })
                      }
                      className="vrp-param-slider w-full cursor-pointer"
                    />
                  </div>
                ))}
              </div>
            </>
          ) : null}

          {/* MMAS params */}
          {vrpSolver === "mmas" || vrpSolver === "mmas+2opt" ? (
            <>
              <div className={taskSectionSubheadingClass}>
                {uk ? "Параметри MMAS" : "MMAS parameters"}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ["nAnts", uk ? "Мурахи" : "Ants", 5, 50, 1],
                    [
                      "nIterations",
                      uk ? "Ітерації" : "Iterations",
                      20,
                      300,
                      10,
                    ],
                    ["stagnationLimit", uk ? "Застій" : "Stagnation", 5, 40, 1],
                  ] as const
                ).map(([key, label, min, max, step]) => (
                  <div
                    key={key}
                    className="vrp-param-card flex flex-col gap-1.5 rounded-xl p-2"
                  >
                    <div className="flex items-center justify-between px-0.5">
                      <span className="text-sm font-medium opacity-75">
                        {label}
                      </span>
                      <span className="text-sm font-bold tabular-nums opacity-90">
                        {vrpMmasParams[key] ??
                          (key === "nAnts"
                            ? 20
                            : key === "nIterations"
                              ? 100
                              : 15)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={min}
                      max={max}
                      step={step}
                      value={
                        vrpMmasParams[key] ??
                        (key === "nAnts"
                          ? 20
                          : key === "nIterations"
                            ? 100
                            : 15)
                      }
                      onChange={(e) =>
                        onVrpMmasParamsChange({
                          ...vrpMmasParams,
                          [key]: Number(e.target.value),
                        })
                      }
                      className="vrp-param-slider w-full cursor-pointer"
                    />
                  </div>
                ))}
              </div>
            </>
          ) : null}

          {/* Hybrid params */}
          {vrpSolver === "hybrid_mmas" ||
          vrpSolver === "hybrid_mmas+2opt" ||
          vrpSolver === "hybrid_aco" ||
          vrpSolver === "hybrid_aco+2opt" ? (
            <>
              <div className={taskSectionSubheadingClass}>
                {uk ? "Параметри гібриду" : "Hybrid parameters"}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    [
                      "phase1Iterations",
                      uk ? "Ітерації ф.1" : "Phase-1 iter",
                      10,
                      100,
                      5,
                    ],
                    [
                      "phase1Ants",
                      uk ? "Мурахи ф.1" : "Phase-1 ants",
                      5,
                      50,
                      1,
                    ],
                    [
                      "nGenerations",
                      uk ? "Поколінь GA" : "GA generations",
                      50,
                      400,
                      10,
                    ],
                  ] as const
                ).map(([key, label, min, max, step]) => {
                  const defaults: Record<string, number> = {
                    phase1Iterations: 50,
                    phase1Ants: 20,
                    nGenerations: 200,
                  };
                  return (
                    <div
                      key={key}
                      className="vrp-param-card flex flex-col gap-1.5 rounded-xl p-2"
                    >
                      <div className="flex items-center justify-between px-0.5">
                        <span className="text-sm font-medium opacity-75">
                          {label}
                        </span>
                        <span className="text-sm font-bold tabular-nums opacity-90">
                          {vrpHybridParams[key] ?? defaults[key]}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={min}
                        max={max}
                        step={step}
                        value={vrpHybridParams[key] ?? defaults[key]}
                        onChange={(e) =>
                          onVrpHybridParamsChange({
                            ...vrpHybridParams,
                            [key]: Number(e.target.value),
                          })
                        }
                        className="vrp-param-slider w-full cursor-pointer"
                      />
                    </div>
                  );
                })}
              </div>
            </>
          ) : null}

          <div className="space-y-2 pt-1">
            {vrpSolving ? (
              <button
                type="button"
                className={`${sidebarActionButtonClass} h-10`}
                style={{
                  ...sidebarActionButtonStyle(isDark, overlayStyle),
                  border: "1px solid rgba(239,68,68,0.45)",
                  color: isDark ? "#fca5a5" : "#dc2626",
                }}
                onClick={onCancelVrpSolve}
              >
                {uk ? "Перервати розрахунок" : "Stop solving"}
              </button>
            ) : (
              <button
                type="button"
                disabled={hospitalCount === 0}
                className={`${sidebarActionButtonClass} h-10 disabled:opacity-50 disabled:cursor-not-allowed`}
                style={sidebarActionButtonStyle(isDark, overlayStyle)}
                onClick={onSolveVrp}
              >
                {(() => {
                  const labels: Record<VrpSolver, [string, string]> = {
                    greedy: [
                      "Побудувати маршрути (Greedy)",
                      "Build routes (Greedy)",
                    ],
                    "greedy+2opt": [
                      "Побудувати (Greedy+2opt)",
                      "Build (Greedy+2opt)",
                    ],
                    ga: ["Побудувати маршрути (GA)", "Build routes (GA)"],
                    "ga+2opt": ["Побудувати (GA+2opt)", "Build (GA+2opt)"],
                    aco: ["Побудувати маршрути (ACO)", "Build routes (ACO)"],
                    "aco+2opt": ["Побудувати (ACO+2opt)", "Build (ACO+2opt)"],
                    mmas: ["Побудувати маршрути (MMAS)", "Build routes (MMAS)"],
                    "mmas+2opt": [
                      "Побудувати (MMAS+2opt)",
                      "Build (MMAS+2opt)",
                    ],
                    hybrid_mmas: ["Побудувати (MMAS→GA)", "Build (MMAS→GA)"],
                    "hybrid_mmas+2opt": [
                      "Побудувати (MMAS→GA+2opt)",
                      "Build (MMAS→GA+2opt)",
                    ],
                    hybrid_aco: ["Побудувати (ACO→GA)", "Build (ACO→GA)"],
                    "hybrid_aco+2opt": [
                      "Побудувати (ACO→GA+2opt)",
                      "Build (ACO→GA+2opt)",
                    ],
                  };
                  const [ukLabel, enLabel] = labels[vrpSolver];
                  return `${uk ? ukLabel : enLabel} · ${hospitalCount} ${uk ? "лік." : "hosp."}`;
                })()}
              </button>
            )}

            <button
              type="button"
              disabled={!canSaveCurrentVrpRun}
              className={`${sidebarActionButtonClass} mt-8 h-8 disabled:opacity-50 disabled:cursor-not-allowed`}
              style={sidebarActionButtonStyle(isDark, overlayStyle)}
              onClick={onSaveCurrentVrpRun}
            >
              {uk
                ? "Зберегти поточний результат у флот"
                : "Save current result to fleet"}
            </button>

            {hasVrpRoutes && !vrpSolving ? (
              <button
                type="button"
                className={sidebarActionButtonClass}
                style={sidebarActionButtonStyle(isDark, overlayStyle)}
                onClick={onClearVrpRoutes}
              >
                {uk ? "Прибрати маршрути VRP" : "Clear VRP routes"}
              </button>
            ) : null}

            {vrpError ? (
              <p
                className="text-xs px-1 leading-snug"
                style={{ color: "#ef4444" }}
              >
                {vrpError}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}

      {fleet.length > 0 ? (
        <ClearFleetButton
          isDark={isDark}
          overlayStyle={overlayStyle}
          uk={uk}
          onConfirm={onClearFleet}
        />
      ) : null}
    </div>
  );
}

function ClearFleetButton({
  isDark,
  overlayStyle,
  uk,
  onConfirm,
}: {
  isDark: boolean;
  overlayStyle: CSSProperties;
  uk: boolean;
  onConfirm: () => void;
}) {
  const [pending, setPending] = useState(false);

  if (pending) {
    return (
      <div className="flex gap-2">
        <button
          type="button"
          className={`${sidebarActionButtonClass} flex-1`}
          style={{
            ...sidebarActionButtonStyle(isDark, overlayStyle),
            border: "1px solid rgba(239,68,68,0.6)",
            color: isDark ? "#fca5a5" : "#b91c1c",
          }}
          onClick={() => {
            setPending(false);
            onConfirm();
          }}
        >
          {uk ? "Так, очистити" : "Yes, clear"}
        </button>
        <button
          type="button"
          className={`${sidebarActionButtonClass} flex-1`}
          style={sidebarActionButtonStyle(isDark, overlayStyle)}
          onClick={() => setPending(false)}
        >
          {uk ? "Скасувати" : "Cancel"}
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      className={`${sidebarActionButtonClass}`}
      style={sidebarActionButtonStyle(isDark, overlayStyle)}
      onClick={() => setPending(true)}
    >
      {uk ? "Очистити флот" : "Clear fleet"}
    </button>
  );
}
