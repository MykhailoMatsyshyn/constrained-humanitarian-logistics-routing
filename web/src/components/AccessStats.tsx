"use client";

import { useMemo, type CSSProperties } from "react";
import Image from "next/image";
import { useLanguage } from "@/components/LanguageProvider";
import { layerSectionSurface } from "@/components/LvivMap/components/sidebarLayerUi";
import {
  computeRestrictionAccessStats,
  FIT_COLOR,
  fitCountsPassPct,
  type FitCounts,
  type FitStatus,
  type RoadRestrictionLike,
} from "@/lib/restrictionAccess";
import { formatAxleLoadTon, formatCompactTon } from "@/lib/vehicleDerived";

type AccessStatsProps = {
  restrictions: RoadRestrictionLike[];
  params: {
    height: number;
    width: number;
    mass: number;
    axle_load_t: number;
  };
  dark: boolean;
};

const DIM_META = {
  height: {
    icon: "/icons/restrictions/height.svg",
    en: "Height",
    uk: "Висота",
    unit: "m",
    format: (v: number) => v.toFixed(1),
  },
  width: {
    icon: "/icons/restrictions/width.svg",
    en: "Width",
    uk: "Ширина",
    unit: "m",
    format: (v: number) => v.toFixed(2),
  },
  mass: {
    icon: "/icons/restrictions/weight.svg",
    en: "Gross mass",
    uk: "Маса брутто",
    unit: "t",
    format: (v: number) => formatCompactTon(v),
  },
  axle: {
    icon: "/icons/restrictions/weight.svg",
    en: "Axle load",
    uk: "На вісь",
    unit: "t",
    format: (v: number) => formatAxleLoadTon(v),
  },
} as const;

function tileStyle(dark: boolean): CSSProperties {
  return {
    background: dark ? "rgba(255,255,255,0.05)" : "rgba(255,255,255,0.55)",
    border: dark
      ? "1px solid rgba(255,255,255,0.08)"
      : "1px solid rgba(0,0,0,0.06)",
  };
}

export function AccessStats({ restrictions, params, dark }: AccessStatsProps) {
  const { language } = useLanguage();
  const uk = language === "uk";

  const stats = useMemo(
    () => computeRestrictionAccessStats(restrictions, params),
    [restrictions, params],
  );

  const ink = dark ? "#fafafa" : "#18181b";
  const muted = dark ? "#a1a1aa" : "#71717a";
  const labelInk = dark ? "#e4e4e7" : "#3f3f46";
  const surface = layerSectionSurface(dark);
  const track = dark ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.08)";
  const chartInner = dark ? "#1c1c1f" : "#fafafa";

  const L = uk
    ? {
        title: "Дорожня доступність",
        empty: "Дані про обмеження ще не завантажено",
        total: "обмежень",
        passable: "можна проїхати",
        share: "частка",
        pass: "проїзд",
        tight: "на межі",
        tightTip: "запас по висоті/масі менше 10%",
        blocked: "заблоковано",
        byDim: "За параметрами ТЗ",
        noTags: "немає тегу в OSM",
        infra: "Інфраструктура",
        bridges: "Мости",
        tunnels: "Тунелі",
        limits: "з тегом",
      }
    : {
        title: "Road accessibility",
        empty: "Restriction data has not loaded yet",
        total: "restrictions",
        passable: "can pass",
        share: "share",
        pass: "pass",
        tight: "tight",
        tightTip: "under 10% clearance margin",
        blocked: "blocked",
        byDim: "By vehicle limits",
        noTags: "not tagged in OSM",
        infra: "Infrastructure",
        bridges: "Bridges",
        tunnels: "Tunnels",
        limits: "tagged",
      };

  if (stats.total === 0) {
    return (
      <div
        className="rounded-2xl px-4 py-8 flex flex-col items-center gap-2 text-center"
        style={surface}
      >
        <div
          className="h-10 w-10 rounded-full border border-dashed flex items-center justify-center"
          style={{
            borderColor: dark ? "rgba(255,255,255,0.2)" : "rgba(0,0,0,0.15)",
            color: muted,
          }}
        >
          —
        </div>
        <p
          className="text-[13px] font-medium max-w-[220px]"
          style={{ color: muted }}
        >
          {L.empty}
        </p>
      </div>
    );
  }

  const { overall } = stats;
  const passable = overall.ok + overall.warn;
  const passablePct = (passable / stats.total) * 100;

  const visibleDims = stats.dimensions.filter(
    (d) => d.key !== "axle" || d.withLimit > 0,
  );

  const barLabel = uk
    ? `${overall.ok} проїзд, ${overall.warn} на межі, ${overall.no} заблоковано з ${stats.total}`
    : `${overall.ok} pass, ${overall.warn} tight, ${overall.no} blocked of ${stats.total}`;

  return (
    <div className="flex flex-col gap-3 min-w-0">
      <div className="rounded-2xl p-4 flex flex-col gap-3.5" style={surface}>
        <div className="flex items-center justify-between gap-2">
          <h3
            className="text-[14px] font-semibold tracking-wide uppercase leading-tight"
            style={{ color: ink }}
          >
            {L.title}
          </h3>
          <span
            className="text-[12px] tabular-nums px-2.5 py-1 rounded-lg whitespace-nowrap shrink-0 font-mono"
            style={{
              color: ink,
              background: dark ? "rgba(255,255,255,0.1)" : "#ffffff",
              border: dark
                ? "1px solid rgba(255,255,255,0.18)"
                : "1px solid rgba(0,0,0,0.12)",
              boxShadow: dark ? "none" : "0 1px 2px rgba(0,0,0,0.04)",
            }}
          >
            <span className="font-bold">{stats.total}</span>
            <span className="font-medium ml-1" style={{ color: labelInk }}>
              {L.total}
            </span>
          </span>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0">
          <div className="flex flex-col gap-3 flex-1 min-w-0">
            <HeroSummary
              passable={passable}
              total={stats.total}
              ink={ink}
              muted={muted}
              label={L.passable}
            />

            <StatusSegmentBar
              total={stats.total}
              counts={overall}
              track={track}
              ariaLabel={barLabel}
            />

            <BreakdownLegend
              counts={overall}
              labels={L}
              ink={ink}
              labelInk={labelInk}
            />
          </div>

          <AccessDonutChart
            counts={overall}
            total={stats.total}
            passablePct={passablePct}
            centerHint={L.share}
            trackColor={track}
            innerFill={chartInner}
            ink={ink}
            muted={muted}
          />
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <p
          className="text-[13px] font-semibold tracking-widest uppercase px-0.5"
          style={{ color: labelInk }}
        >
          {L.byDim}
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {visibleDims.map((dim) => (
            <DimensionTile
              key={dim.key}
              dim={dim}
              uk={uk}
              dark={dark}
              ink={ink}
              muted={muted}
              labelInk={labelInk}
              track={track}
              labels={L}
            />
          ))}
        </div>
      </div>

      {(stats.bridges.total > 0 || stats.tunnels.total > 0) && (
        <div className="flex flex-col gap-2">
          <p
            className="text-[13px] font-semibold tracking-widest uppercase px-0.5"
            style={{ color: labelInk }}
          >
            {L.infra}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {stats.bridges.total > 0 && (
              <InfraTile
                label={L.bridges}
                icon="/icons/infra/bridge.svg"
                stat={stats.bridges}
                dark={dark}
                ink={ink}
                muted={muted}
                labelInk={labelInk}
                track={track}
                fitLabels={L}
              />
            )}
            {stats.tunnels.total > 0 && (
              <InfraTile
                label={L.tunnels}
                icon="/icons/infra/tunnel.svg"
                stat={stats.tunnels}
                dark={dark}
                ink={ink}
                muted={muted}
                labelInk={labelInk}
                track={track}
                fitLabels={L}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function StatusSegmentBar({
  total,
  counts,
  track,
  ariaLabel,
}: {
  total: number;
  counts: FitCounts;
  track: string;
  ariaLabel: string;
}) {
  const segments: { status: FitStatus; n: number }[] = [
    { status: "ok", n: counts.ok },
    { status: "warn", n: counts.warn },
    { status: "no", n: counts.no },
  ];

  return (
    <div
      className="flex h-3 w-full rounded-full overflow-hidden gap-px p-px"
      style={{ background: track }}
      role="img"
      aria-label={ariaLabel}
    >
      {segments.map(
        (seg) =>
          seg.n > 0 && (
            <div
              key={seg.status}
              className="h-full rounded-sm transition-[flex-grow] duration-300 min-w-[3px]"
              style={{
                flexGrow: seg.n,
                flexBasis: 0,
                background: FIT_COLOR[seg.status],
              }}
            />
          ),
      )}
    </div>
  );
}

function HeroSummary({
  passable,
  total,
  ink,
  muted,
  label,
}: {
  passable: number;
  total: number;
  ink: string;
  muted: string;
  label: string;
}) {
  return (
    <div className="min-w-0">
      <div className="flex items-baseline gap-1 tabular-nums leading-none">
        <span
          className="text-[40px] font-mono font-bold"
          style={{ color: ink }}
        >
          {passable}
        </span>
        <span
          className="text-[22px] font-mono font-semibold pb-0.5"
          style={{ color: muted }}
        >
          /{total}
        </span>
      </div>
      <p className="text-[14px] font-medium mt-1.5" style={{ color: muted }}>
        {label}
      </p>
    </div>
  );
}

/** Donut chart for pass / tight / blocked — flat colors, no gradients or shadows. */
function AccessDonutChart({
  counts,
  total,
  passablePct,
  centerHint,
  trackColor,
  innerFill,
  ink,
  muted,
}: {
  counts: FitCounts;
  total: number;
  passablePct: number;
  centerHint: string;
  trackColor: string;
  innerFill: string;
  ink: string;
  muted: string;
}) {
  const size = 116;
  const cx = size / 2;
  const cy = size / 2;
  const rO = 46;
  const rI = 34;

  const segments = (
    [
      { status: "ok" as const, n: counts.ok },
      { status: "warn" as const, n: counts.warn },
      { status: "no" as const, n: counts.no },
    ] satisfies { status: FitStatus; n: number }[]
  ).filter((s) => s.n > 0);

  let acc = 0;
  const arcs = segments.map((seg) => {
    const from = acc / total;
    acc += seg.n;
    const to = acc / total;
    return { color: FIT_COLOR[seg.status], from, to };
  });

  const donutPath = (from: number, to: number) => {
    if (to <= from) return "";
    const safeTo = to >= 1 ? 0.9999 : to;
    const a0 = from * Math.PI * 2 - Math.PI / 2;
    const a1 = safeTo * Math.PI * 2 - Math.PI / 2;
    const large = safeTo - from > 0.5 ? 1 : 0;
    const x0 = cx + Math.cos(a0) * rO;
    const y0 = cy + Math.sin(a0) * rO;
    const x1 = cx + Math.cos(a1) * rO;
    const y1 = cy + Math.sin(a1) * rO;
    const x2 = cx + Math.cos(a1) * rI;
    const y2 = cy + Math.sin(a1) * rI;
    const x3 = cx + Math.cos(a0) * rI;
    const y3 = cy + Math.sin(a0) * rI;
    return `M ${x0} ${y0} A ${rO} ${rO} 0 ${large} 1 ${x1} ${y1} L ${x2} ${y2} A ${rI} ${rI} 0 ${large} 0 ${x3} ${y3} Z`;
  };

  const passColor =
    passablePct >= 85
      ? FIT_COLOR.ok
      : passablePct >= 50
        ? FIT_COLOR.warn
        : FIT_COLOR.no;

  return (
    <div className="flex shrink-0 items-center justify-center self-center sm:self-auto mx-auto sm:mx-0">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="shrink-0"
        role="img"
        aria-hidden
      >
        <circle
          cx={cx}
          cy={cy}
          r={(rO + rI) / 2}
          fill="none"
          stroke={trackColor}
          strokeWidth={rO - rI}
        />
        {arcs.length === 1 ? (
          <>
            <circle cx={cx} cy={cy} r={rO} fill={arcs[0]!.color} />
            <circle cx={cx} cy={cy} r={rI} fill={innerFill} />
          </>
        ) : (
          <>
            {arcs.map((a, i) => (
              <path key={i} d={donutPath(a.from, a.to)} fill={a.color} />
            ))}
            <circle cx={cx} cy={cy} r={rI} fill={innerFill} />
          </>
        )}
        <text
          x={cx}
          y={cy - 2}
          textAnchor="middle"
          dominantBaseline="middle"
          fill={passColor}
          className="font-mono font-bold"
          fontSize="22"
        >
          {passablePct.toFixed(0)}%
        </text>
        <text
          x={cx}
          y={cy + 14}
          textAnchor="middle"
          dominantBaseline="middle"
          fill={muted}
          fontSize="9"
          className="uppercase tracking-wider font-medium"
        >
          {centerHint}
        </text>
      </svg>
    </div>
  );
}

function BreakdownLegend({
  counts,
  labels,
  ink,
  labelInk,
}: {
  counts: FitCounts;
  labels: {
    pass: string;
    tight: string;
    blocked: string;
    tightTip: string;
  };
  ink: string;
  labelInk: string;
}) {
  const items = (
    [
      { status: "ok" as const, n: counts.ok, label: labels.pass },
      {
        status: "warn" as const,
        n: counts.warn,
        label: labels.tight,
        title: labels.tightTip,
      },
      { status: "no" as const, n: counts.no, label: labels.blocked },
    ] satisfies {
      status: FitStatus;
      n: number;
      label: string;
      title?: string;
    }[]
  ).filter((item) => item.n > 0);

  return (
    <p className="text-[14px] leading-relaxed flex flex-wrap items-baseline gap-x-3 gap-y-2">
      {items.map((item, index) => (
        <span key={item.status} className="inline-flex items-baseline gap-2">
          {index > 0 && (
            <span
              className="text-[14px] opacity-40 select-none self-center"
              aria-hidden
            >
              ·
            </span>
          )}
          <span
            className="w-2 h-2 rounded-full shrink-0 self-center"
            style={{ background: FIT_COLOR[item.status] }}
          />
          <span
            className="font-mono text-[18px] font-bold tabular-nums leading-none"
            style={{ color: ink }}
            title={item.title}
          >
            {item.n}
          </span>
          <span
            className="text-[14px] font-semibold leading-none"
            style={{ color: labelInk }}
          >
            {item.label}
          </span>
        </span>
      ))}
    </p>
  );
}

function DimensionTile({
  dim,
  uk,
  dark,
  ink,
  muted,
  labelInk,
  track,
  labels,
}: {
  dim: ReturnType<typeof computeRestrictionAccessStats>["dimensions"][number];
  uk: boolean;
  dark: boolean;
  ink: string;
  muted: string;
  labelInk: string;
  track: string;
  labels: {
    limits: string;
    noTags: string;
    pass: string;
    tight: string;
    blocked: string;
    tightTip: string;
  };
}) {
  const meta = DIM_META[dim.key];
  const dimLabel = uk ? meta.uk : meta.en;
  const { fits, withLimit } = dim;
  const passPct = fitCountsPassPct(fits, withLimit);
  const statusColor =
    withLimit === 0
      ? muted
      : fits.no > 0
        ? FIT_COLOR.no
        : fits.warn > 0
          ? FIT_COLOR.warn
          : FIT_COLOR.ok;

  return (
    <div
      className="rounded-xl px-3 py-2.5 flex flex-col gap-2 min-w-0"
      style={tileStyle(dark)}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <div
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
          style={{
            background: dark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.04)",
          }}
        >
          <Image
            src={meta.icon}
            alt=""
            width={18}
            height={18}
            className={dark ? "brightness-0 invert opacity-90" : "opacity-80"}
          />
        </div>
        <div className="flex-1 min-w-0">
          <p
            className="text-[13px] font-semibold truncate leading-tight"
            style={{ color: labelInk }}
          >
            {dimLabel}
          </p>
          <p
            className="text-[20px] font-mono font-bold tabular-nums leading-tight mt-0.5"
            style={{ color: ink }}
          >
            {meta.format(dim.vehicleValue)}
            <span
              className="text-[15px] font-semibold ml-0.5"
              style={{ color: labelInk }}
            >
              {meta.unit}
            </span>
          </p>
        </div>
        {withLimit > 0 && (
          <span
            className="text-[15px] font-mono font-bold tabular-nums shrink-0"
            style={{ color: statusColor }}
          >
            {passPct.toFixed(0)}%
          </span>
        )}
      </div>

      {withLimit === 0 ? (
        <p className="text-[11px] leading-snug" style={{ color: muted }}>
          {labels.noTags}
        </p>
      ) : (
        <>
          <StatusSegmentBar
            total={withLimit}
            counts={fits}
            track={track}
            ariaLabel={`${dimLabel}: ${fits.ok} ${labels.pass}, ${fits.warn} ${labels.tight}, ${fits.no} ${labels.blocked}`}
          />
          <div className="flex flex-wrap gap-1">
            <MiniStat n={fits.ok} label={labels.pass} color={FIT_COLOR.ok} />
            {fits.warn > 0 && (
              <MiniStat
                n={fits.warn}
                label={labels.tight}
                color={FIT_COLOR.warn}
                title={labels.tightTip}
              />
            )}
            {fits.no > 0 && (
              <MiniStat
                n={fits.no}
                label={labels.blocked}
                color={FIT_COLOR.no}
              />
            )}
            <span
              className="text-[13px] font-semibold tabular-nums self-center ml-auto"
              style={{ color: labelInk }}
            >
              {withLimit} {labels.limits}
            </span>
          </div>
        </>
      )}
    </div>
  );
}

function MiniStat({
  n,
  label,
  color,
  title,
}: {
  n: number;
  label: string;
  color: string;
  title?: string;
}) {
  return (
    <span
      title={title}
      className="inline-flex items-baseline gap-1.5 text-[13px] tabular-nums"
    >
      <span className="font-mono font-bold" style={{ color }}>
        {n}
      </span>
      <span className="font-semibold" style={{ color }}>
        {label}
      </span>
    </span>
  );
}

function InfraTile({
  label,
  icon,
  stat,
  dark,
  ink,
  muted,
  labelInk,
  track,
  fitLabels,
}: {
  label: string;
  icon: string;
  stat: { total: number; fits: FitCounts };
  dark: boolean;
  ink: string;
  muted: string;
  labelInk: string;
  track: string;
  fitLabels: {
    pass: string;
    tight: string;
    blocked: string;
    tightTip: string;
  };
}) {
  const color =
    stat.fits.no > 0
      ? FIT_COLOR.no
      : stat.fits.warn > 0
        ? FIT_COLOR.warn
        : FIT_COLOR.ok;

  return (
    <div
      className="rounded-xl px-3 py-2.5 flex flex-col gap-2"
      style={tileStyle(dark)}
    >
      <div className="flex items-center gap-2.5">
        <div
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
          style={{
            background: dark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.04)",
          }}
        >
          <Image
            src={icon}
            alt=""
            width={20}
            height={20}
            className={dark ? "brightness-0 invert opacity-85" : "opacity-75"}
          />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[13px] font-semibold" style={{ color: labelInk }}>
            {label}
          </p>
          <p
            className="text-[17px] font-mono font-bold tabular-nums mt-0.5"
            style={{ color: ink }}
          >
            {stat.fits.ok}
            <span
              className="text-[12px] font-semibold"
              style={{ color: muted }}
            >
              {" "}
              / {stat.total}
            </span>
            <span className="text-[12px] font-medium ml-1.5" style={{ color }}>
              {fitLabels.pass}
            </span>
          </p>
        </div>
      </div>
      <StatusSegmentBar
        total={stat.total}
        counts={stat.fits}
        track={track}
        ariaLabel={`${label}: ${stat.fits.ok} ${fitLabels.pass}`}
      />
      <div className="flex flex-wrap gap-x-2 gap-y-0.5">
        <MiniStat
          n={stat.fits.ok}
          label={fitLabels.pass}
          color={FIT_COLOR.ok}
        />
        {stat.fits.warn > 0 && (
          <MiniStat
            n={stat.fits.warn}
            label={fitLabels.tight}
            color={FIT_COLOR.warn}
            title={fitLabels.tightTip}
          />
        )}
        {stat.fits.no > 0 && (
          <MiniStat
            n={stat.fits.no}
            label={fitLabels.blocked}
            color={FIT_COLOR.no}
          />
        )}
      </div>
    </div>
  );
}
