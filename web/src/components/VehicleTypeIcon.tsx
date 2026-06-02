"use client";

import Image from "next/image";
import type { VehicleCategory } from "@/components/LvivMap/types";
import { isLongVehicleIconType } from "@/lib/aashto";
import { vehicleTypeIconPath } from "@/lib/vehicleIcons";

type Variant = "mini" | "thumb" | "hero";

type IconSize = { w: number; h: number; className: string };

const VARIANT_SIZE: Record<Variant, IconSize> = {
  mini: {
    w: 48,
    h: 24,
    className: "max-h-[20px] max-w-[40px] w-auto",
  },
  thumb: {
    w: 80,
    h: 40,
    className: "max-h-[32px] max-w-[64px] w-auto",
  },
  hero: {
    w: 420,
    h: 196,
    className:
      "max-h-[min(196px,36vh)] max-w-[min(calc(100%-8px),380px)] w-full",
  },
};

const LONG_VARIANT_SIZE: Partial<Record<Variant, IconSize>> = {
  mini: {
    w: 96,
    h: 28,
    className: "max-h-[26px] max-w-[88px] min-w-[64px] w-auto",
  },
  thumb: {
    w: 120,
    h: 44,
    className: "max-h-[38px] max-w-[112px] min-w-[80px] w-auto",
  },
};

function resolveIconSize(type: VehicleCategory, variant: Variant): IconSize {
  if (isLongVehicleIconType(type) && LONG_VARIANT_SIZE[variant]) {
    return LONG_VARIANT_SIZE[variant]!;
  }
  return VARIANT_SIZE[variant];
}

export function VehicleTypeIcon({
  type,
  isDark,
  variant = "thumb",
  fitSlot = false,
  className = "",
}: {
  type: VehicleCategory;
  isDark: boolean;
  variant?: Variant;
  /** Keep icon dimensions but clip to a fixed list-row slot (no horizontal bleed). */
  fitSlot?: boolean;
  className?: string;
}) {
  const { w, h, className: sizeClass } = resolveIconSize(type, variant);
  const slotClass = fitSlot ? "max-w-full min-w-0" : "";

  return (
    <Image
      src={vehicleTypeIconPath(type)}
      width={w}
      height={h}
      alt=""
      unoptimized
      className={[
        "h-auto object-contain object-center",
        fitSlot ? "shrink min-w-0" : "shrink-0",
        sizeClass,
        slotClass,
        isDark ? "brightness-0 invert" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    />
  );
}
