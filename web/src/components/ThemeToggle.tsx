"use client";

import { useTheme } from "next-themes";
import { useEffect, useState } from "react";

interface Props {
  chipStyle?: React.CSSProperties;
}

export function ThemeToggle({ chipStyle }: Props) {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [hover, setHover] = useState(false);
  const [pressing, setPressing] = useState(false);

  useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  const isDark = resolvedTheme === "dark";

  const W = 68;
  const H = 34;
  const KNOB = 26;
  const PAD = (H - KNOB) / 2;
  const TRAVEL = W - KNOB - PAD * 2;

  const handleClick = () => {
    setPressing(true);
    setTheme(isDark ? "light" : "dark");
    setTimeout(() => setPressing(false), 600);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      aria-label="Toggle theme"
      title={isDark ? "Switch to light" : "Switch to dark"}
      className="relative rounded-full cursor-pointer active:scale-[0.97] transition-transform duration-150"
      style={{
        width: W,
        height: H,
        background: isDark
          ? "linear-gradient(180deg, rgba(39,39,42,0.92) 0%, rgba(24,24,27,0.85) 100%)"
          : "linear-gradient(180deg, rgba(255,255,255,0.7) 0%, rgba(255,255,255,0.5) 100%)",
        border: isDark
          ? `1px solid rgba(255,255,255,${hover ? 0.22 : 0.16})`
          : `1px solid rgba(0,0,0,${hover ? 0.12 : 0.09})`,
        backdropFilter: "blur(20px) saturate(1.5)",
        WebkitBackdropFilter: "blur(20px) saturate(1.5)",
        boxShadow: isDark
          ? "inset 0 1px 0 rgba(255,255,255,0.08), inset 0 -1px 0 rgba(0,0,0,0.35), 0 4px 14px rgba(0,0,0,0.45)"
          : "inset 0 1px 0 rgba(255,255,255,0.85), 0 4px 14px rgba(0,0,0,0.08)",
        ...chipStyle,
      }}
    >
      {/* Track hint icons — larger and closer to center */}
      <span
        className="absolute pointer-events-none"
        style={{
          left: PAD + 11,
          top: "50%",
          transform: "translateY(-50%) scale(1.3)",
          opacity: isDark ? 0.62 : 0.2,
          transition:
            "opacity 0.55s cubic-bezier(0.45, 0.05, 0.3, 1), transform 0.55s cubic-bezier(0.45, 0.05, 0.3, 1)",
          color: "#d4d4d8",
        }}
      >
        <SunIcon size={12} />
      </span>
      <span
        className="absolute pointer-events-none"
        style={{
          right: PAD + 11,
          top: "50%",
          transform: "translateY(-50%) scale(1.3)",
          opacity: isDark ? 0.2 : 0.62,
          transition:
            "opacity 0.55s cubic-bezier(0.45, 0.05, 0.3, 1), transform 0.55s cubic-bezier(0.45, 0.05, 0.3, 1)",
          color: "#52525b",
        }}
      >
        <MoonIcon size={12} />
      </span>

      {/* Knob */}
      <span
        className="absolute top-1/2 rounded-full flex items-center justify-center overflow-hidden"
        style={{
          width: KNOB,
          height: KNOB,
          left: PAD,
          transform: `translate(${isDark ? TRAVEL : 0}px, -50%) scaleX(${pressing ? 1.12 : 1})`,
          transformOrigin: isDark ? "right center" : "left center",
          transition:
            "transform 0.6s cubic-bezier(0.22, 1, 0.36, 1), background 0.5s ease, box-shadow 0.5s ease",
          background: isDark
            ? "linear-gradient(180deg, #fafafa 0%, #d4d4d8 100%)"
            : "linear-gradient(180deg, #27272a 0%, #09090b 100%)",
          color: isDark ? "#18181b" : "#fafafa",
          boxShadow: isDark
            ? "0 2px 8px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.7), inset 0 -1px 1px rgba(0,0,0,0.15)"
            : "0 2px 8px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.15), inset 0 -1px 1px rgba(0,0,0,0.4)",
        }}
      >
        {/* Sun/moon icon — smooth crossfade + soft rotate/scale */}
        <span
          className="absolute"
          style={{
            transform: `scale(${isDark ? 0.78 : 1}) rotate(${isDark ? -20 : 0}deg)`,
            opacity: isDark ? 0 : 1,
            transition:
              "transform 0.38s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.28s cubic-bezier(0.4, 0, 0.2, 1)",
          }}
        >
          <SunIcon size={14} />
        </span>
        <span
          className="absolute"
          style={{
            transform: `scale(${isDark ? 1 : 0.78}) rotate(${isDark ? 0 : 20}deg)`,
            opacity: isDark ? 1 : 0,
            transition:
              "transform 0.38s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.28s cubic-bezier(0.4, 0, 0.2, 1)",
          }}
        >
          <MoonIcon size={14} />
        </span>
      </span>
    </button>
  );
}

function SunIcon({ size = 12 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2" />
      <path d="M12 20v2" />
      <path d="m4.93 4.93 1.41 1.41" />
      <path d="m17.66 17.66 1.41 1.41" />
      <path d="M2 12h2" />
      <path d="M20 12h2" />
      <path d="m6.34 17.66-1.41 1.41" />
      <path d="m19.07 4.93-1.41 1.41" />
    </svg>
  );
}

function MoonIcon({ size = 12 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </svg>
  );
}
