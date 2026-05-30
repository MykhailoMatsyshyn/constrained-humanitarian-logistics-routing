"use client";

import type { CSSProperties } from "react";
import type { VehicleParams } from "../types";
import { LVIV_HUBS } from "../constants";
import type { VrpFleetVehicle } from "../vrpFleet";
import { VehicleTypeIcon } from "@/components/VehicleTypeIcon";
import { isLongVehicleIconType, normalizeVehicleType } from "@/lib/aashto";
import { t as garageT } from "@/components/vehicleGarageCopy";
import {
  canAssignFleetToHub,
  fleetVehicleSummary,
  hubById,
  hubsWithAvailableSlots,
  vehiclesAtHub,
} from "../vrpFleet";
import type { AcoParams, GaInitMode, HybridParams, MmasParams, VrpRoutingAlg, VrpSolver } from "@/lib/api/vrp";
import {
  layerControlStyle,
  sidebarActionButtonClass,
  sidebarActionButtonStyle,
} from "./sidebarLayerUi";

function fleetIconWellStyle(
  isDark: boolean,
  selected: boolean,
): CSSProperties {
  if (selected) {
    return {
      background: isDark
        ? "linear-gradient(145deg, rgba(255,255,255,0.1) 0%, rgba(255,255,255,0.04) 100%)"
        : "linear-gradient(145deg, #ffffff 0%, #f4f4f5 100%)",
      border: `1px solid ${isDark ? "rgba(255,255,255,0.16)" : "rgba(0,0,0,0.1)"}`,
      boxShadow: isDark
        ? "inset 0 1px 0 rgba(255,255,255,0.06)"
        : "inset 0 1px 0 rgba(255,255,255,0.95)",
    };
  }
  return {
    background: isDark ? "rgba(255,255,255,0.05)" : "rgba(255,255,255,0.55)",
    border: `1px solid ${isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.07)"}`,
  };
}

type VrpFleetSectionProps = {
  isDark: boolean;
  overlayStyle: CSSProperties;
  language: "en" | "uk";
  fleet: VrpFleetVehicle[];
  currentVehicle: VehicleParams;
  selectedFleetId: string | null;
  hubPickVehicleId: string | null;
  onSelectFleet: (id: string | null) => void;
  onAddVehicle: (hubId: string) => void;
  onRemoveVehicle: (id: string) => void;
  onAssignHub: (vehicleId: string, hubId: string) => void;
  onStartHubPick: (vehicleId: string) => void;
  onCancelHubPick: () => void;
  onLoadDemoFleet: () => void;
  onClearFleet: () => void;
  onApplyCurrentVehicle: (vehicleId: string) => void;
  onEditVehicle: (vehicleId: string) => void;
  onOpenVehiclePanel?: () => void;
  hospitalCount: number;
  vrpSolving: boolean;
  vrpError: string | null;
  vrpSummary: string | null;
  onSolveVrp: () => void;
  onCancelVrpSolve: () => void;
  onClearVrpRoutes: () => void;
  hasVrpRoutes: boolean;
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
};

export function VrpFleetSection({
  isDark,
  overlayStyle,
  language,
  fleet,
  currentVehicle,
  selectedFleetId,
  hubPickVehicleId,
  onSelectFleet,
  onAddVehicle,
  onRemoveVehicle,
  onAssignHub,
  onStartHubPick,
  onCancelHubPick,
  onLoadDemoFleet,
  onClearFleet,
  onApplyCurrentVehicle,
  onEditVehicle,
  onOpenVehiclePanel,
  hospitalCount,
  vrpSolving,
  vrpError,
  vrpSummary,
  onSolveVrp,
  onCancelVrpSolve,
  onClearVrpRoutes,
  hasVrpRoutes,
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
}: VrpFleetSectionProps) {
  const uk = language === "uk";
  const availableHubs = hubsWithAvailableSlots(fleet);
  const canAdd = availableHubs.length > 0;

  return (
    <div
      className="rounded-2xl p-2 relative overflow-hidden"
      style={overlayStyle}
    >
      {vrpSolving && (
        <div
          className="absolute top-0 left-0 right-0 h-0.5 z-1 overflow-hidden"
          aria-hidden
        >
          <div
            className="h-full w-[45%] vrp-solving-progress-bar rounded-full"
            style={{
              background: isDark
                ? "linear-gradient(90deg, transparent, #60a5fa, transparent)"
                : "linear-gradient(90deg, transparent, #3b82f6, transparent)",
            }}
          />
        </div>
      )}

      <div className="px-1 mb-2">
        <div className="text-[11px] font-bold uppercase tracking-[0.12em] opacity-80">
          {uk ? "VRP · ініціалізація флоту" : "VRP · fleet setup"}
        </div>
        <p className="text-[11px] mt-1 opacity-65 leading-snug">
          {uk
            ? "Додайте ТЗ з каталогу або поточний черновик і прив’яжіть до гуманітарного хабу."
            : "Add vehicles from your catalog or the current draft, each tied to a humanitarian hub."}
        </p>
      </div>

      {hubPickVehicleId && (
        <div
          className="mb-2 rounded-xl px-2.5 py-2 text-xs leading-snug"
          style={{
            background: isDark
              ? "rgba(41,128,185,0.22)"
              : "rgba(41,128,185,0.12)",
            border: "1px solid rgba(41,128,185,0.45)",
            color: isDark ? "#93c5fd" : "#1d4ed8",
          }}
        >
          {uk
            ? "Клікніть хаб на карті (синя капля з сердечком), щоб призначити старт."
            : "Click a hub on the map (blue pin with heart) to set its start point."}
          <button
            type="button"
            className="mt-1.5 block text-[11px] font-semibold underline opacity-90"
            onClick={onCancelHubPick}
          >
            {uk ? "Скасувати" : "Cancel"}
          </button>
        </div>
      )}

      <div className="flex flex-col gap-1.5 mb-2">
        {fleet.length === 0 && (
          <div
            className="rounded-xl px-2.5 py-3 text-xs opacity-70 text-center"
            style={layerControlStyle(isDark, "idle")}
          >
            {uk ? "Флот порожній" : "Fleet is empty"}
          </div>
        )}
        {fleet.map((item, index) => {
          const hub = hubById(item.hubId);
          const selected = selectedFleetId === item.id;
          const picking = hubPickVehicleId === item.id;

          const ink = isDark ? "#e4e4e7" : "#27272a";
          const muted = isDark ? "#71717a" : "#71717a";

          return (
            <div
              key={item.id}
              className="rounded-xl p-2 transition-colors"
              style={layerControlStyle(isDark, selected ? "active" : "idle")}
            >
              <button
                type="button"
                className="w-full text-left"
                onClick={() => onSelectFleet(selected ? null : item.id)}
              >
                <div className="flex items-start gap-2.5">
                  <span
                    className={`relative mt-0.5 flex h-10 shrink-0 items-center justify-center rounded-xl px-2 py-1.5 ${
                      isLongVehicleIconType(item.vehicle.vehicleType)
                        ? "min-w-[76px] w-[4.85rem]"
                        : "min-w-[56px] w-14"
                    }`}
                    style={fleetIconWellStyle(isDark, selected)}
                  >
                    <VehicleTypeIcon
                      type={normalizeVehicleType(item.vehicle.vehicleType)}
                      isDark={isDark}
                      variant="mini"
                      className="max-h-full max-w-full"
                    />
                    <span
                      aria-hidden
                      className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full"
                      style={{
                        background: item.color,
                        boxShadow: isDark
                          ? "0 0 0 1.5px rgba(24,24,27,0.95)"
                          : "0 0 0 1.5px rgba(255,255,255,0.95)",
                      }}
                      title={
                        uk
                          ? `Колір маршруту ${index + 1}`
                          : `Route color ${index + 1}`
                      }
                    />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-1.5 min-w-0">
                      <span
                        className="text-sm font-semibold truncate"
                        style={{ color: selected ? ink : undefined }}
                      >
                        {item.name}
                      </span>
                      <span
                        className="shrink-0 text-[10px] font-semibold tabular-nums"
                        style={{ color: muted, opacity: 0.75 }}
                      >
                        #{index + 1}
                      </span>
                    </div>
                    <div
                      className="text-[11px] mt-0.5 truncate"
                      style={{ color: muted, opacity: selected ? 0.9 : 0.75 }}
                    >
                      {hub?.name ?? item.hubId}
                    </div>
                    <div
                      className="text-[10px] mt-0.5"
                      style={{ color: muted, opacity: 0.65 }}
                    >
                      {fleetVehicleSummary(item.vehicle, language)}
                    </div>
                  </div>
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="mt-1 shrink-0"
                    style={{
                      color: muted,
                      opacity: 0.45,
                      transform: selected ? "rotate(90deg)" : undefined,
                      transition: "transform 150ms ease",
                    }}
                    aria-hidden
                  >
                    <polyline points="9 18 15 12 9 6" />
                  </svg>
                </div>
              </button>

              {selected && (
                <div className="mt-2 flex flex-col gap-1.5">
                  <label className="text-[10px] uppercase tracking-wider opacity-60">
                    {uk ? "Стартовий хаб" : "Start hub"}
                  </label>
                  <select
                    value={item.hubId}
                    onChange={(e) => onAssignHub(item.id, e.target.value)}
                    className="h-8 w-full rounded-lg px-2 text-xs bg-transparent"
                    style={{
                      border: isDark
                        ? "1px solid rgba(255,255,255,0.15)"
                        : "1px solid rgba(0,0,0,0.12)",
                      color: isDark ? "#e4e4e7" : "#27272a",
                    }}
                  >
                    {LVIV_HUBS.map((h) => {
                      if (
                        !canAssignFleetToHub(
                          fleet,
                          h.id,
                          undefined,
                          item.id,
                        )
                      ) {
                        return null;
                      }
                      return (
                        <option key={h.id} value={h.id}>
                          {h.name}
                        </option>
                      );
                    })}
                  </select>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      className="h-8 rounded-lg text-[11px] font-semibold"
                      style={layerControlStyle(
                        isDark,
                        picking ? "active" : "idle",
                      )}
                      onClick={() =>
                        picking ? onCancelHubPick() : onStartHubPick(item.id)
                      }
                    >
                      {garageT("fleetPickHubOnMap", language)}
                    </button>
                    <button
                      type="button"
                      className="h-8 rounded-lg text-[11px] font-semibold"
                      style={layerControlStyle(isDark, "idle")}
                      onClick={() => {
                        onEditVehicle(item.id);
                        onOpenVehiclePanel?.();
                      }}
                    >
                      {garageT("editInGarage", language)}
                    </button>
                  </div>
                  <button
                    type="button"
                    className="h-8 rounded-lg text-[11px] font-semibold w-full"
                    style={layerControlStyle(isDark, "idle")}
                    onClick={() => onApplyCurrentVehicle(item.id)}
                  >
                    {garageT("applyDraftToFleet", language)}
                  </button>
                  <button
                    type="button"
                    className="h-8 rounded-lg text-[11px] font-semibold w-full"
                    style={{
                      ...layerControlStyle(isDark, "idle"),
                      color: "#ef4444",
                    }}
                    onClick={() => onRemoveVehicle(item.id)}
                  >
                    {uk ? "Видалити" : "Remove"}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex flex-col gap-1.5">
        {canAdd ? (
          <div className="flex flex-col gap-1">
            <button
              type="button"
              className="h-9 rounded-xl text-sm font-semibold w-full"
              style={{
                ...overlayStyle,
                border: "1px solid rgba(16,185,129,0.4)",
                color: isDark ? "#6ee7b7" : "#047857",
              }}
              onClick={() => onAddVehicle(availableHubs[0]!.id)}
            >
              {uk
                ? `+ Додати до флоту (${availableHubs.length} хабів вільно)`
                : `+ Add to fleet (${availableHubs.length} hubs free)`}
            </button>
            {availableHubs.length > 1 && (
              <div className="flex flex-wrap gap-1 px-0.5">
                {availableHubs.slice(1, 4).map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    className="h-7 px-2 rounded-lg text-[10px] font-medium truncate max-w-full"
                    style={layerControlStyle(isDark, "idle")}
                    onClick={() => onAddVehicle(h.id)}
                    title={h.name}
                  >
                    + {h.name.slice(0, 18)}
                    {h.name.length > 18 ? "…" : ""}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="text-[11px] px-1 opacity-60 text-center">
            {uk
              ? "Усі 4 хаби зайняті (макс. 4 ТЗ)"
              : "All 4 hubs assigned (max 4 vehicles)"}
          </div>
        )}

        <button
          type="button"
          className="h-9 rounded-xl text-sm font-semibold w-full"
          style={overlayStyle}
          onClick={onLoadDemoFleet}
        >
          {uk ? "Демо-флот (як у дослідженні)" : "Demo fleet (research preset)"}
        </button>

        {fleet.length > 0 && (
          <button
            type="button"
            className={sidebarActionButtonClass}
            style={sidebarActionButtonStyle(isDark, overlayStyle)}
            onClick={onClearFleet}
          >
            {uk ? "Очистити флот" : "Clear fleet"}
          </button>
        )}

        {fleet.length > 0 && !vrpSolving && (
          <div className="flex flex-col gap-1.5">
            {/* Routing algorithm selector */}
            <div className="text-[10px] uppercase tracking-wider opacity-60 px-0.5">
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
                  className="h-8 rounded-xl text-[11px] font-semibold px-2"
                  style={layerControlStyle(isDark, vrpRoutingAlg === alg ? "active" : "idle")}
                  onClick={() => onVrpRoutingAlgChange(alg)}
                >
                  {label}
                </button>
              ))}
            </div>
            {headerAlgorithm === "google" && (
              <div
                className="rounded-xl px-2.5 py-2 text-[10px] leading-snug"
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
            )}
            <div className="text-[10px] uppercase tracking-wider opacity-60 px-0.5">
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
                  className="h-9 rounded-xl text-[11px] font-semibold px-2 leading-tight"
                  style={layerControlStyle(isDark, vrpSolver === mode ? "active" : "idle")}
                  onClick={() => onVrpSolverChange(mode)}
                >
                  {label}
                </button>
              ))}
            </div>
            {(vrpSolver === "ga" || vrpSolver === "ga+2opt") && (
              <>
                <div className="text-[10px] uppercase tracking-wider opacity-60 px-0.5">
                  {uk ? "Ініціалізація GA" : "GA initialization"}
                </div>
                <div className="grid grid-cols-3 gap-1">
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
                      className="h-8 rounded-lg text-[10px] font-semibold px-1 leading-tight"
                      style={layerControlStyle(
                        isDark,
                        vrpGaInitMode === mode ? "active" : "idle",
                      )}
                      onClick={() => onVrpGaInitModeChange(mode)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <p className="text-[10px] opacity-50 px-0.5 leading-snug">
                  {uk
                    ? "Як у 03_ga: pop=100, 200 поколінь, seed=42. Seeded — greedy хромосома в популяції."
                    : "As in 03_ga: pop=100, 200 generations, seed=42. Seeded uses greedy chromosome."}
                </p>
              </>
            )}
            {(vrpSolver === "aco" || vrpSolver === "aco+2opt") && (
              <>
                <div className="text-[10px] uppercase tracking-wider opacity-60 px-0.5">
                  {uk ? "Параметри ACO" : "ACO parameters"}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ["nAnts", uk ? "Мурахи" : "Ants", 5, 50, 1],
                      ["nIterations", uk ? "Ітерації" : "Iterations", 20, 300, 10],
                    ] as const
                  ).map(([key, label, min, max, step]) => (
                    <div key={key} className="flex flex-col gap-0.5">
                      <span className="text-[10px] opacity-60">{label}</span>
                      <div className="flex items-center gap-1">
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
                          className="flex-1 accent-blue-500"
                        />
                        <span className="text-[10px] w-6 text-right opacity-80 tabular-nums">
                          {vrpAcoParams[key] ?? (key === "nAnts" ? 20 : 100)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
                <p className="text-[10px] opacity-50 px-0.5 leading-snug">
                  {uk
                    ? "ACS (Dorigo & Gambardella 1997): α=1, β=2, ρ=0.1, q₀=0.9, seed=42."
                    : "ACS (Dorigo & Gambardella 1997): α=1, β=2, ρ=0.1, q₀=0.9, seed=42."}
                </p>
              </>
            )}
            {(vrpSolver === "mmas" || vrpSolver === "mmas+2opt") && (
              <>
                <div className="text-[10px] uppercase tracking-wider opacity-60 px-0.5">
                  {uk ? "Параметри MMAS" : "MMAS parameters"}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ["nAnts", uk ? "Мурахи" : "Ants", 5, 50, 1],
                      ["nIterations", uk ? "Ітерації" : "Iterations", 20, 300, 10],
                      ["stagnationLimit", uk ? "Застій (iter)" : "Stagnation", 5, 40, 1],
                    ] as const
                  ).map(([key, label, min, max, step]) => (
                    <div key={key} className="flex flex-col gap-0.5">
                      <span className="text-[10px] opacity-60">{label}</span>
                      <div className="flex items-center gap-1">
                        <input
                          type="range"
                          min={min}
                          max={max}
                          step={step}
                          value={
                            vrpMmasParams[key] ??
                            (key === "nAnts" ? 20 : key === "nIterations" ? 100 : 15)
                          }
                          onChange={(e) =>
                            onVrpMmasParamsChange({
                              ...vrpMmasParams,
                              [key]: Number(e.target.value),
                            })
                          }
                          className="flex-1 accent-blue-500"
                        />
                        <span className="text-[10px] w-6 text-right opacity-80 tabular-nums">
                          {vrpMmasParams[key] ??
                            (key === "nAnts" ? 20 : key === "nIterations" ? 100 : 15)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
                <p className="text-[10px] opacity-50 px-0.5 leading-snug">
                  {uk
                    ? "MMAS (Stützle & Hoos 2000): q₀=0, τ_max кліп, iter-best/global-best, anti-stagnation."
                    : "MMAS (Stützle & Hoos 2000): q₀=0, τ_max clip, iter-best/global-best, anti-stagnation."}
                </p>
              </>
            )}
            {(
              vrpSolver === "hybrid_mmas" || vrpSolver === "hybrid_mmas+2opt" ||
              vrpSolver === "hybrid_aco" || vrpSolver === "hybrid_aco+2opt"
            ) && (
              <>
                <div className="text-[10px] uppercase tracking-wider opacity-60 px-0.5">
                  {uk ? "Параметри гібриду" : "Hybrid parameters"}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ["phase1Iterations", uk ? "Ітерації ф.1" : "Phase-1 iter", 10, 100, 5],
                      ["phase1Ants", uk ? "Мурахи ф.1" : "Phase-1 ants", 5, 50, 1],
                      ["nGenerations", uk ? "Поколінь GA" : "GA generations", 50, 400, 10],
                    ] as const
                  ).map(([key, label, min, max, step]) => {
                    const defaults: Record<string, number> = {
                      phase1Iterations: 50, phase1Ants: 20, nGenerations: 200,
                    };
                    return (
                      <div key={key} className="flex flex-col gap-0.5">
                        <span className="text-[10px] opacity-60">{label}</span>
                        <div className="flex items-center gap-1">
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
                            className="flex-1 accent-blue-500"
                          />
                          <span className="text-[10px] w-8 text-right opacity-80 tabular-nums">
                            {vrpHybridParams[key] ?? defaults[key]}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <p className="text-[10px] opacity-50 px-0.5 leading-snug">
                  {vrpSolver.startsWith("hybrid_mmas")
                    ? (uk
                      ? "MMAS→GA: фаза 1 будує матрицю феромону, GA стартує з 70% τ-мурах + 20% rand + 10% greedy."
                      : "MMAS→GA: phase 1 builds pheromone, GA seeds 70% τ-ants + 20% rand + 10% greedy.")
                    : (uk
                      ? "ACO→GA: ACS (q₀=0.9) будує матрицю феромону, GA стартує з 70% τ-мурах + 20% rand + 10% greedy."
                      : "ACO→GA: ACS (q₀=0.9) builds pheromone, GA seeds 70% τ-ants + 20% rand + 10% greedy.")}
                </p>
              </>
            )}
          </div>
        )}

        {fleet.length > 0 && (
          vrpSolving ? (
            <button
              type="button"
              className="h-10 rounded-xl text-sm font-bold w-full"
              style={{
                ...overlayStyle,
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
              className="h-10 rounded-xl text-sm font-bold w-full disabled:opacity-50"
              style={{
                ...overlayStyle,
                border: "1px solid rgba(59,130,246,0.45)",
                color: isDark ? "#93c5fd" : "#1d4ed8",
              }}
              onClick={onSolveVrp}
            >
              {(() => {
                const labels: Record<VrpSolver, [string, string]> = {
                  greedy: ["Побудувати (Greedy)", "Build routes (Greedy)"],
                  "greedy+2opt": ["Побудувати (Greedy+2opt)", "Build (Greedy+2opt)"],
                  ga: ["Побудувати (GA)", "Build routes (GA)"],
                  "ga+2opt": ["Побудувати (GA+2opt)", "Build (GA+2opt)"],
                  aco: ["Побудувати (ACO)", "Build routes (ACO)"],
                  "aco+2opt": ["Побудувати (ACO+2opt)", "Build (ACO+2opt)"],
                  mmas: ["Побудувати (MMAS)", "Build routes (MMAS)"],
                  "mmas+2opt": ["Побудувати (MMAS+2opt)", "Build (MMAS+2opt)"],
                  hybrid_mmas: ["Побудувати (MMAS→GA)", "Build (MMAS→GA)"],
                  "hybrid_mmas+2opt": ["Побудувати (MMAS→GA+2opt)", "Build (MMAS→GA+2opt)"],
                  hybrid_aco: ["Побудувати (ACO→GA)", "Build (ACO→GA)"],
                  "hybrid_aco+2opt": ["Побудувати (ACO→GA+2opt)", "Build (ACO→GA+2opt)"],
                };
                const [ukLabel, enLabel] = labels[vrpSolver];
                return `${uk ? ukLabel : enLabel} · ${hospitalCount} ${uk ? "лікарень" : "hospitals"}`;
              })()}
            </button>
          )
        )}

        {hasVrpRoutes && (
          <button
            type="button"
            className="h-8 rounded-xl text-xs font-semibold w-full opacity-80"
            style={overlayStyle}
            onClick={onClearVrpRoutes}
          >
            {uk ? "Прибрати маршрути VRP" : "Clear VRP routes"}
          </button>
        )}
      </div>

      {vrpError && (
        <p
          className="text-[11px] mt-2 px-1 leading-snug"
          style={{ color: "#ef4444" }}
        >
          {vrpError}
        </p>
      )}
      <p className="text-[10px] opacity-50 mt-2 px-1 leading-snug">
        {garageT("draftVehicle", language)}:{" "}
        {fleetVehicleSummary(currentVehicle, language)}
      </p>
    </div>
  );
}
