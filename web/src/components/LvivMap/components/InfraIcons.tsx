import type { InfraType } from "../types";

const STROKE = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.65,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

/** Symmetric heart icon (viewBox 0 0 24 24). */
export const HUB_HEART_PATH =
  "M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z";

/** Teardrop map pin — classic symmetric marker shape. */
export const HUB_PIN_PATH =
  "M20 2.5C12.4 2.5 6.5 8.1 6.5 15.2C6.5 22.5 20 43 20 43C20 43 33.5 22.5 33.5 15.2C33.5 8.1 27.6 2.5 20 2.5Z";

/** Heart inside the pin head (viewBox 0 0 40 48). */
export function HubPinHeartGlyph({ fill = "#ffffff" }: { fill?: string }) {
  return (
    <g
      transform="translate(20, 13.4) scale(0.64) translate(-12, -10.2)"
      aria-hidden
    >
      <path d={HUB_HEART_PATH} fill={fill} />
    </g>
  );
}

/** Humanitarian hub — heart marker. */
export function IconAidHub({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <path d={HUB_HEART_PATH} fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Hospital — building silhouette with cross on the façade. */
export function IconHospital({ size = 16 }: { size?: number }) {
  return (
    <svg {...STROKE} width={size} height={size} aria-hidden>
      <path d="M4.5 20V11.8L12 7l7.5 4.8V20" />
      <path d="M9.2 20v-4.8h5.6V20" />
      <path d="M10.4 13.6h3.2v2.8h-3.2z" />
      <circle cx="12" cy="8.4" r="2.1" />
      <path d="M12 6.9v3M10.5 8.4h3" />
    </svg>
  );
}

export function InfraSidebarIcon({
  type,
  size = 16,
}: {
  type: InfraType;
  size?: number;
}) {
  return type === "hub" ? (
    <IconAidHub size={size} />
  ) : (
    <IconHospital size={size} />
  );
}

/** Aid section — bell / assistance location marker. */
export function InfraSectionIcon({ size = 16 }: { size?: number }) {
  return (
    <svg {...STROKE} width={size} height={size} aria-hidden>
      <path d="M12 4c-2.8 0-4.8 1.7-4.8 4 0 1.7.9 2.7 1.9 3.6.8.7 1.6 1.4 1.9 2.6h3.8c.3-1.2 1.1-1.9 1.9-2.6 1-0.9 1.9-1.9 1.9-3.6 0-2.3-2-4-4.8-4z" />
      <path d="M10 18.8h4" />
      <path d="M10.8 21h2.4" />
    </svg>
  );
}

export function InfraMapGlyph({
  type,
  size,
}: {
  type: InfraType;
  size: number;
}) {
  const s = Math.round(size * 0.56);
  if (type === "hub") {
    return (
      <svg width={s} height={s} viewBox="0 0 24 24" aria-hidden>
        <path d={HUB_HEART_PATH} fill="#fff" />
      </svg>
    );
  }
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" aria-hidden>
      <path d="M4.5 20V11.8L12 7l7.5 4.8V20" fill="rgba(255,255,255,0.25)" />
      <path
        d="M9.2 20v-4.8h5.6V20M10.4 13.6h3.2v2.8h-3.2z"
        fill="rgba(255,255,255,0.4)"
      />
      <circle cx="12" cy="8.4" r="2.35" fill="#fff" />
      <path
        d="M12 6.85v3.1M10.45 8.4h3.1"
        stroke="#c0392b"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}
