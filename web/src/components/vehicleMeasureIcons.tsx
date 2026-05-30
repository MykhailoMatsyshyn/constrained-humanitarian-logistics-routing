"use client";

import type { ReactNode } from "react";

export type DimMeasureVariant = "height" | "width" | "length";

const INK = { dark: "#fafafa", light: "#18181b" } as const;

export function measureIconStroke(isDark: boolean): string {
  return isDark ? INK.dark : INK.light;
}

export function IconWell({
  children,
  isDark,
  size = "md",
}: {
  children: ReactNode;
  isDark: boolean;
  size?: "sm" | "md";
}) {
  const dim = size === "sm" ? "h-8 w-8" : "h-9 w-9";
  return (
    <div
      className={`flex ${dim} shrink-0 items-center justify-center rounded-lg`}
      style={{
        background: isDark ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.05)",
        border: isDark
          ? "1px solid rgba(255,255,255,0.12)"
          : "1px solid rgba(0,0,0,0.08)",
      }}
    >
      {children}
    </div>
  );
}

function MeasureArrowPaths({ stroke, bold }: { stroke: string; bold?: boolean }) {
  const cap = bold ? "2.4" : "2.2";
  const shaft = bold ? "2" : "1.85";
  return (
    <>
      <line x1="3" y1="3" x2="21" y2="3" stroke={stroke} strokeWidth={cap} strokeLinecap="round" />
      <line x1="3" y1="21" x2="21" y2="21" stroke={stroke} strokeWidth={cap} strokeLinecap="round" />
      <line x1="12" y1="6" x2="12" y2="18" stroke={stroke} strokeWidth={shaft} strokeLinecap="round" />
      <polyline
        points="9,6.5 12,3.5 15,6.5"
        stroke={stroke}
        strokeWidth={shaft}
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <polyline
        points="9,17.5 12,20.5 15,17.5"
        stroke={stroke}
        strokeWidth={shaft}
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  );
}

/** Height / width dimension arrows (width = 90° rotation). Length uses truck-side schematic. */
export function DimMeasureIcon({
  variant,
  isDark,
  size = "md",
}: {
  variant: DimMeasureVariant;
  isDark: boolean;
  size?: "sm" | "md" | "lg";
}) {
  const stroke = measureIconStroke(isDark);
  const sw = "2";
  const box =
    size === "lg" ? "h-7 w-7" : size === "md" ? "h-[22px] w-[22px]" : "h-5 w-5";
  const lengthBox =
    size === "lg" ? "h-7 w-8" : size === "md" ? "h-[22px] w-[26px]" : "h-5 w-6";

  if (variant === "length") {
    return (
      <svg
        className={`${lengthBox} shrink-0`}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden
      >
        <rect x="2" y="7" width="13" height="7" rx="1" stroke={stroke} strokeWidth={sw} />
        <path
          d="M15 10.5v3.5h4.5l1-2.5L18 10.5z"
          stroke={stroke}
          strokeWidth={sw}
          strokeLinejoin="round"
        />
        <circle cx="5.5" cy="14" r="2" stroke={stroke} strokeWidth={sw} />
        <circle cx="12" cy="14" r="2" stroke={stroke} strokeWidth={sw} />
        <circle cx="18.5" cy="14" r="1.5" stroke={stroke} strokeWidth={sw} />
        <line x1="2" y1="18.5" x2="21" y2="18.5" stroke={stroke} strokeWidth={sw} strokeLinecap="round" />
        <polyline
          points="4.5,16.5 2,18.5 4.5,20.5"
          stroke={stroke}
          strokeWidth={sw}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <polyline
          points="18.5,16.5 21,18.5 18.5,20.5"
          stroke={stroke}
          strokeWidth={sw}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  const rotate = variant === "width" ? "rotate-90" : "";

  return (
    <svg
      className={`${box} shrink-0 ${rotate}`}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden
    >
      <MeasureArrowPaths stroke={stroke} bold />
    </svg>
  );
}

export function AxleIcon({
  isDark,
  className = "h-[18px] w-[26px]",
}: {
  isDark: boolean;
  className?: string;
}) {
  const stroke = measureIconStroke(isDark);
  return (
    <svg
      className={`shrink-0 ${className}`}
      viewBox="0 0 22 14"
      fill="none"
      aria-hidden
    >
      <circle cx="4" cy="7" r="3" stroke={stroke} strokeWidth="1.75" />
      <circle cx="18" cy="7" r="3" stroke={stroke} strokeWidth="1.75" />
      <line x1="7" y1="7" x2="15" y2="7" stroke={stroke} strokeWidth="1.75" strokeLinecap="round" />
    </svg>
  );
}
