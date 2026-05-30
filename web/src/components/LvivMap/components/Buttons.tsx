"use client";

import { useLanguage } from "@/components/LanguageProvider";
import { HeightLimitSign } from "./HeightLimitSign";
import { layerControlStyle } from "./sidebarLayerUi";
import { WidthIcon } from "./WidthLimitWay";

function layerStyle(
  isDark: boolean,
  active: boolean,
  disabled = false,
): React.CSSProperties {
  return layerControlStyle(
    isDark,
    disabled ? "disabled" : active ? "active" : "idle",
  );
}

/** Horizontal row button (default) */
const FULL_BTN_CLASS =
  "h-9 px-3 rounded-xl flex items-center gap-1.5 text-sm font-medium hover:opacity-80 transition-all";

/**
 * Tile button — icon on top, label below.
 * Used in compact grid groups inside the sidebar layer panel.
 */
const COMPACT_BTN_CLASS =
  "h-[72px] w-full min-w-0 rounded-2xl flex flex-col items-center justify-center gap-1.5 px-1 py-2.5 text-[11px] font-semibold leading-tight hover:opacity-80 transition-all";

export function ButtonRoadPriority({
  active,
  isDark,
  onClick,
  compact = false,
}: {
  active: boolean;
  isDark: boolean;
  onClick: () => void;
  compact?: boolean;
}) {
  const { language } = useLanguage();
  const style = layerStyle(isDark, active);
  return (
    <button
      onClick={onClick}
      className={compact ? COMPACT_BTN_CLASS : FULL_BTN_CLASS}
      style={style}
      title={
        active
          ? language === "en"
            ? "Hide road types"
            : "Сховати типи доріг"
          : language === "en"
            ? "Show road types"
            : "Показати типи доріг"
      }
    >
      <svg
        width={compact ? 20 : 13}
        height={compact ? 20 : 13}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="shrink-0"
        style={{ opacity: active ? 1 : 0.65 }}
      >
        <path d="M3 7h18M3 12h18M3 17h18" />
      </svg>
      <span className={compact ? "w-full text-center truncate" : "truncate"}>
        {language === "en" ? "Road types" : "Типи доріг"}
      </span>
    </button>
  );
}

export function ButtonWeightWays({
  active,
  isDark,
  count,
  onClick,
  compact = false,
}: {
  active: boolean;
  isDark: boolean;
  count: number;
  onClick: () => void;
  compact?: boolean;
}) {
  const { language } = useLanguage();
  const style = layerStyle(isDark, active);
  return (
    <button
      onClick={onClick}
      className={compact ? COMPACT_BTN_CLASS : FULL_BTN_CLASS}
      style={style}
      title={
        active
          ? language === "en"
            ? "Hide weight restrictions"
            : "Сховати обмеження по масі"
          : language === "en"
            ? "Show weight restrictions"
            : "Показати обмеження по масі"
      }
    >
      {compact ? (
        <img
          src="/icons/restrictions/weight.svg"
          alt=""
          aria-hidden
          width={28}
          height={28}
          style={{
            objectFit: "contain",
            opacity: active ? 1 : 0.55,
            filter: isDark ? "invert(1)" : "none",
          }}
        />
      ) : (
        <svg
          width={14}
          height={14}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="shrink-0"
          style={{ opacity: active ? 1 : 0.65 }}
        >
          <path d="M6 6h12l-1.5 14H7.5L6 6z" />
          <path d="M9 6V4a3 3 0 0 1 6 0v2" />
        </svg>
      )}
      <span className={compact ? "w-full text-center truncate" : "truncate"}>
        {language === "en" ? "Weight" : "Маса"}
      </span>
      {!compact && count > 0 && (
        <span className="tabular-nums opacity-70 shrink-0">{count}</span>
      )}
    </button>
  );
}

export function ButtonWidthLimit({
  active,
  isDark,
  count,
  onClick,
  compact = false,
}: {
  active: boolean;
  isDark: boolean;
  count: number;
  onClick: () => void;
  compact?: boolean;
}) {
  const { language } = useLanguage();
  const style = layerStyle(isDark, active);
  return (
    <button
      onClick={onClick}
      className={compact ? COMPACT_BTN_CLASS : FULL_BTN_CLASS}
      style={style}
      title={
        active
          ? language === "en"
            ? "Hide width limits"
            : "Сховати обмеження по ширині"
          : language === "en"
            ? "Show width limits"
            : "Показати обмеження по ширині"
      }
    >
      {compact ? (
        <img
          src="/icons/restrictions/width.svg"
          alt=""
          aria-hidden
          width={28}
          height={28}
          style={{
            objectFit: "contain",
            opacity: active ? 1 : 0.55,
            filter: isDark ? "invert(1)" : "none",
          }}
        />
      ) : (
        <span className="shrink-0" style={{ lineHeight: 0, opacity: active ? 1 : 0.65 }}>
          <WidthIcon
            height={9}
            inverted={isDark}
            className=""
          />
        </span>
      )}
      <span className={compact ? "w-full text-center truncate" : "truncate"}>
        {language === "en" ? "Width" : "Ширина"}
      </span>
      {!compact && count > 0 && (
        <span className="tabular-nums opacity-70 shrink-0">{count}</span>
      )}
    </button>
  );
}

/** Turn geometry for the selected vehicle (R_min vs R_needed from turn graph data). */
export function ButtonTurningHazards({
  active,
  isDark,
  count,
  onClick,
  hasData,
  vehicleReady = true,
  loading = false,
  temporarilyOff = false,
  compact = false,
  label,
}: {
  active: boolean;
  isDark: boolean;
  count: number;
  onClick: () => void;
  hasData: boolean;
  /** When false, user must pick a non-car vehicle from the header catalog or garage. */
  vehicleReady?: boolean;
  loading?: boolean;
  /** Temporarily disable the control (e.g. while the layer is unfinished). */
  temporarilyOff?: boolean;
  compact?: boolean;
  /** Override the visible label (e.g. show as "Length" inside compact group). */
  label?: string;
}) {
  const { language } = useLanguage();
  const blocked = temporarilyOff || !hasData || !vehicleReady;
  const style = layerStyle(isDark, active, blocked);
  const baseClass = compact ? COMPACT_BTN_CLASS : FULL_BTN_CLASS;
  const visibleLabel =
    label ?? (language === "en" ? "Turn fit" : "Поворот (ТЗ)");
  return (
    <button
      type="button"
      disabled={blocked || loading}
      onClick={!blocked && !loading ? onClick : undefined}
      className={`${baseClass} disabled:hover:opacity-100`}
      style={style}
      title={
        temporarilyOff
          ? language === "en"
            ? "Temporarily disabled — turn geometry on the map is not ready."
            : "Тимчасово вимкнено — шар геометрії поворотів на карті ще не готовий."
          : !hasData
            ? language === "en"
              ? "Turn geometry layer unavailable"
              : "Шар геометрії поворотів недоступний"
            : !vehicleReady
              ? language === "en"
                ? "In Add vehicle, switch from car (P) to truck or bus — cars almost never fail turn geometry (R_min ≈ 6 m)."
                : "У вікні «Додати ТЗ» оберіть не легковик (SU, автобус, сочлененик…) — для «P» геометричних обмежень повороту майже не видно."
              : language === "en"
                ? "Orange dots: turns the selected vehicle cannot fit (turn_data.pkl, R_min > R_needed). Choose truck/bus to see more."
                : "Помаранчеві точки: повороти, де обране ТЗ не вміщається (turn_data.pkl, R_min > R_needed). Для вантажівки/автобуса точок більше."
      }
    >
      {compact ? (
        loading ? (
          <span
            className="w-5 h-5 rounded-full border-2 border-current border-t-transparent animate-spin shrink-0"
            style={{ opacity: 0.7 }}
          />
        ) : (
          <img
            src="/icons/restrictions/length.svg"
            alt=""
            aria-hidden
            width={32}
            height={28}
            style={{
              objectFit: "contain",
              opacity: blocked ? 0.3 : active ? 1 : 0.55,
              filter: isDark ? "invert(1)" : "none",
            }}
          />
        )
      ) : (
        <span className="shrink-0" style={{ lineHeight: 0 }}>
          <svg
            width={15}
            height={15}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ opacity: blocked ? 0.4 : active ? 1 : 0.65 }}
            aria-hidden
          >
            <path d="M4 19c3-5 5-7 8-7h4" />
            <path d="M16 8v4h-4" />
            <path d="M4 5c2.5 3 4 4.5 5.5 5" />
          </svg>
        </span>
      )}
      <span className={compact ? "w-full text-center truncate" : "truncate"}>
        {loading && compact ? "…" : visibleLabel}
      </span>
      {!compact && (loading ? (
        <span className="tabular-nums opacity-60 text-xs shrink-0">…</span>
      ) : (
        count > 0 && (
          <span className="tabular-nums opacity-70 shrink-0">{count}</span>
        )
      ))}
    </button>
  );
}

export function ButtonTurnRestrictions({
  active,
  isDark,
  count,
  onClick,
  hasData,
}: {
  active: boolean;
  isDark: boolean;
  count: number;
  onClick: () => void;
  hasData: boolean;
}) {
  const { language } = useLanguage();
  const style = layerStyle(isDark, active, !hasData);

  return (
    <button
      type="button"
      disabled={!hasData}
      onClick={hasData ? onClick : undefined}
      className="h-9 px-3 rounded-xl flex items-center gap-1.5 text-sm font-medium transition-all hover:opacity-80 disabled:hover:opacity-100"
      style={style}
      title={
        !hasData
          ? language === "en"
            ? "PDR turn rules layer unavailable"
            : "Шар заборонених поворотів (ПДР) недоступний"
          : language === "en"
            ? "Turns blocked by rules (PDR), from turn graph"
            : "Повороти, заборонені правилами (ПДР), з графа поворотів"
      }
    >
      <span>⛔</span>
      <span>{language === "en" ? "PDR turns" : "Повороти ПДР"}</span>
      {count > 0 && <span className="tabular-nums opacity-70">{count}</span>}
    </button>
  );
}

export function ButtonTrafficSignals({
  active,
  isDark,
  count,
  loading,
  onClick,
  compact = false,
}: {
  active: boolean;
  isDark: boolean;
  count: number;
  loading: boolean;
  onClick: () => void;
  compact?: boolean;
}) {
  const { language } = useLanguage();
  const style = layerStyle(isDark, active);

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      className={`${compact ? COMPACT_BTN_CLASS : FULL_BTN_CLASS} disabled:opacity-70 disabled:hover:opacity-100`}
      style={style}
      title={
        loading
          ? language === "en"
            ? "Loading traffic lights from OpenStreetMap..."
            : "Завантаження світлофорів з OpenStreetMap..."
          : active
            ? language === "en"
              ? "Hide traffic lights"
              : "Сховати світлофори"
            : language === "en"
              ? "Show traffic lights"
              : "Показати світлофори"
      }
    >
      {loading ? (
        <span
          className="shrink-0 w-4 h-4 rounded-full border-2 border-current border-t-transparent animate-spin"
          style={{ opacity: 0.7 }}
        />
      ) : (
        <svg
          width={compact ? 20 : 14}
          height={compact ? 20 : 14}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="shrink-0"
          style={{ opacity: active ? 1 : 0.65 }}
        >
          <rect x="8" y="2" width="8" height="20" rx="2" />
          <circle cx="12" cy="7" r="1.5" fill="currentColor" stroke="none" />
          <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
          <circle cx="12" cy="17" r="1.5" fill="currentColor" stroke="none" />
        </svg>
      )}
      <span className={compact ? "w-full text-center truncate" : "truncate"}>
        {language === "en" ? "Signals" : "Світлофори"}
      </span>
      {!compact && count > 0 && (
        <span className="tabular-nums opacity-70 shrink-0">{count}</span>
      )}
    </button>
  );
}

export function ButtonHeightLimit({
  active,
  isDark,
  count,
  onClick,
  compact = false,
}: {
  active: boolean;
  isDark: boolean;
  count: number;
  onClick: () => void;
  compact?: boolean;
}) {
  const { language } = useLanguage();
  const style = layerStyle(isDark, active);
  return (
    <button
      onClick={onClick}
      className={compact ? COMPACT_BTN_CLASS : FULL_BTN_CLASS}
      style={style}
      title={
        active
          ? language === "en"
            ? "Hide height limits"
            : "Сховати обмеження по висоті"
          : language === "en"
            ? "Show height limits"
            : "Показати обмеження по висоті"
      }
    >
      {compact ? (
        <img
          src="/icons/restrictions/height.svg"
          alt=""
          aria-hidden
          width={28}
          height={28}
          style={{
            objectFit: "contain",
            opacity: active ? 1 : 0.55,
            filter: isDark ? "invert(1)" : "none",
          }}
        />
      ) : (
        <span
          className="shrink-0"
          style={{ lineHeight: 0, opacity: active ? 1 : 0.65 }}
        >
          <HeightLimitSign
            meters={3.2}
            size={20}
            decimal={language === "en" ? "." : ","}
            unitChar={language === "en" ? "m" : "м"}
          />
        </span>
      )}
      <span className={compact ? "w-full text-center truncate" : "truncate"}>
        {language === "en" ? "Height" : "Висота"}
      </span>
      {!compact && count > 0 && (
        <span className="tabular-nums opacity-70 shrink-0">{count}</span>
      )}
    </button>
  );
}
