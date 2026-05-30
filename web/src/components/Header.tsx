"use client";

import { useTheme } from "next-themes";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import type {
  RouteAlgorithm,
  SavedRouteSummary,
  SavedVehicleSummary,
} from "@/components/LvivMap/types";
import { LanguageToggle } from "./LanguageToggle";
import { useLanguage } from "./LanguageProvider";
import { ThemeToggle } from "./ThemeToggle";
import { WeatherWidget } from "./WeatherWidget";
import { t as garageT } from "@/components/vehicleGarageCopy";
import { VehicleTypeIcon } from "@/components/VehicleTypeIcon";
import type { VehicleCategory } from "@/components/LvivMap/types";

const glass = {
  light: {
    background:
      "linear-gradient(180deg, rgba(255,255,255,0.72) 0%, rgba(255,255,255,0.52) 100%)",
    border: "1px solid rgba(255,255,255,0.9)",
    boxShadow: "0 8px 32px rgba(0,0,0,0.10), 0 1px 0 rgba(255,255,255,1) inset",
    backdropFilter: "blur(28px) saturate(1.8)",
    WebkitBackdropFilter: "blur(28px) saturate(1.8)",
  },
  dark: {
    background:
      "linear-gradient(180deg, rgba(22,22,26,0.80) 0%, rgba(18,18,22,0.70) 100%)",
    border: "1px solid rgba(255,255,255,0.07)",
    boxShadow:
      "0 8px 32px rgba(0,0,0,0.45), 0 1px 0 rgba(255,255,255,0.04) inset",
    backdropFilter: "blur(28px) saturate(1.5)",
    WebkitBackdropFilter: "blur(28px) saturate(1.5)",
  },
} as const;

/** Shared chrome surfaces/borders/shadows with `ThemeToggle`, `LanguageToggle`, `WeatherWidget`. */
function headerControlChipStyle(dark: boolean, hover: boolean): CSSProperties {
  return {
    background: dark
      ? "linear-gradient(180deg, rgba(39,39,42,0.92) 0%, rgba(24,24,27,0.85) 100%)"
      : "linear-gradient(180deg, rgba(255,255,255,0.7) 0%, rgba(255,255,255,0.5) 100%)",
    border: dark
      ? `1px solid rgba(255,255,255,${hover ? 0.22 : 0.16})`
      : `1px solid rgba(0,0,0,${hover ? 0.12 : 0.09})`,
    backdropFilter: "blur(20px) saturate(1.5)",
    WebkitBackdropFilter: "blur(20px) saturate(1.5)",
    boxShadow: dark
      ? "inset 0 1px 0 rgba(255,255,255,0.08), inset 0 -1px 0 rgba(0,0,0,0.35), 0 4px 14px rgba(0,0,0,0.45)"
      : "inset 0 1px 0 rgba(255,255,255,0.85), 0 4px 14px rgba(0,0,0,0.08)",
  };
}

function algorithmShort(
  algorithm: RouteAlgorithm,
  language: "en" | "uk",
): string {
  if (algorithm === "astar") return "A*";
  if (algorithm === "google") return "Google";
  return language === "en" ? "Dijkstra" : "Дійкстра";
}

function formatSavedRouteHint(
  route: SavedRouteSummary,
  language: "en" | "uk",
): string {
  const alg = algorithmShort(route.algorithm, language);
  const d = new Date(route.createdAt);
  const ds = d.toLocaleDateString(language === "en" ? "en-GB" : "uk-UA", {
    day: "numeric",
    month: "short",
  });
  return `${alg} · ${ds}`;
}

function formatSavedVehicleHint(
  vehicle: SavedVehicleSummary,
  language: "en" | "uk",
): string {
  const d = new Date(vehicle.createdAt);
  return d.toLocaleDateString(language === "en" ? "en-GB" : "uk-UA", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

type HeaderSelectOption = {
  id: string;
  label: string;
  hint?: string;
  vehicleType?: VehicleCategory;
};

type HeaderSelectVariant = "route" | "vehicle" | "algorithm" | "task";

/** Two-point routing vs VRP task mode (header selectors currently mirror each other). */
export type HeaderTaskMode = "point_route" | "vrp";

function headerSelectAccent(
  variant: HeaderSelectVariant,
  dark: boolean,
): {
  glow: string;
  iconBorderActive: string;
  chevronBg: string;
  rowBar: string;
} {
  if (variant === "vehicle") {
    return {
      glow: dark ? "rgba(251,191,36,0.14)" : "rgba(245,158,11,0.12)",
      iconBorderActive: dark ? "rgba(251,191,36,0.55)" : "rgba(180,83,9,0.45)",
      chevronBg: dark ? "rgba(251,191,36,0.12)" : "rgba(245,158,11,0.1)",
      rowBar: dark ? "rgba(251,191,36,0.65)" : "rgba(180,83,9,0.5)",
    };
  }
  if (variant === "algorithm") {
    return {
      glow: dark ? "rgba(129,140,248,0.14)" : "rgba(99,102,241,0.1)",
      iconBorderActive: dark
        ? "rgba(167,139,250,0.55)"
        : "rgba(67,56,202,0.42)",
      chevronBg: dark ? "rgba(129,140,248,0.12)" : "rgba(99,102,241,0.09)",
      rowBar: dark ? "rgba(167,139,250,0.65)" : "rgba(67,56,202,0.45)",
    };
  }
  if (variant === "task") {
    return {
      glow: dark ? "rgba(56,189,248,0.14)" : "rgba(14,165,233,0.1)",
      iconBorderActive: dark
        ? "rgba(56,189,248,0.55)"
        : "rgba(2,132,199,0.42)",
      chevronBg: dark ? "rgba(56,189,248,0.12)" : "rgba(14,165,233,0.09)",
      rowBar: dark ? "rgba(56,189,248,0.65)" : "rgba(2,132,199,0.48)",
    };
  }
  return {
    glow: dark ? "rgba(52,211,153,0.12)" : "rgba(16,185,129,0.1)",
    iconBorderActive: dark ? "rgba(52,211,153,0.5)" : "rgba(13,148,136,0.42)",
    chevronBg: dark ? "rgba(52,211,153,0.1)" : "rgba(16,185,129,0.08)",
    rowBar: dark ? "rgba(52,211,153,0.65)" : "rgba(13,148,136,0.48)",
  };
}

function headerDropdownPanelStyle(dark: boolean): CSSProperties {
  return {
    background: dark
      ? "linear-gradient(180deg, rgba(34,34,40,0.98) 0%, rgba(22,22,28,0.98) 100%)"
      : "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(248,248,252,0.98) 100%)",
    border: dark
      ? "1px solid rgba(255,255,255,0.14)"
      : "1px solid rgba(0,0,0,0.1)",
    boxShadow: dark
      ? "0 20px 44px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.07)"
      : "0 20px 44px rgba(0,0,0,0.12), inset 0 1px 0 rgba(255,255,255,0.92)",
  };
}

interface HeaderProps {
  algorithm: RouteAlgorithm;
  onAlgorithmChange: (a: RouteAlgorithm) => void;
  savedRoutes: SavedRouteSummary[];
  savedVehicles: SavedVehicleSummary[];
  selectedSavedRouteId: string | null;
  selectedSavedVehicleId: string | null;
  onSelectSavedRoute: (id: string | null) => void;
  onSelectSavedVehicle: (id: string | null) => void;
}

export function Header({
  algorithm,
  onAlgorithmChange,
  savedRoutes,
  savedVehicles,
  selectedSavedRouteId,
  selectedSavedVehicleId,
  onSelectSavedRoute,
  onSelectSavedVehicle,
}: HeaderProps) {
  const { resolvedTheme } = useTheme();
  const { language } = useLanguage();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const dark = mounted && resolvedTheme === "dark";
  const g = dark ? glass.dark : glass.light;

  const divider = dark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.07)";
  const textPrimary = dark ? "text-zinc-100" : "text-zinc-800";

  const [taskMode, setTaskMode] = useState<HeaderTaskMode>("point_route");
  const [openHeaderSelect, setOpenHeaderSelect] = useState<
    null | "algorithm" | "route" | "vehicle" | "task"
  >(null);

  const taskModeOptions: HeaderSelectOption[] =
    language === "en"
      ? [
          {
            id: "point_route",
            label: "Path search",
            hint: "Start and destination",
          },
          {
            id: "vrp",
            label: "VRP",
            hint: "Fleet and delivery points",
          },
        ]
      : [
          {
            id: "point_route",
            label: "Пошук шляху",
            hint: "Старт і пункт призначення",
          },
          {
            id: "vrp",
            label: "VRP",
            hint: "Флот і точки доставки",
          },
        ];

  const selectedSavedVehicle = savedVehicles.find(
    (vehicle) => vehicle.id === selectedSavedVehicleId,
  );

  const algorithmOptions: HeaderSelectOption[] =
    language === "en"
      ? [
          {
            id: "dijkstra",
            label: "Dijkstra",
            hint: "Shortest path on the road graph",
          },
          {
            id: "astar",
            label: "A*",
            hint: "Heuristic search, often faster",
          },
          {
            id: "google",
            label: "Google",
            hint: "Google Routes (live roads)",
          },
        ]
      : [
          {
            id: "dijkstra",
            label: "Дійкстра",
            hint: "Найкоротший шлях у графі доріг",
          },
          {
            id: "astar",
            label: "A*",
            hint: "Евристичний пошук, часто швидше",
          },
          {
            id: "google",
            label: "Google",
            hint: "Google Routes (живі дороги)",
          },
        ];

  useEffect(() => {
    if (!openHeaderSelect) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenHeaderSelect(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [openHeaderSelect]);

  return (
    <header className="absolute top-3 left-3 right-3 z-10">
      <div
        className="relative flex items-center gap-0 rounded-2xl px-5"
        style={{ ...g, height: 72 }}
      >
        {/* UA stripe + top accent — clipped to header rounded rect */}
        <div
          className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl"
          aria-hidden="true"
        >
          <div className="absolute inset-y-0 left-0 w-[8px]">
            <div className="h-1/2 w-full" style={{ background: "#0057b7" }} />
            <div className="h-1/2 w-full" style={{ background: "#ffd700" }} />
          </div>
          <div
            className="absolute top-0 left-0 right-0 h-px"
            style={{
              background: dark
                ? "linear-gradient(90deg, transparent 0%, rgba(52,211,153,0.5) 20%, rgba(56,189,248,0.5) 50%, rgba(52,211,153,0.5) 80%, transparent 100%)"
                : "linear-gradient(90deg, transparent 0%, rgba(16,185,129,0.4) 20%, rgba(14,165,233,0.4) 50%, rgba(16,185,129,0.4) 80%, transparent 100%)",
            }}
          />
        </div>

        <div className="flex shrink-0 items-center gap-0 min-w-0">
          <HeaderBrand dark={dark} divider={divider} />

          <div className="flex h-[34px] shrink-0 items-center gap-2.5 pl-4">
            <LvivLocationBadge dark={dark} />
            <span
              className={`text-sm font-semibold tracking-tight ${textPrimary}`}
            >
              {language === "en" ? "Lviv, UA" : "Львів, Україна"}
            </span>
          </div>
        </div>

        {/* Center: task mode + route / vehicle / algorithm (temporarily hidden)
        <div className="relative z-5 flex min-w-0 flex-1 items-center justify-center gap-2.5 px-2 sm:gap-3">
          <HeaderEntitySelect
            dark={dark}
            variant="task"
            label={language === "en" ? "Task" : "Задача"}
            value={taskMode}
            emptyChipLabel=""
            clearSelectionLabel={null}
            storageCount={0}
            options={taskModeOptions}
            onChange={(id) => {
              if (id === "point_route" || id === "vrp") {
                setTaskMode(id);
                setOpenHeaderSelect(null);
              }
            }}
            icon={
              taskMode === "vrp" ? (
                <VrpTaskIcon />
              ) : (
                <PathSearchTaskIcon />
              )
            }
            open={openHeaderSelect === "task"}
            onToggleOpen={() =>
              setOpenHeaderSelect((s) => (s === "task" ? null : "task"))
            }
            outerClassName="w-[min(200px,26vw)]"
          />
          <div
            className="h-3.5 w-px shrink-0"
            style={{ background: divider }}
            aria-hidden
          />
          <HeaderEntitySelect
            dark={dark}
            variant="route"
            label={language === "en" ? "Route" : "Маршрут"}
            value={selectedSavedRouteId ?? ""}
            emptyChipLabel={
              language === "en" ? "Choose a saved route" : "Оберіть маршрут"
            }
            clearSelectionLabel={
              language === "en" ? "Clear route" : "Скасувати маршрут"
            }
            emptyListMessage={
              language === "en"
                ? "No saved routes yet. Save one from the map panel."
                : "Поки немає збережених маршрутів. Збережіть з панелі на мапі."
            }
            storageCount={savedRoutes.length}
            options={savedRoutes.map((route) => ({
              id: route.id,
              label: route.name,
              hint: formatSavedRouteHint(route, language),
            }))}
            onChange={(nextId) => onSelectSavedRoute(nextId || null)}
            icon={<RouteIcon />}
            open={openHeaderSelect === "route"}
            onToggleOpen={() =>
              setOpenHeaderSelect((s) => (s === "route" ? null : "route"))
            }
            outerClassName="w-[min(240px,30vw)]"
          />
          <div
            className="h-3.5 w-px shrink-0"
            style={{ background: divider }}
            aria-hidden
          />
          <HeaderEntitySelect
            dark={dark}
            variant="vehicle"
            label={garageT("headerVehicleLabel", language)}
            value={selectedSavedVehicleId ?? ""}
            emptyChipLabel={garageT("headerVehicleEmpty", language)}
            clearSelectionLabel={null}
            emptyListMessage={garageT("headerVehicleListEmpty", language)}
            storageCount={savedVehicles.length}
            options={savedVehicles.map((vehicle) => ({
              id: vehicle.id,
              label: vehicle.name,
              hint: formatSavedVehicleHint(vehicle, language),
              vehicleType: vehicle.vehicleType,
            }))}
            onChange={(nextId) => onSelectSavedVehicle(nextId || null)}
            icon={
              selectedSavedVehicle ? (
                <VehicleTypeIcon
                  type={selectedSavedVehicle.vehicleType}
                  isDark={dark}
                  variant="mini"
                />
              ) : (
                <TruckIcon />
              )
            }
            open={openHeaderSelect === "vehicle"}
            onToggleOpen={() =>
              setOpenHeaderSelect((s) => (s === "vehicle" ? null : "vehicle"))
            }
            outerClassName="w-[min(240px,30vw)]"
          />
          <div
            className="h-3.5 w-px shrink-0"
            style={{ background: divider }}
            aria-hidden
          />
          <HeaderEntitySelect
            dark={dark}
            variant="algorithm"
            label={language === "en" ? "Algorithm" : "Алгоритм"}
            value={algorithm}
            emptyChipLabel={
              language === "en" ? "Choose algorithm" : "Оберіть алгоритм"
            }
            clearSelectionLabel={null}
            storageCount={0}
            options={algorithmOptions}
            onChange={(id) => {
              if (id === "dijkstra" || id === "astar" || id === "google") {
                onAlgorithmChange(id);
              }
            }}
            icon={<AlgorithmIcon />}
            open={openHeaderSelect === "algorithm"}
            onToggleOpen={() =>
              setOpenHeaderSelect((s) =>
                s === "algorithm" ? null : "algorithm",
              )
            }
            outerClassName="w-[min(222px,28vw)]"
          />
        </div>
        */}

        <div
          className="ml-auto flex shrink-0 items-center gap-3 pl-4"
          style={{ borderLeft: `1px solid ${divider}` }}
        >
          <WeatherWidget />
          <div className="h-3.5 w-px" style={{ background: divider }} />
          <ThemeToggle chipStyle={{}} />
          <div className="h-3.5 w-px" style={{ background: divider }} />
          <LanguageToggle />
        </div>
      </div>
    </header>
  );
}

/* ── Brand wordmark ──────────────────────────────────────────────────────── */

function HeaderBrand({
  dark,
  divider,
}: {
  dark: boolean;
  divider: string;
}) {
  const titleColor = dark ? "#f4f4f5" : "#18181b";
  const taglineColor = dark ? "#a1a1aa" : "#52525b";

  return (
    <div
      className="flex shrink-0 flex-col justify-center gap-0.5 pr-5 leading-none"
      style={{ borderRight: `1px solid ${divider}` }}
    >
      <span
        className="font-sans text-[21px] font-bold tracking-[-0.03em]"
        style={{ color: titleColor }}
      >
        Humanitarian
      </span>
      <span
        className="font-sans text-[12px] font-semibold uppercase tracking-[0.14em]"
        style={{ color: taglineColor }}
      >
        Aid Delivery
      </span>
    </div>
  );
}

/* ── Icons ────────────────────────────────────────────────────────────────── */

/* eslint-disable @typescript-eslint/no-unused-vars -- temporarily hidden in UI */
function LvivLocationBadge({ dark }: { dark: boolean }) {
  const ink = dark ? "#d4d4d8" : "#3f3f46";
  const ring = dark ? "rgba(255,255,255,0.14)" : "rgba(24,24,27,0.12)";

  return (
    <span
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
      style={{
        background: dark ? "rgba(39,39,42,0.55)" : "rgba(244,244,245,0.95)",
        border: `1px solid ${ring}`,
        boxShadow: dark
          ? "inset 0 1px 0 rgba(255,255,255,0.07), 0 1px 2px rgba(0,0,0,0.35)"
          : "inset 0 1px 0 rgba(255,255,255,1), 0 1px 2px rgba(0,0,0,0.06)",
      }}
      aria-hidden
    >
      <LvivHubIcon stroke={ink} ring={dark ? "#71717a" : "#a1a1aa"} />
    </span>
  );
}
/* eslint-enable @typescript-eslint/no-unused-vars */

/** GIS-style hub marker — neutral slate, no accent glow */
function LvivHubIcon({ stroke, ring }: { stroke: string; ring: string }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle
        cx="12"
        cy="9.5"
        r="6.75"
        stroke={ring}
        strokeWidth="1.35"
        strokeDasharray="2.5 2.2"
      />
      <path
        d="M12 20.25S7.25 16.1 7.25 10.25a4.75 4.75 0 1 1 9.5 0c0 5.85-4.75 10-4.75 10z"
        stroke={stroke}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <circle
        cx="12"
        cy="10.25"
        r="1.65"
        stroke={stroke}
        strokeWidth="1.35"
      />
      <path
        d="M12 8.35v3.8M10.35 10.25h3.3"
        stroke={stroke}
        strokeWidth="1.15"
        strokeLinecap="round"
      />
    </svg>
  );
}

function HeaderEntitySelect({
  dark,
  variant,
  label,
  value,
  emptyChipLabel,
  clearSelectionLabel,
  emptyListMessage,
  storageCount,
  options,
  onChange,
  icon,
  open,
  onToggleOpen,
  outerClassName,
}: {
  dark: boolean;
  variant: HeaderSelectVariant;
  label: string;
  value: string;
  emptyChipLabel: string;
  clearSelectionLabel?: string | null;
  emptyListMessage?: string;
  storageCount: number;
  options: HeaderSelectOption[];
  onChange: (id: string) => void;
  icon: ReactNode;
  open: boolean;
  onToggleOpen: () => void;
  outerClassName?: string;
}) {
  const DROPDOWN_CLOSE_MS = 380;
  const [hover, setHover] = useState(false);
  const [dropdownMounted, setDropdownMounted] = useState(false);
  const [dropdownClosing, setDropdownClosing] = useState(false);

  useEffect(() => {
    if (open) {
      setDropdownClosing(false);
      setDropdownMounted(true);
      return;
    }
    if (!dropdownMounted) return;
    setDropdownClosing(true);
    const timer = window.setTimeout(() => {
      setDropdownMounted(false);
      setDropdownClosing(false);
    }, DROPDOWN_CLOSE_MS);
    return () => window.clearTimeout(timer);
  }, [open, dropdownMounted]);
  const accent = headerSelectAccent(variant, dark);
  const muted = dark ? "#a1a1aa" : "#71717a";
  const primary = dark ? "#f4f4f5" : "#3f3f46";
  const iconWellInk = dark ? "#e4e4e7" : "#27272a";
  const iconWellBorder = dark
    ? "1px solid rgba(255,255,255,0.16)"
    : "1px solid rgba(0,0,0,0.12)";

  const selBg = dark ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.07)";
  const selBgHover = dark ? "rgba(255,255,255,0.14)" : "rgba(0,0,0,0.1)";
  const rowHover = dark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.045)";
  const checkBg = dark ? "rgba(255,255,255,0.14)" : "rgba(0,0,0,0.1)";
  const checkColor = dark ? "#e4e4e7" : "#3f3f46";

  const resolvedOption = options.find((option) => option.id === value);
  const chipMainText =
    value && resolvedOption ? resolvedOption.label : emptyChipLabel;
  const listDivider = dark ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.08)";
  const showClearDivider = Boolean(
    clearSelectionLabel && value !== "" && options.length > 0,
  );

  const chipBase = headerControlChipStyle(dark, hover || open);
  const accentShine = hover || open ? `, 0 8px 28px ${accent.glow}` : "";
  const openRing = open
    ? dark
      ? `, 0 0 0 1px rgba(255,255,255,0.12)`
      : `, 0 0 0 1px rgba(0,0,0,0.08)`
    : "";
  const chipButtonStyle: CSSProperties = {
    ...chipBase,
    boxShadow: `${String(chipBase.boxShadow)}${accentShine}${openRing}`,
  };

  const listboxStyle: CSSProperties = {
    ...headerDropdownPanelStyle(dark),
    ["--select-bar" as string]: accent.rowBar,
  };

  return (
    <div
      className={`relative min-w-0 shrink-0 ${outerClassName ?? "w-[300px]"}`}
    >
      <button
        type="button"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="group relative flex h-[46px] w-full cursor-pointer items-center gap-2.5 overflow-hidden rounded-full px-3 text-left outline-none transition-[transform,box-shadow] duration-200 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-zinc-400/50 dark:focus-visible:ring-zinc-500/40"
        style={chipButtonStyle}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        onClick={onToggleOpen}
      >
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 z-0 rounded-full transition-opacity duration-300"
          style={{
            opacity: hover || open ? 1 : 0,
            background: `radial-gradient(ellipse 90% 130% at 2% 48%, ${accent.glow}, transparent 58%)`,
          }}
        />
        <span className="relative z-1 flex min-w-0 flex-1 items-center gap-2.5">
          <span
            className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-[transform,box-shadow] duration-300 group-hover:scale-[1.03]"
            style={{
              background: "transparent",
              border:
                hover || open
                  ? `1px solid ${accent.iconBorderActive}`
                  : iconWellBorder,
              color: iconWellInk,
              boxShadow: hover || open ? `0 0 14px ${accent.glow}` : undefined,
            }}
          >
            {icon}
          </span>
          <div className="flex min-w-0 flex-1 flex-col justify-center gap-0.5 leading-none">
            <div
              className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.08em]"
              style={{ color: muted }}
            >
              <span className="truncate">{label}</span>
              {storageCount > 0 && (
                <span
                  className="shrink-0 rounded-md px-1 py-px text-[9px] font-bold tabular-nums leading-none"
                  style={{
                    background: dark
                      ? "rgba(255,255,255,0.1)"
                      : "rgba(0,0,0,0.06)",
                    color: muted,
                  }}
                >
                  {storageCount}
                </span>
              )}
            </div>
            <div
              className="truncate text-[13px] font-semibold transition-colors duration-200"
              style={{
                color: value ? primary : muted,
                opacity: value ? 1 : 0.92,
              }}
            >
              {chipMainText}
            </div>
          </div>
          <span
            className="flex shrink-0 items-center justify-center rounded-full p-0.5 transition-colors duration-200"
            style={{
              background: hover || open ? accent.chevronBg : "transparent",
            }}
          >
            <DropdownListChevronHint open={open} color={iconWellInk} />
          </span>
        </span>
      </button>

      {dropdownMounted && (
        <div
          role="listbox"
          aria-label={label}
          aria-hidden={dropdownClosing}
          className={`header-select-dropdown absolute left-0 right-0 top-[calc(100%+6px)] z-50 max-h-[min(300px,44vh)] overflow-y-auto rounded-2xl py-1.5 ${
            dropdownClosing
              ? "header-select-dropdown--closing"
              : "cursor-pointer"
          }`}
          style={listboxStyle}
        >
          {clearSelectionLabel && value !== "" && (
            <button
              type="button"
              role="option"
              aria-selected={false}
              className="flex w-full cursor-pointer items-center px-3 py-2.5 text-left text-[13px] font-medium outline-none transition-colors duration-200 focus-visible:bg-black/5 dark:focus-visible:bg-white/10"
              style={{
                color: muted,
                background: "transparent",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = rowHover;
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = "transparent";
              }}
              onClick={() => {
                onChange("");
              }}
            >
              {clearSelectionLabel}
            </button>
          )}
          {showClearDivider && (
            <div
              className="mx-3 mb-1 h-px shrink-0"
              style={{ background: listDivider }}
              aria-hidden
            />
          )}
          {options.length === 0 ? (
            emptyListMessage ? (
              <div
                className="px-4 py-8 text-center text-[13px] font-medium leading-relaxed"
                style={{ color: muted }}
              >
                {emptyListMessage}
              </div>
            ) : null
          ) : (
            options.map((option, idx) => {
              const selected = option.id === value;
              const hasVehicleIcon = option.vehicleType != null;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  data-selected={selected ? "true" : "false"}
                  className="header-select-option header-select-row-in flex w-full cursor-pointer items-start gap-2.5 px-3 py-2.5 text-left outline-none transition-colors duration-200 focus-visible:bg-black/5 dark:focus-visible:bg-white/10"
                  style={{
                    color: primary,
                    background: selected ? selBg : "transparent",
                    animationDelay: `${Math.min(idx, 14) * 28}ms`,
                  }}
                  onMouseEnter={(e) => {
                    if (!selected) e.currentTarget.style.background = rowHover;
                    else e.currentTarget.style.background = selBgHover;
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = selected
                      ? selBg
                      : "transparent";
                  }}
                  onClick={() => {
                    onChange(option.id);
                  }}
                >
                  {hasVehicleIcon ? (
                    <span
                      className="mt-0.5 flex h-8 w-11 shrink-0 items-center justify-center rounded-lg px-1 py-0.5 box-border"
                      style={{
                        background: dark
                          ? "rgba(255,255,255,0.08)"
                          : "rgba(255,255,255,0.92)",
                        border: dark
                          ? "1px solid rgba(255,255,255,0.12)"
                          : "1px solid rgba(0,0,0,0.08)",
                      }}
                      aria-hidden
                    >
                      <VehicleTypeIcon
                        type={option.vehicleType!}
                        isDark={dark}
                        variant="mini"
                      />
                    </span>
                  ) : selected ? (
                    <span
                      className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full"
                      style={{
                        background: checkBg,
                        color: checkColor,
                      }}
                    >
                      <svg
                        width="10"
                        height="10"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden
                      >
                        <path d="M5 13l5 5L22 6" />
                      </svg>
                    </span>
                  ) : (
                    <span
                      className="mt-0.5 box-border flex h-5 w-5 shrink-0 items-center justify-center rounded-full"
                      style={{
                        border: dark
                          ? "2px solid rgba(255,255,255,0.42)"
                          : "2px solid rgba(0,0,0,0.28)",
                        background: dark
                          ? "rgba(255,255,255,0.07)"
                          : "rgba(0,0,0,0.04)",
                      }}
                      aria-hidden
                    />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold leading-tight">
                      {option.label}
                    </span>
                    {option.hint ? (
                      <span
                        className="mt-0.5 block truncate text-[11px] font-medium leading-tight opacity-65"
                        style={{ color: muted }}
                      >
                        {option.hint}
                      </span>
                    ) : null}
                  </span>
                  {hasVehicleIcon && selected ? (
                    <span
                      className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full"
                      style={{
                        background: checkBg,
                        color: checkColor,
                      }}
                      aria-hidden
                    >
                      <svg
                        width="10"
                        height="10"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M5 13l5 5L22 6" />
                      </svg>
                    </span>
                  ) : null}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

function DropdownListChevronHint({
  open,
  color,
}: {
  open: boolean;
  color: string;
}) {
  return (
    <span
      className="flex shrink-0 items-center justify-center"
      style={{ color }}
      aria-hidden
    >
      <svg
        width="17"
        height="17"
        viewBox="0 0 24 24"
        fill="none"
        style={{
          transform: open ? "rotate(180deg)" : "rotate(0deg)",
          transition: "transform 0.5s cubic-bezier(0.22, 1, 0.36, 1)",
        }}
      >
        <path
          d="M6 9l6 6 6-6"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

function AlgorithmIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <circle cx="6" cy="8" r="2.2" stroke="currentColor" strokeWidth="1.7" />
      <circle cx="14" cy="6" r="2.2" stroke="currentColor" strokeWidth="1.7" />
      <circle cx="18" cy="16" r="2.2" stroke="currentColor" strokeWidth="1.7" />
      <path
        d="M7.6 9.2l4.8-1.8M15.8 7.4l1.6 6.2M15.4 15.1l-5.8-3.6"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
      />
    </svg>
  );
}

function PathSearchTaskIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="6" cy="7" r="2.1" stroke="currentColor" strokeWidth="1.7" />
      <circle
        cx="18"
        cy="17"
        r="2.1"
        stroke="currentColor"
        strokeWidth="1.7"
      />
      <path
        d="M7.8 8.4l6.8 6.8"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <path
        d="M6 7h2.2M16.8 17H19"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function VrpTaskIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="5.5" r="1.85" fill="currentColor" />
      <circle cx="6.5" cy="17.5" r="1.85" fill="currentColor" />
      <circle cx="17.5" cy="17.5" r="1.85" fill="currentColor" />
      <path
        d="M12 7.2v3.1M9.2 14.8L12 10.3l2.8 4.5M7.8 16.2h8.4"
        stroke="currentColor"
        strokeWidth="1.55"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function RouteIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path
        d="M6.5 7.5C9 7.5 10 16 13 16s4-4.5 7.5-4.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="6.5" cy="7.5" r="2.25" fill="currentColor" />
      <circle
        cx="20.5"
        cy="11.5"
        r="2.25"
        stroke="currentColor"
        strokeWidth="1.65"
        fill="none"
      />
      <circle cx="20.5" cy="11.5" r="0.85" fill="currentColor" />
    </svg>
  );
}

function TruckIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path
        d="M3 7h10v8H3zM13 10h3.3l2.7 2.8V15H13z"
        stroke="currentColor"
        strokeWidth="1.85"
        strokeLinejoin="round"
      />
      <circle cx="7" cy="17" r="1.85" fill="currentColor" />
      <circle cx="17" cy="17" r="1.85" fill="currentColor" />
    </svg>
  );
}
