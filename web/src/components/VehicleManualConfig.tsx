"use client";

import type { CSSProperties, ReactNode } from "react";
import Image from "next/image";
import { layerSectionSurface } from "@/components/LvivMap/components/sidebarLayerUi";
import {
  AxleIcon,
  DimMeasureIcon,
  IconWell,
} from "@/components/vehicleMeasureIcons";
import {
  formatAxleLoadFormula,
  formatAxleLoadTon,
  formatCompactTon,
} from "@/lib/vehicleDerived";

export type ManualConfigParams = {
  height: number;
  width: number;
  length: number;
  mass: number;
  tareMass: number;
  payloadMass: number;
  axleCount: number;
  wheelbase: number;
  wheelbase_f: number;
  wheelbase_r: number;
  axle_load_t: number;
};

type SliderDef = {
  min: number;
  max: number;
  step: number;
  unit: string;
};

export const MANUAL_SLIDER_BOUNDS: Record<
  | "height"
  | "width"
  | "length"
  | "wheelbase"
  | "wheelbase_f"
  | "wheelbase_r"
  | "tareMass"
  | "payloadMass"
  | "axleCount",
  SliderDef
> = {
  height: { min: 1.5, max: 4.5, step: 0.1, unit: "m" },
  width: { min: 1.5, max: 3.0, step: 0.1, unit: "m" },
  length: { min: 3.0, max: 25.0, step: 0.5, unit: "m" },
  wheelbase: { min: 2.0, max: 18.0, step: 0.1, unit: "m" },
  wheelbase_f: { min: 2.0, max: 12.0, step: 0.1, unit: "m" },
  wheelbase_r: { min: 2.0, max: 14.0, step: 0.1, unit: "m" },
  tareMass: { min: 1.0, max: 20.0, step: 0.5, unit: "t" },
  payloadMass: { min: 0.0, max: 25.0, step: 0.5, unit: "t" },
  /** 2–6 axles: cars/trucks/buses; semi-trailers typically 5–6. */
  axleCount: { min: 2, max: 6, step: 1, unit: "" },
};

/** Fixed cell height so layout does not jump between one vs two wheelbase rows. */
const CELL_MIN_H = 64;
/** Height of the Vehicle + Cargo column (two cells + gap). */
const MASS_SLIDER_STACK_MIN_H = CELL_MIN_H * 2 + 8;

function cellStyle(isDark: boolean): CSSProperties {
  return {
    background: isDark ? "rgba(255,255,255,0.05)" : "rgba(255,255,255,0.55)",
    border: isDark
      ? "1px solid rgba(255,255,255,0.08)"
      : "1px solid rgba(0,0,0,0.06)",
  };
}

function clampStep(
  value: number,
  min: number,
  max: number,
  step: number,
  dir: 1 | -1,
): number {
  const next = Math.round((value + dir * step) * 10) / 10;
  return Math.min(max, Math.max(min, next));
}

type VehicleManualConfigProps = {
  params: ManualConfigParams;
  onPatch: (patch: Partial<ManualConfigParams>) => void;
  isDark: boolean;
  language: "en" | "uk";
  articulated: boolean;
};

export function VehicleManualConfig({
  params,
  onPatch,
  isDark,
  language,
  articulated,
}: VehicleManualConfigProps) {
  const ink = isDark ? "#fafafa" : "#18181b";
  const labelInk = isDark ? "#e4e4e7" : "#3f3f46";
  const divider = isDark ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.06)";
  const uk = language === "uk";

  const L = uk
    ? {
        dims: "Габарити",
        mass: "Маса",
        axles: "Осі",
        height: "Висота",
        width: "Ширина",
        length: "Довжина",
        wb: "Колісна база",
        wbF: "перед",
        wbR: "зад",
        tare: "Маса авто",
        cargo: "Вантаж",
        total: "Разом",
        axleN: "Кількість",
        axleL: "На вісь",
      }
    : {
        dims: "Dimensions",
        mass: "Mass",
        axles: "Axles",
        height: "Height",
        width: "Width",
        length: "Length",
        wb: "Wheelbase",
        wbF: "front",
        wbR: "rear",
        tare: "Vehicle",
        cargo: "Cargo",
        total: "Total",
        axleN: "Axle count",
        axleL: "Per axle",
      };

  return (
    <div
      className="rounded-2xl w-full flex flex-col gap-3"
      style={layerSectionSurface(isDark)}
    >
      <section className="flex flex-col gap-2">
        <SectionHead label={L.dims} ink={ink} />
        <div className="grid grid-cols-2 gap-2">
        <ConfigSlider
          label={L.height}
          value={params.height}
          bounds={MANUAL_SLIDER_BOUNDS.height}
          isDark={isDark}
          ink={ink}
          labelInk={labelInk}
          icon={<DimMeasureIcon variant="height" isDark={isDark} size="sm" />}
          onChange={(v) => onPatch({ height: v })}
        />
        <ConfigSlider
          label={L.width}
          value={params.width}
          bounds={MANUAL_SLIDER_BOUNDS.width}
          isDark={isDark}
          ink={ink}
          labelInk={labelInk}
          icon={<DimMeasureIcon variant="width" isDark={isDark} size="sm" />}
          onChange={(v) => onPatch({ width: v })}
        />
        <ConfigSlider
          label={L.length}
          value={params.length}
          bounds={MANUAL_SLIDER_BOUNDS.length}
          isDark={isDark}
          ink={ink}
          labelInk={labelInk}
          icon={<DimMeasureIcon variant="length" isDark={isDark} size="sm" />}
          onChange={(v) => onPatch({ length: v })}
        />
        <WheelbaseSlot
          articulated={articulated}
          labels={{ wb: L.wb, wbF: L.wbF, wbR: L.wbR }}
          params={params}
          isDark={isDark}
          ink={ink}
          labelInk={labelInk}
          onPatch={onPatch}
        />
        </div>
      </section>

      <div className="h-px w-full shrink-0" style={{ background: divider }} />

      <div className="grid grid-cols-1 min-[520px]:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] gap-3 min-w-0 items-stretch">
        <section className="flex flex-col gap-2 min-w-0 min-h-0 flex-1">
          <SectionHead label={L.mass} ink={ink} />
          <div
            className="flex flex-col min-[520px]:flex-row gap-2 min-w-0 items-stretch min-h-0"
            style={{ minHeight: MASS_SLIDER_STACK_MIN_H }}
          >
            <div className="flex flex-col gap-2 flex-1 min-w-0 min-h-0">
              <ConfigSlider
                label={L.tare}
                value={params.tareMass}
                bounds={MANUAL_SLIDER_BOUNDS.tareMass}
                isDark={isDark}
                ink={ink}
                labelInk={labelInk}
                icon={<WeightIcon isDark={isDark} />}
                onChange={(v) => onPatch({ tareMass: v })}
              />
              <ConfigSlider
                label={L.cargo}
                value={params.payloadMass}
                bounds={MANUAL_SLIDER_BOUNDS.payloadMass}
                isDark={isDark}
                ink={ink}
                labelInk={labelInk}
                icon={<WeightIcon isDark={isDark} />}
                onChange={(v) => onPatch({ payloadMass: v })}
              />
            </div>
            <MassTotalCard
              label={L.total}
              tons={params.mass}
              isDark={isDark}
              ink={ink}
              labelInk={labelInk}
              icon={<WeightIcon isDark={isDark} />}
            />
          </div>
        </section>

        <section className="flex flex-col gap-2 min-w-0 min-h-0 flex-1">
          <SectionHead label={L.axles} ink={ink} />
          <div
            className="flex flex-col gap-2 min-w-0 flex-1 min-h-0"
            style={{ minHeight: MASS_SLIDER_STACK_MIN_H }}
          >
            <ConfigSlider
              label={L.axleN}
              value={params.axleCount}
              bounds={MANUAL_SLIDER_BOUNDS.axleCount}
              isDark={isDark}
              ink={ink}
              labelInk={labelInk}
              icon={<AxleIcon isDark={isDark} className="h-4 w-6" />}
              stretch
              onChange={(axleCount) =>
                onPatch({ axleCount: Math.round(axleCount) })
              }
            />
            <PerAxleRow
              label={L.axleL}
              value={params.axle_load_t}
              mass={params.mass}
              axleCount={params.axleCount}
              isDark={isDark}
              ink={ink}
              labelInk={labelInk}
            />
          </div>
        </section>
      </div>
    </div>
  );
}

function SectionHead({
  label,
  ink,
  labelInk,
  asideLabel,
  asideValue,
  asideLarge = false,
}: {
  label: string;
  ink: string;
  labelInk?: string;
  asideLabel?: string;
  asideValue?: string;
  asideLarge?: boolean;
}) {
  return (
    <div
      className={[
        "flex items-center justify-between gap-2 px-0.5",
        asideLarge ? "min-h-[28px]" : "min-h-[22px]",
      ].join(" ")}
    >
      <span
        className="text-[14px] font-semibold tracking-wide uppercase shrink-0 leading-tight"
        style={{ color: ink }}
      >
        {label}
      </span>
      {asideLabel != null && asideValue != null && labelInk != null && (
        <span className="tabular-nums truncate shrink-0 text-right leading-none">
          <span
            className={asideLarge ? "text-[14px] font-semibold" : "text-[13px]"}
            style={{ color: labelInk }}
          >
            {asideLabel}{" "}
          </span>
          <span
            className={[
              "font-mono font-bold",
              asideLarge ? "text-[22px]" : "text-[14px]",
            ].join(" ")}
            style={{ color: ink }}
          >
            {asideValue}
          </span>
        </span>
      )}
    </div>
  );
}

function WheelbaseSlot({
  articulated,
  labels,
  params,
  isDark,
  ink,
  labelInk,
  onPatch,
}: {
  articulated: boolean;
  labels: { wb: string; wbF: string; wbR: string };
  params: ManualConfigParams;
  isDark: boolean;
  ink: string;
  labelInk: string;
  onPatch: (patch: Partial<ManualConfigParams>) => void;
}) {
  return (
    <div
      className="min-w-0 rounded-lg overflow-hidden flex flex-col"
      style={{ ...cellStyle(isDark), minHeight: CELL_MIN_H }}
    >
      {articulated ? (
        <div className="grid grid-cols-2 flex-1 min-h-0 h-full">
          <ConfigSlider
            label={`${labels.wb} · ${labels.wbF}`}
            value={params.wheelbase_f}
            bounds={MANUAL_SLIDER_BOUNDS.wheelbase_f}
            isDark={isDark}
            ink={ink}
            labelInk={labelInk}
            icon={<AxleIcon isDark={isDark} className="h-4 w-6" />}
            onChange={(v) => onPatch({ wheelbase_f: v })}
            embedded
          />
          <div
            className="min-w-0 h-full border-l"
            style={{
              borderColor: isDark
                ? "rgba(255,255,255,0.08)"
                : "rgba(0,0,0,0.06)",
            }}
          >
            <ConfigSlider
              label={`${labels.wb} · ${labels.wbR}`}
              value={params.wheelbase_r}
              bounds={MANUAL_SLIDER_BOUNDS.wheelbase_r}
              isDark={isDark}
              ink={ink}
              labelInk={labelInk}
              icon={<AxleIcon isDark={isDark} className="h-4 w-6" />}
              onChange={(v) => onPatch({ wheelbase_r: v })}
              embedded
            />
          </div>
        </div>
      ) : (
        <ConfigSlider
          label={labels.wb}
          value={params.wheelbase}
          bounds={MANUAL_SLIDER_BOUNDS.wheelbase}
          isDark={isDark}
          ink={ink}
          labelInk={labelInk}
          icon={<AxleIcon isDark={isDark} className="h-4 w-6" />}
          onChange={(v) => onPatch({ wheelbase: v })}
          embedded
        />
      )}
    </div>
  );
}

function WeightIcon({ isDark }: { isDark: boolean }) {
  return (
    <Image
      src="/icons/restrictions/weight.svg"
      alt=""
      width={20}
      height={20}
      className={
        isDark ? "brightness-0 invert opacity-95" : "opacity-90"
      }
    />
  );
}

function ConfigSlider({
  label,
  value,
  bounds,
  isDark,
  ink,
  labelInk,
  icon,
  onChange,
  embedded = false,
  stretch = false,
}: {
  label: string;
  value: number;
  bounds: SliderDef;
  isDark: boolean;
  ink: string;
  labelInk: string;
  icon?: ReactNode;
  onChange: (v: number) => void;
  embedded?: boolean;
  stretch?: boolean;
}) {
  const { min, max, step, unit } = bounds;
  const clamped = Math.min(max, Math.max(min, value));
  const pct = ((clamped - min) / (max - min)) * 100;
  const decimals = step < 1 ? 1 : 0;
  const track = isDark ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.08)";
  const trackFill = isDark ? "#d4d4d8" : "#52525b";
  const bump = (dir: 1 | -1) => onChange(clampStep(clamped, min, max, step, dir));

  return (
    <div
      className={[
        "min-w-0 flex flex-col justify-center",
        stretch ? "flex-1 min-h-0" : "",
        embedded ? "px-2.5 py-2 h-full bg-transparent border-0" : "rounded-lg px-2.5 py-2",
      ].join(" ")}
      style={
        embedded
          ? { minHeight: CELL_MIN_H }
          : { ...cellStyle(isDark), minHeight: stretch ? undefined : CELL_MIN_H }
      }
    >
      <div className="flex items-center gap-1.5 min-w-0">
        {icon ? (
          embedded ? (
            <span className="shrink-0 flex items-center justify-center w-7">{icon}</span>
          ) : (
            <IconWell isDark={isDark} size="sm">
              {icon}
            </IconWell>
          )
        ) : null}
        <span
          className={[
            "font-semibold truncate flex-1 min-w-0 leading-tight",
            embedded ? "text-[12px]" : "text-[13px]",
          ].join(" ")}
          style={{ color: labelInk }}
          title={label}
        >
          {label}
        </span>
        <span
          className={[
            "font-mono font-bold tabular-nums leading-none shrink-0 whitespace-nowrap",
            embedded ? "text-[17px]" : "text-[20px]",
          ].join(" ")}
          style={{ color: ink }}
        >
          {clamped.toFixed(decimals)}
          {unit ? (
            <span
              className={[
                "font-semibold ml-0.5",
                embedded ? "text-[12px]" : "text-[14px]",
              ].join(" ")}
              style={{ color: labelInk }}
            >
              {unit}
            </span>
          ) : null}
        </span>
        <StepBtn isDark={isDark} disabled={clamped >= max} onClick={() => bump(1)} aria-label="+">
          ▲
        </StepBtn>
        <StepBtn isDark={isDark} disabled={clamped <= min} onClick={() => bump(-1)} aria-label="−">
          ▼
        </StepBtn>
      </div>
      <div
        className={[
          "relative mt-2 rounded-full overflow-hidden shrink-0",
          stretch ? "flex-1 min-h-2" : "h-2",
        ].join(" ")}
        style={{ background: track }}
      >
        <div
          className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-150 pointer-events-none"
          style={{ width: `${pct}%`, background: trackFill }}
        />
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={clamped}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          aria-label={label}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        />
      </div>
    </div>
  );
}

function MassTotalCard({
  label,
  tons,
  isDark,
  ink,
  labelInk,
  icon,
}: {
  label: string;
  tons: number;
  isDark: boolean;
  ink: string;
  labelInk: string;
  icon?: ReactNode;
}) {
  return (
    <div
      className="rounded-lg px-3 py-2 flex flex-col items-center justify-center gap-1.5 shrink-0 self-stretch w-full min-[520px]:w-19"
      style={cellStyle(isDark)}
    >
      {icon ? <IconWell isDark={isDark} size="sm">{icon}</IconWell> : null}
      <span
        className="text-[13px] font-semibold uppercase tracking-wide text-center leading-tight"
        style={{ color: labelInk }}
      >
        {label}
      </span>
      <span
        className="text-[22px] font-mono font-bold tabular-nums leading-none mt-1.5 text-center whitespace-nowrap"
        style={{ color: ink }}
      >
        {formatCompactTon(tons)}
        <span className="text-[15px] font-semibold ml-0.5" style={{ color: labelInk }}>
          t
        </span>
      </span>
    </div>
  );
}

/** Per-axle load — read-only formula label, no slider track. */
function PerAxleRow({
  label,
  value,
  mass,
  axleCount,
  isDark,
  ink,
  labelInk,
}: {
  label: string;
  value: number;
  mass: number;
  axleCount: number;
  isDark: boolean;
  ink: string;
  labelInk: string;
}) {
  const clamped = Math.max(0, value);
  const formulaLabel = formatAxleLoadFormula(mass, axleCount);

  return (
    <div
      className="rounded-lg px-2.5 py-2 flex flex-1 min-h-0 min-w-0"
      style={cellStyle(isDark)}
      aria-live="polite"
    >
      <div className="flex flex-1 min-h-0 w-full items-center gap-1 min-w-0">
        <div className="flex min-w-0 flex-1 flex-col justify-center gap-1">
          <div className="flex min-w-0 items-center gap-1.5">
            <IconWell isDark={isDark} size="sm">
              <WeightIcon isDark={isDark} />
            </IconWell>
            <span
              className="min-w-0 flex-1 truncate text-[13px] font-semibold leading-tight"
              style={{ color: labelInk }}
              title={label}
            >
              {label}
            </span>
          </div>
          <p
            className="truncate pl-[38px] text-[12px] font-mono font-semibold tabular-nums leading-none whitespace-nowrap"
            style={{ color: labelInk }}
            title={formulaLabel}
          >
            {formulaLabel}
          </p>
        </div>
        <span
          className="shrink-0 whitespace-nowrap text-[20px] font-mono font-bold tabular-nums leading-none"
          style={{ color: ink }}
        >
          {formatAxleLoadTon(clamped)}
          <span className="ml-0.5 text-[14px] font-semibold" style={{ color: labelInk }}>
            t
          </span>
        </span>
      </div>
    </div>
  );
}

function StepBtn({
  children,
  isDark,
  disabled,
  onClick,
  "aria-label": ariaLabel,
}: {
  children: ReactNode;
  isDark: boolean;
  disabled?: boolean;
  onClick: () => void;
  "aria-label"?: string;
}) {
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={onClick}
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[12px] font-bold transition-opacity disabled:opacity-35"
      style={{
        background: isDark ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.06)",
        border: isDark
          ? "1px solid rgba(255,255,255,0.14)"
          : "1px solid rgba(0,0,0,0.1)",
        color: isDark ? "#f4f4f5" : "#27272a",
      }}
    >
      {children}
    </button>
  );
}
