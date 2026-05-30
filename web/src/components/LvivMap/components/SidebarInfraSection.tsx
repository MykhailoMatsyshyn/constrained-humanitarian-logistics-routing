"use client";

import type { CSSProperties } from "react";
import { useLanguage } from "@/components/LanguageProvider";
import type { InfraType } from "../types";
import { InfraSectionIcon, InfraSidebarIcon } from "./InfraIcons";
import {
  layerControlStyle,
  layerSectionIconWell,
  layerSectionSurface,
} from "./sidebarLayerUi";

const INFRA_TYPES: InfraType[] = ["hub", "hospital"];

type SidebarInfraSectionProps = {
  isDark: boolean;
  filter: Set<InfraType>;
  counts: { hospital: number; hub: number };
  onToggleFilter: (t: InfraType) => void;
};

const ROW_LABEL: Record<InfraType, { en: string; uk: string }> = {
  hub: { en: "Hubs", uk: "Хаби" },
  hospital: { en: "Hospitals", uk: "Лікарні" },
};

function rowLabel(type: InfraType, language: "en" | "uk"): string {
  return ROW_LABEL[type][language];
}

function iconPillStyle(
  type: InfraType,
  active: boolean,
  isDark: boolean,
): CSSProperties {
  const muted = isDark ? "#71717a" : "#a1a1aa";
  if (!active) {
    return {
      color: muted,
      background: isDark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.03)",
    };
  }
  if (type === "hub") {
    return {
      color: isDark ? "#7dd3fc" : "#1d4ed8",
      background: isDark ? "rgba(56,189,248,0.18)" : "rgba(37,99,235,0.1)",
    };
  }
  return {
    color: isDark ? "#fda4af" : "#e11d48",
    background: isDark ? "rgba(244,63,94,0.16)" : "rgba(244,63,94,0.09)",
  };
}

function InfraRow({
  type,
  count,
  active,
  isDark,
  language,
  onClick,
}: {
  type: InfraType;
  count: number;
  active: boolean;
  isDark: boolean;
  language: "en" | "uk";
  onClick: () => void;
}) {
  const ink = isDark ? "#e4e4e7" : "#27272a";
  const muted = isDark ? "#71717a" : "#a1a1aa";

  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-2 rounded-lg px-2 py-[7px] text-left transition-[opacity,background,border-color,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:opacity-90"
      style={layerControlStyle(isDark, active ? "active" : "idle")}
    >
      <span
        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-[color,background] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
        style={iconPillStyle(type, active, isDark)}
      >
        <InfraSidebarIcon type={type} size={15} />
      </span>
      <span
        className="min-w-0 flex-1 truncate text-[11px] font-medium leading-none transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
        style={{ color: active ? ink : muted }}
      >
        {rowLabel(type, language)}
      </span>
      <span
        className="shrink-0 tabular-nums text-[11px] font-semibold leading-none"
        style={{ color: active ? ink : muted, opacity: active ? 0.85 : 0.55 }}
      >
        {count}
      </span>
    </button>
  );
}

export function SidebarInfraSection({
  isDark,
  filter,
  counts,
  onToggleFilter,
}: SidebarInfraSectionProps) {
  const { language } = useLanguage();
  const lang = language === "en" ? "en" : "uk";
  const muted = isDark ? "#71717a" : "#a1a1aa";
  const ink = isDark ? "#e4e4e7" : "#27272a";
  const anyOn = filter.size > 0;

  const totals = `${counts.hub} · ${counts.hospital}`;

  return (
    <div style={{ ...layerSectionSurface(isDark), padding: "10px 10px 10px" }}>
      <div className="mb-2 flex items-center gap-2 px-0.5">
        <span
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
          style={{
            ...layerSectionIconWell(isDark, anyOn),
            color: anyOn ? ink : muted,
          }}
          aria-hidden
        >
          <InfraSectionIcon size={14} />
        </span>
        <span
          className="min-w-0 flex-1 truncate text-[10px] font-bold uppercase tracking-[0.13em]"
          style={{ color: anyOn ? ink : muted }}
        >
          {language === "en" ? "Humanitarian sites" : "Гуманітарні точки"}
        </span>
        <span
          className="shrink-0 tabular-nums text-[12px] font-semibold leading-none"
          style={{ color: ink }}
        >
          {totals}
        </span>
      </div>

      <div className="flex flex-col gap-1">
        {INFRA_TYPES.map((t) => (
          <InfraRow
            key={t}
            type={t}
            count={counts[t]}
            active={filter.has(t)}
            isDark={isDark}
            language={lang}
            onClick={() => onToggleFilter(t)}
          />
        ))}
      </div>
    </div>
  );
}
