"use client";

import { useId } from "react";
import type { CSSProperties } from "react";
import { formatWidthSignValue } from "./metersFormat";

export { formatWidthSignValue } from "./metersFormat";

type WidthRoadSignProps = {
  meters: number | null;
  size: number;
  decimal?: "," | ".";
  unitChar?: "м" | "m";
  className?: string;
  style?: CSSProperties;
};

const INK = "#0a0a0a";
const RING = "#e30613";
const RING_DEEP = "#b8050f";
const PAPER = "#fefffe";

function splitMetersString(s: string, dec: "," | ".") {
  const p = s.indexOf(dec);
  if (p <= 0) return { whole: s, tail: null as string | null };
  return { whole: s.slice(0, p), tail: s.slice(p) };
}

/**
 * Sign 3.27 (max width) — vector SVG, scales cleanly from 20 px;
 * ring + inward arrows + value + unit.
 */
export function WidthRoadSign({
  meters,
  size,
  decimal = ",",
  unitChar = "м",
  className,
  style,
}: WidthRoadSignProps) {
  const uid = useId().replace(/:/g, "");
  const hasUnit = meters != null;
  const raw =
    meters == null
      ? "?"
      : formatWidthSignValue(meters, decimal);
  const { whole, tail } =
    hasUnit && raw !== "?"
      ? splitMetersString(raw, decimal)
      : { whole: raw, tail: null as string | null };
  const fz = 20;
  /** Fractional digits are smaller than the whole part. */
  const fzFrac = fz * 0.52;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={className}
      style={{
        display: "block",
        filter: "drop-shadow(0 0.5px 0.5px rgba(0,0,0,0.08)) drop-shadow(0 1.2px 2.2px rgba(0,0,0,0.14))",
        ...style,
      }}
      shapeRendering="geometricPrecision"
      aria-hidden
    >
      <defs>
        <radialGradient
          id={`wface-${uid}`}
          cx="50%"
          cy="42%"
          r="70%"
        >
          <stop offset="0%" stopColor={PAPER} />
          <stop offset="100%" stopColor="#f3f1ee" />
        </radialGradient>
        <linearGradient id={`wring-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={RING} />
          <stop offset="100%" stopColor={RING_DEEP} />
        </linearGradient>
      </defs>
      <circle
        cx="50"
        cy="50"
        r="48.1"
        fill="none"
        stroke="#1c1c1c"
        strokeWidth="0.45"
        opacity="0.9"
      />
      {/* 200×200 design → viewBox 100: white field, red ring r≈41, stroke≈8 */}
      <circle
        cx="50"
        cy="50"
        r="41.2"
        fill={`url(#wface-${uid})`}
        stroke={`url(#wring-${uid})`}
        strokeWidth="7.2"
      />
      {/*
        Inward arrows (sign 3.27): outer shoulders left/right, tips toward center 50,50
      */}
      <polygon
        points="10,42 10,58 33,50"
        fill={INK}
      />
      <polygon
        points="90,42 90,58 67,50"
        fill={INK}
      />
      <text
        x="50"
        y={hasUnit ? 51 : 50}
        textAnchor="middle"
        dominantBaseline="middle"
        fill={INK}
        style={{
          fontSize: `${fz}px`,
          fontWeight: 800,
          fontFamily:
            'ui-sans-serif, system-ui, "Segoe UI", "Helvetica Neue", Arial, Roboto, sans-serif',
          letterSpacing: "-0.08em",
        }}
      >
        <tspan className="tabular-nums" style={{ fontSize: `${fz}px` }}>{whole}</tspan>
        {tail && (
          <tspan
            className="tabular-nums"
            style={{
              fontSize: `${fzFrac}px`,
              fontWeight: 800,
              letterSpacing: "-0.04em",
            }}
            baselineShift="0.14em"
          >
            {tail}
          </tspan>
        )}
      </text>
      {hasUnit && (
        <text
          x="50"
          y="70"
          textAnchor="middle"
          dominantBaseline="middle"
          fill={INK}
          style={{
            fontSize: "9.2px",
            fontWeight: 700,
            fontFamily:
              'ui-sans-serif, system-ui, "Segoe UI", "Helvetica Neue", Arial, Roboto, sans-serif',
            letterSpacing: "0.03em",
            opacity: 0.92,
          }}
        >
          {unitChar}
        </text>
      )}
    </svg>
  );
}
