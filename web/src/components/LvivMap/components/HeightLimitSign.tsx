"use client";

import { useId } from "react";
import type { CSSProperties } from "react";
import { formatWidthSignValue } from "./metersFormat";

/** Signal red ring (no muddy brown cast). */
const RED = "#e30613";
const RING_OUTER = "#1a1a1a";
const INK = "#0a0a0a";
const FZ_MAIN = 26.5;
const FZ_FRAC = 0.64;
const FZ_UNIT = 11;

function splitMetersString(s: string, dec: "," | ".") {
  const p = s.indexOf(dec);
  if (p <= 0) return { whole: s, tail: null as string | null };
  return { whole: s.slice(0, p), tail: s.slice(p) };
}

type HeightLimitSignProps = {
  /** Height in metres; `null` shows `?` without a unit. */
  meters: number | null;
  size: number;
  decimal?: "," | ".";
  unitChar?: "м" | "m";
  className?: string;
  style?: CSSProperties;
};

/**
 * Height restriction sign (Vienna Convention style): white field, thin black rim,
 * red ring, ceiling/road level marks with arrows toward the clearance gap, value + unit centered.
 */
export function HeightLimitSign({
  meters,
  size,
  decimal = ",",
  unitChar = "м",
  className,
  style,
}: HeightLimitSignProps) {
  const hasUnit = meters != null;
  const v =
    meters != null ? formatWidthSignValue(meters, decimal) : "?";
  const { whole, tail } =
    hasUnit && v !== "?"
      ? splitMetersString(v, decimal)
      : { whole: v, tail: null as string | null };
  const gradId = useId().replace(/:/g, "");

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={className}
      shapeRendering="geometricPrecision"
      style={{
        display: "block",
        /* Light drop shadow — avoids a soft halo for sharper edges */
        filter: "drop-shadow(0 1px 0.5px rgba(0,0,0,0.1))",
        ...style,
      }}
      aria-hidden
    >
      <defs>
        <radialGradient
          id={`hface-${gradId}`}
          cx="50%"
          cy="50%"
          r="72%"
        >
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#fafaf8" />
        </radialGradient>
      </defs>

      <circle
        cx="50"
        cy="50"
        r="48.15"
        fill="none"
        stroke={RING_OUTER}
        strokeWidth="0.55"
      />
      <circle
        cx="50"
        cy="50"
        r="45.5"
        fill={`url(#hface-${gradId})`}
        stroke={RED}
        strokeWidth="3.8"
      />

      {/* Ceiling bar + triangle pointing down into the clearance */}
      <line
        x1="31"
        y1="19.2"
        x2="69"
        y2="19.2"
        stroke={INK}
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <path
        d="M50 29.5L40 20.5H60Z"
        fill={INK}
      />

      {/* Road plane below + triangle pointing up into the clearance */}
      <line
        x1="31"
        y1="80.8"
        x2="69"
        y2="80.8"
        stroke={INK}
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <path
        d="M50 70.5L60 79.5H40Z"
        fill={INK}
      />

      {/* Faint portal side posts — schematic only, not heavy at small sizes */}
      <path
        d="M 27.5 19.2V80.8"
        fill="none"
        stroke={INK}
        strokeWidth="0.5"
        strokeOpacity="0.3"
        strokeLinecap="round"
        strokeDasharray="1.5 1.1"
      />
      <path
        d="M 72.5 19.2V80.8"
        fill="none"
        stroke={INK}
        strokeWidth="0.5"
        strokeOpacity="0.3"
        strokeLinecap="round"
        strokeDasharray="1.5 1.1"
      />

      <g
        textAnchor="middle"
        transform="translate(50, 50)"
        style={{ textRendering: "geometricPrecision" }}
      >
        <text
          x="0"
          y="0"
          dominantBaseline="middle"
          fill={INK}
          style={{
            fontSize: FZ_MAIN,
            fontWeight: 800,
            letterSpacing: "-0.02em",
            fontFamily:
              'ui-sans-serif, system-ui, "Segoe UI", "Helvetica Neue", Arial, sans-serif',
          }}
        >
          <tspan className="tabular-nums" style={{ fontSize: FZ_MAIN }}>
            {whole}
          </tspan>
          {tail && (
            <tspan
              className="tabular-nums"
              style={{
                fontSize: FZ_FRAC * FZ_MAIN,
                fontWeight: 800,
                letterSpacing: "-0.01em",
              }}
              /* Nudge fractional digits closer to the whole-number baseline */
              baselineShift="0.14em"
            >
              {tail}
            </tspan>
          )}
        </text>
        {hasUnit && (
          <text
            x="0"
            y="17.8"
            dominantBaseline="middle"
            fill={INK}
            style={{
              fontSize: FZ_UNIT,
              fontWeight: 600,
              letterSpacing: "0.03em",
              fontFamily:
                'ui-sans-serif, system-ui, "Segoe UI", Roboto, Arial, sans-serif',
              opacity: 0.92,
            }}
          >
            {unitChar}
          </text>
        )}
      </g>
    </svg>
  );
}

export default HeightLimitSign;
