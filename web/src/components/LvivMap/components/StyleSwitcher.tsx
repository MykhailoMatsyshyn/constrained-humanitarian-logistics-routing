"use client";

import type { CSSProperties } from "react";
import { useLanguage } from "@/components/LanguageProvider";
import {
  CLASSIC_DARK,
  CLASSIC_LIGHT,
  COLOR_THEMES,
  LIGHT_PRESETS,
  STANDARD_STYLES,
  colorThemeLabel,
  lightPresetLabel,
  mapStyleLabelDef,
  type MapLang,
} from "../map-styles";
import type { ColorTheme, LightPreset, MapStyleDef } from "../types";

/* ── Shared sidebar tokens (neutral, minimal) ─────────────────────────── */

function sidebarTokens(isDark: boolean) {
  return {
    ink: isDark ? "#e4e4e7" : "#27272a",
    muted: isDark ? "#71717a" : "#a1a1aa",
    faint: isDark ? "#52525b" : "#d4d4d8",
    cardBg: isDark ? "rgba(255,255,255,0.04)" : "rgba(255,255,255,0.55)",
    cardBorder: isDark ? "rgba(255,255,255,0.09)" : "rgba(0,0,0,0.07)",
    chipBg: isDark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.04)",
    chipBorder: isDark ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.08)",
    activeBg: isDark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.07)",
    activeBorder: isDark ? "rgba(255,255,255,0.22)" : "rgba(0,0,0,0.14)",
    ring: isDark ? "rgba(255,255,255,0.35)" : "rgba(24,24,27,0.55)",
  };
}

function BlockTitle({
  isDark,
  children,
}: {
  isDark: boolean;
  children: React.ReactNode;
}) {
  const t = sidebarTokens(isDark);
  return (
    <p
      className="mb-2 text-[10px] font-semibold uppercase tracking-[0.12em]"
      style={{ color: t.muted }}
    >
      {children}
    </p>
  );
}

function StyleTile({
  s,
  label,
  active,
  isDark,
  onSelect,
}: {
  s: MapStyleDef;
  label: string;
  active: boolean;
  isDark: boolean;
  onSelect: (id: string) => void;
}) {
  const t = sidebarTokens(isDark);
  return (
    <button
      type="button"
      onClick={() => onSelect(s.id)}
      className="group flex min-w-0 flex-col gap-1.5 rounded-xl p-1.5 text-left cursor-pointer transition-[box-shadow,background] duration-200"
      style={{
        background: active ? t.activeBg : "transparent",
        boxShadow: active ? `0 0 0 1px ${t.activeBorder}` : "none",
      }}
    >
      <span
        className="block h-9 w-full rounded-lg border transition-transform duration-200 group-hover:scale-[1.02]"
        style={{
          background: s.preview,
          borderColor: isDark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.1)",
          boxShadow: active ? `0 0 0 2px ${t.ring}` : undefined,
        }}
      />
      <span
        className="truncate text-center text-[10px] font-medium leading-tight"
        style={{ color: active ? t.ink : t.muted }}
      >
        {label}
      </span>
    </button>
  );
}

function Chip({
  active,
  isDark,
  onClick,
  children,
}: {
  active: boolean;
  isDark: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  const t = sidebarTokens(isDark);
  return (
    <button
      type="button"
      onClick={onClick}
      className="min-w-0 flex-1 rounded-lg px-2 py-2 text-[10px] font-medium leading-tight cursor-pointer transition-colors duration-200"
      style={{
        background: active ? t.activeBg : t.chipBg,
        border: `1px solid ${active ? t.activeBorder : t.chipBorder}`,
        color: active ? t.ink : t.muted,
      }}
    >
      {children}
    </button>
  );
}

function StyleGrid({
  items,
  activeId,
  isDark,
  lang,
  onSelect,
}: {
  items: MapStyleDef[];
  activeId: string;
  isDark: boolean;
  lang: MapLang;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {items.map((s) => (
        <StyleTile
          key={s.id}
          s={s}
          label={mapStyleLabelDef(s, lang)}
          active={s.id === activeId}
          isDark={isDark}
          onSelect={onSelect}
        />
      ))}
    </div>
  );
}

/** Map style controls — inline in the left sidebar */
export function MapStyleSettings({
  activeId,
  isDark,
  isStandard,
  lightPreset,
  colorTheme,
  onSelectStyle,
  onSelectPreset,
  onSelectTheme,
}: {
  activeId: string;
  isDark: boolean;
  isStandard: boolean;
  lightPreset: LightPreset;
  colorTheme: ColorTheme;
  overlayStyle?: CSSProperties;
  onSelectStyle: (id: string) => void;
  onSelectPreset: (p: LightPreset) => void;
  onSelectTheme: (t: ColorTheme) => void;
}) {
  const { language } = useLanguage();
  const en = language === "en";
  const lang: MapLang = en ? "en" : "uk";
  const t = sidebarTokens(isDark);

  const cardStyle: CSSProperties = {
    borderRadius: 16,
    border: `1px solid ${t.cardBorder}`,
    background: t.cardBg,
    padding: 14,
  };

  return (
    <div className="flex flex-col gap-2 pt-1">
      <p
        className="px-1 text-[11px] font-bold uppercase tracking-[0.14em]"
        style={{ color: t.muted, opacity: 0.85 }}
      >
        {en ? "Map style" : "Стиль карти"}
      </p>

      <div style={cardStyle} className="flex flex-col gap-4">
        <section>
          <BlockTitle isDark={isDark}>
            {en ? "Standard" : "Стандарт"}
          </BlockTitle>
          <StyleGrid
            items={STANDARD_STYLES}
            activeId={activeId}
            isDark={isDark}
            lang={lang}
            onSelect={onSelectStyle}
          />
        </section>

        {isStandard && (
          <>
            <div
              className="h-px"
              style={{ background: t.chipBorder }}
              aria-hidden
            />
            <section>
              <BlockTitle isDark={isDark}>
                {en ? "Lighting" : "Освітлення"}
              </BlockTitle>
              <div className="grid grid-cols-2 gap-1.5">
                {LIGHT_PRESETS.map(({ id }) => (
                  <Chip
                    key={id}
                    active={lightPreset === id}
                    isDark={isDark}
                    onClick={() => onSelectPreset(id)}
                  >
                    {lightPresetLabel(id, lang)}
                  </Chip>
                ))}
              </div>
            </section>
            <section>
              <BlockTitle isDark={isDark}>
                {en ? "Color tint" : "Відтінок"}
              </BlockTitle>
              <div className="flex gap-1.5">
                {COLOR_THEMES.map(({ id }) => (
                  <Chip
                    key={id}
                    active={colorTheme === id}
                    isDark={isDark}
                    onClick={() => onSelectTheme(id)}
                  >
                    {colorThemeLabel(id, lang)}
                  </Chip>
                ))}
              </div>
            </section>
            <div
              className="h-px"
              style={{ background: t.chipBorder }}
              aria-hidden
            />
          </>
        )}

        <section>
          <BlockTitle isDark={isDark}>
            {en ? "Light" : "Світлі"}
          </BlockTitle>
          <StyleGrid
            items={CLASSIC_LIGHT}
            activeId={activeId}
            isDark={isDark}
            lang={lang}
            onSelect={onSelectStyle}
          />
        </section>

        <section>
          <BlockTitle isDark={isDark}>
            {en ? "Dark" : "Темні"}
          </BlockTitle>
          <StyleGrid
            items={CLASSIC_DARK}
            activeId={activeId}
            isDark={isDark}
            lang={lang}
            onSelect={onSelectStyle}
          />
        </section>
      </div>
    </div>
  );
}

export function Button3D({
  active,
  isDark,
  onClick,
  fullWidth = false,
}: {
  active: boolean;
  isDark: boolean;
  onClick: () => void;
  fullWidth?: boolean;
}) {
  const { language } = useLanguage();
  const en = language === "en";
  const t = sidebarTokens(isDark);

  if (!fullWidth) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl transition-opacity hover:opacity-90"
        style={{
          background: active ? t.activeBg : t.chipBg,
          border: `1px solid ${active ? t.activeBorder : t.chipBorder}`,
          color: active ? t.ink : t.muted,
        }}
        title={active ? (en ? "Disable 3D" : "Вимкнути 3D") : en ? "Enable 3D" : "Увімкнути 3D"}
      >
        <span className="text-[11px] font-bold tracking-tight">3D</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-10 w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-3 transition-colors duration-200"
      style={{
        background: active ? t.activeBg : t.chipBg,
        border: `1px solid ${active ? t.activeBorder : t.chipBorder}`,
        color: t.ink,
      }}
    >
      <span className="text-[12px] font-semibold tracking-tight">
        {en ? "3D perspective" : "3D перспектива"}
      </span>
      <span
        className="rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider"
        style={{
          background: active
            ? isDark
              ? "rgba(255,255,255,0.14)"
              : "rgba(0,0,0,0.08)"
            : "transparent",
          color: active ? t.ink : t.muted,
          border: `1px solid ${t.chipBorder}`,
        }}
      >
        {active ? (en ? "On" : "Вкл") : en ? "Off" : "Вимк"}
      </span>
    </button>
  );
}
