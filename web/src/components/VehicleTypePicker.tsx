"use client";

import type { CSSProperties, ReactNode } from "react";
import type { VehicleCategory } from "@/components/LvivMap/types";
import {
  AASHTO_TABLE,
  AASHTO_VEHICLE_TYPES,
  aashtoTypeLabel,
} from "@/lib/aashto";
import { VehicleTypeIcon } from "@/components/VehicleTypeIcon";
import {
  AxleIcon,
  DimMeasureIcon,
  IconWell,
} from "@/components/vehicleMeasureIcons";
import { layerControlStyle } from "@/components/LvivMap/components/sidebarLayerUi";

function formatDims(type: VehicleCategory): string {
  const { height, width, length } = AASHTO_TABLE[type];
  return `${height.toFixed(1)} × ${width.toFixed(2)} × ${length.toFixed(1)} m`;
}

type VehicleTypePickerProps = {
  value: VehicleCategory;
  onChange: (next: VehicleCategory) => void;
  isDark: boolean;
  language: "en" | "uk";
};

export function VehicleTypePicker({
  value,
  onChange,
  isDark,
  language,
}: VehicleTypePickerProps) {
  const ink = isDark ? "#fafafa" : "#18181b";
  const muted = isDark ? "#a1a1aa" : "#71717a";
  /** Type list — higher contrast than the muted preview state */
  const listTitle = isDark ? "#d4d4d8" : "#3f3f46";
  const listBody = isDark ? "#e4e4e7" : "#27272a";
  const listSub = isDark ? "#a1a1aa" : "#52525b";
  const divider = isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.07)";
  const selectedLabel = aashtoTypeLabel(value, language);

  return (
    <div
      className="@container rounded-2xl overflow-hidden min-w-0"
      style={{
        border: `1px solid ${divider}`,
        background: isDark ? "rgba(255,255,255,0.03)" : "rgba(0,0,0,0.02)",
      }}
      role="group"
      aria-label={
        language === "en" ? "Vehicle type selection" : "Вибір типу транспорту"
      }
    >
      <div className="flex flex-col @min-[640px]:flex-row @min-[640px]:min-h-[280px] min-w-0">
        {/* Preview */}
        <div
          className="flex flex-col items-center justify-between px-6 py-5 min-w-0 @min-[640px]:flex-[0_0_min(48%,320px)] @min-[640px]:max-w-[360px] @min-[640px]:shrink-0 @min-[640px]:border-r"
          style={{ borderColor: divider }}
        >
          <span
            className="self-start text-[12px] font-semibold tracking-widest uppercase px-2.5 py-1 rounded-full"
            style={{
              color: muted,
              background: isDark
                ? "rgba(255,255,255,0.06)"
                : "rgba(0,0,0,0.04)",
              border: isDark
                ? "1px solid rgba(255,255,255,0.12)"
                : "1px solid rgba(0,0,0,0.08)",
            }}
          >
            {language === "en" ? "Selected" : "Обрано"}
          </span>

          <div className="relative flex w-full flex-1 items-center justify-center py-4 px-3 min-h-[148px]">
            <div
              className="absolute inset-x-6 top-1/2 -translate-y-1/2 aspect-[2/1] rounded-[40%] blur-2xl pointer-events-none"
              style={{
                background: isDark
                  ? "radial-gradient(ellipse at center, rgba(255,255,255,0.07) 0%, transparent 72%)"
                  : "radial-gradient(ellipse at center, rgba(15,23,42,0.06) 0%, transparent 72%)",
              }}
              aria-hidden
            />
            <div
              key={value}
              className="vehicle-type-hero-in relative z-10 flex w-full max-w-full items-center justify-center px-4 py-2"
            >
              <VehicleTypeIcon
                type={value}
                isDark={isDark}
                variant="hero"
                className="opacity-100"
              />
            </div>
          </div>

          <div className="w-full text-center space-y-2">
            <div>
              <div
                className="text-[26px] font-bold font-mono tracking-tight leading-none"
                style={{ color: ink }}
              >
                {value}
              </div>
              <div
                className="text-[14px] mt-1.5 leading-snug px-1"
                style={{ color: muted }}
              >
                {selectedLabel}
              </div>
            </div>
            <PreviewSpecs
              type={value}
              isDark={isDark}
              ink={ink}
              muted={muted}
              language={language}
            />
          </div>
        </div>

        {/* Type list */}
        <div
          className="flex flex-1 flex-col gap-2 p-3 @min-[640px]:p-4 min-w-0 border-t @min-[640px]:border-t-0"
          style={{ borderColor: divider }}
        >
          <span
            className="text-[12px] font-semibold tracking-widest uppercase px-1"
            style={{ color: listTitle }}
          >
            {language === "en" ? "Vehicle type" : "Тип транспорту"}
          </span>
          <div
            className="flex flex-col gap-1"
            role="listbox"
            aria-label={language === "en" ? "Vehicle types" : "Типи транспорту"}
          >
            {AASHTO_VEHICLE_TYPES.map((id) => {
              const active = value === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => onChange(id)}
                  title={aashtoTypeLabel(id, language)}
                  className={[
                    "group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left",
                    "transition-[transform,box-shadow,opacity] duration-150 ease-out",
                    "cursor-pointer select-none outline-none",
                    "focus-visible:ring-2 focus-visible:ring-offset-1",
                    isDark
                      ? "focus-visible:ring-zinc-500 focus-visible:ring-offset-zinc-900"
                      : "focus-visible:ring-zinc-400 focus-visible:ring-offset-white",
                    active
                      ? "scale-[1.01]"
                      : "hover:scale-[1.005] active:scale-[0.99]",
                  ].join(" ")}
                  style={layerControlStyle(isDark, active ? "active" : "idle")}
                >
                  <div
                    className={[
                      "flex h-12 w-[7.5rem] shrink-0 items-center justify-center overflow-hidden rounded-lg px-1.5 py-1 box-border transition-colors duration-150",
                      active
                        ? isDark
                          ? "bg-white/10"
                          : "bg-white"
                        : isDark
                          ? "bg-black/20 group-hover:bg-black/30"
                          : "bg-white/80 group-hover:bg-white",
                    ].join(" ")}
                  >
                    <VehicleTypeIcon
                      type={id}
                      isDark={isDark}
                      variant="thumb"
                      fitSlot
                      className={
                        active
                          ? "opacity-100"
                          : "opacity-90 group-hover:opacity-100"
                      }
                    />
                  </div>
                  <div className="min-w-0 flex-1 py-0.5">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span
                        className="text-[17px] font-bold font-mono leading-none"
                        style={{ color: active ? ink : listBody }}
                      >
                        {id}
                      </span>
                      <span
                        className="text-[13px] font-mono tabular-nums truncate"
                        style={{
                          color: listSub,
                          opacity: active ? 0.95 : 0.88,
                        }}
                      >
                        {formatDims(id)}
                      </span>
                    </div>
                    <div
                      className="text-[14px] mt-1 leading-snug line-clamp-2"
                      style={{
                        color: active ? listBody : listSub,
                        opacity: active ? 1 : 0.92,
                      }}
                    >
                      {aashtoTypeLabel(id, language)}
                    </div>
                  </div>
                  <span
                    className={[
                      "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-all duration-150",
                      active
                        ? isDark
                          ? "border-zinc-300 bg-zinc-100"
                          : "border-zinc-700 bg-zinc-800"
                        : isDark
                          ? "border-zinc-600 bg-transparent group-hover:border-zinc-500"
                          : "border-zinc-300 bg-transparent group-hover:border-zinc-400",
                    ].join(" ")}
                    aria-hidden
                  >
                    {active && (
                      <svg
                        width="10"
                        height="10"
                        viewBox="0 0 10 10"
                        fill="none"
                        className={isDark ? "text-zinc-900" : "text-white"}
                      >
                        <path
                          d="M2 5.2L4.1 7.3L8.2 2.8"
                          stroke="currentColor"
                          strokeWidth="1.6"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

const DIM_CARDS = [
  {
    key: "height" as const,
    en: "Height",
    uk: "Висота",
    format: (v: number) => v.toFixed(1),
  },
  {
    key: "width" as const,
    en: "Width",
    uk: "Ширина",
    format: (v: number) => v.toFixed(2),
  },
  {
    key: "length" as const,
    en: "Length",
    uk: "Довжина",
    format: (v: number) => v.toFixed(1),
  },
] as const;

type DimMeasureVariant = (typeof DIM_CARDS)[number]["key"];

function specCellStyle(isDark: boolean): CSSProperties {
  return {
    background: isDark
      ? "linear-gradient(160deg, rgba(255,255,255,0.08) 0%, rgba(255,255,255,0.03) 100%)"
      : "linear-gradient(160deg, #ffffff 0%, #f4f4f5 100%)",
    border: isDark
      ? "1px solid rgba(255,255,255,0.1)"
      : "1px solid rgba(0,0,0,0.07)",
    boxShadow: isDark
      ? "inset 0 1px 0 rgba(255,255,255,0.06)"
      : "inset 0 1px 0 rgba(255,255,255,0.9), 0 1px 2px rgba(0,0,0,0.04)",
  };
}

function PreviewSpecs({
  type,
  isDark,
  ink,
  muted,
  language,
}: {
  type: VehicleCategory;
  isDark: boolean;
  ink: string;
  muted: string;
  language: "en" | "uk";
}) {
  const ref = AASHTO_TABLE[type];
  const wbLabel = language === "en" ? "Wheelbase" : "Колісна база";
  const lengthDim = DIM_CARDS.find((d) => d.key === "length")!;
  const topDims = DIM_CARDS.filter((d) => d.key !== "length");
  const wbValue = formatWheelbaseValue(ref);
  const dualWheelbase =
    ref.articulated && ref.wheelbase_f != null && ref.wheelbase_r != null;

  return (
    <div className="w-full flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-2">
        {topDims.map((dim) => (
          <SpecMetricCell
            key={dim.key}
            isDark={isDark}
            ink={ink}
            muted={muted}
            label={language === "en" ? dim.en : dim.uk}
            value={dim.format(ref[dim.key])}
            icon={
              <DimMeasureIcon variant={dim.key} isDark={isDark} size="md" />
            }
            iconWellSize="md"
            compact
          />
        ))}
      </div>
      <div
        className={[
          "grid gap-2",
          dualWheelbase
            ? "grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"
            : "grid-cols-2",
        ].join(" ")}
      >
        <SpecMetricCell
          isDark={isDark}
          ink={ink}
          muted={muted}
          label={language === "en" ? lengthDim.en : lengthDim.uk}
          value={lengthDim.format(ref.length)}
          icon={<DimMeasureIcon variant="length" isDark={isDark} size="lg" />}
          iconWellSize="lg"
          compact
        />
        {wbValue != null && (
          <SpecMetricCell
            isDark={isDark}
            ink={ink}
            muted={muted}
            label={wbLabel}
            value={wbValue}
            icon={<AxleIcon isDark={isDark} className="h-[18px] w-[26px]" />}
            iconWellSize="md"
            compact
            denseValue={dualWheelbase}
            hideUnit={dualWheelbase}
          />
        )}
      </div>
    </div>
  );
}

function formatWheelbaseValue(
  ref: (typeof AASHTO_TABLE)[VehicleCategory],
): string | null {
  if (ref.articulated && ref.wheelbase_f != null && ref.wheelbase_r != null) {
    return `${ref.wheelbase_f.toFixed(1)} m · ${ref.wheelbase_r.toFixed(1)} m`;
  }
  if (ref.wheelbase != null) return ref.wheelbase.toFixed(1);
  return null;
}

function SpecMetricCell({
  icon,
  label,
  value,
  isDark,
  ink,
  muted,
  compact = false,
  iconWellSize = "md",
  denseValue = false,
  hideUnit = false,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  isDark: boolean;
  ink: string;
  muted: string;
  compact?: boolean;
  iconWellSize?: "md" | "lg";
  denseValue?: boolean;
  hideUnit?: boolean;
}) {
  const labelInk = isDark ? "#e4e4e7" : "#3f3f46";

  return (
    <div
      className={[
        "flex items-center rounded-xl min-w-0",
        compact
          ? "gap-2 px-2 py-2 min-h-[60px] h-[60px] max-h-[60px]"
          : "gap-2.5 px-2.5 py-2.5 min-h-[56px]",
      ].join(" ")}
      style={specCellStyle(isDark)}
    >
      <IconWell isDark={isDark} size={iconWellSize === "lg" ? "md" : "md"}>
        {icon}
      </IconWell>
      <div className="min-w-0 flex-1 text-left">
        <div
          className={[
            "font-semibold leading-tight truncate",
            compact ? "text-[12px]" : "text-[13px]",
          ].join(" ")}
          style={{ color: labelInk }}
        >
          {label}
        </div>
        <div
          className={[
            "font-mono font-bold tabular-nums leading-tight mt-0.5",
            denseValue
              ? "text-[14px] tracking-tight"
              : compact
                ? "text-[17px]"
                : "text-[18px]",
          ].join(" ")}
          style={{ color: ink }}
        >
          {value}
          {!hideUnit && (
            <span
              className="text-[13px] font-semibold ml-px"
              style={{ color: labelInk }}
            >
              m
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
