"use client";

import Image from "next/image";
import { useTheme } from "next-themes";
import { useEffect, useRef, useState } from "react";
import { useLanguage } from "./LanguageProvider";

export function LanguageToggle() {
  const { resolvedTheme } = useTheme();
  const { language, toggleLanguage } = useLanguage();
  const [hover, setHover] = useState(false);
  const [pressing, setPressing] = useState(false);
  const previousLanguageRef = useRef(language);
  const isDark = resolvedTheme === "dark";
  const isEnglish = language === "en";
  const switchingFromEnglish =
    previousLanguageRef.current === "en" && language === "uk";
  const switchingToEnglish =
    previousLanguageRef.current === "uk" && language === "en";
  const title = isEnglish ? "Switch to Ukrainian" : "Switch to English";
  const W = 68;
  const H = 34;
  const FLAG = 26;
  const PAD = 4;
  const textLeft = 8;
  const travel = W - FLAG - PAD * 2;

  useEffect(() => {
    if (!pressing) return;
    const timer = window.setTimeout(() => setPressing(false), 600);
    return () => window.clearTimeout(timer);
  }, [pressing]);

  useEffect(() => {
    previousLanguageRef.current = language;
  }, [language]);

  return (
    <button
      type="button"
      onClick={() => {
        setPressing(true);
        toggleLanguage();
      }}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      aria-label={isEnglish ? "Switch language to Ukrainian" : "Перемкнути мову на англійську"}
      title={title}
      className="relative cursor-pointer overflow-hidden rounded-full"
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
      }}
    >
      <span
        className="pointer-events-none absolute inset-0 rounded-full"
        style={{
          background: isDark
            ? "linear-gradient(180deg, rgba(255,255,255,0.05), rgba(255,255,255,0))"
            : "linear-gradient(180deg, rgba(255,255,255,0.55), rgba(255,255,255,0.08))",
        }}
      />
      <span
        className="pointer-events-none absolute top-1/2 rounded-full flex items-center justify-center overflow-hidden"
        style={{
          width: FLAG,
          height: FLAG,
          left: PAD,
          transform: `translate(${isEnglish ? travel : 0}px, -50%) scaleX(${pressing ? 1.12 : 1})`,
          transformOrigin: isEnglish ? "right center" : "left center",
          boxShadow: isDark
            ? "0 2px 8px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.7), inset 0 -1px 1px rgba(0,0,0,0.15)"
            : "0 2px 8px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.7), inset 0 -1px 1px rgba(0,0,0,0.08)",
          transition:
            "transform 0.6s cubic-bezier(0.22, 1, 0.36, 1), background 0.5s ease, box-shadow 0.5s ease",
          background: "transparent",
        }}
      >
        <span
          className="absolute inset-[2px] overflow-hidden rounded-full"
        >
          {isEnglish ? (
            <Image
              src="/images/flags/uk.webp"
              alt="UK flag"
              fill
              sizes="26px"
              className="object-cover"
            />
          ) : (
            <UaFlag />
          )}
        </span>
      </span>
      <span
        className="pointer-events-none absolute inset-y-0 left-0 right-0"
      >
        <span
          className="absolute pointer-events-none whitespace-nowrap text-[11px] font-black tracking-[0.08em]"
          style={{
            left: textLeft,
            top: "50%",
            transform: `translateY(-50%) scale(${isEnglish ? 1 : 1.18})`,
            opacity: isEnglish ? 0.96 : 0,
            transition:
              switchingFromEnglish
                ? "opacity 0s linear, transform 0.55s cubic-bezier(0.45, 0.05, 0.3, 1)"
                : isEnglish
                ? "opacity 0.18s linear, transform 0.55s cubic-bezier(0.45, 0.05, 0.3, 1)"
                : "opacity 0s linear, transform 0.55s cubic-bezier(0.45, 0.05, 0.3, 1)",
            color: isDark ? "#f4f4f5" : "#27272a",
            textShadow: isDark ? "0 1px 1px rgba(0,0,0,0.35)" : "none",
            lineHeight: 1,
          }}
        >
          ENG
        </span>
        <span
          className="absolute pointer-events-none whitespace-nowrap text-[11px] font-black tracking-[0.08em]"
          style={{
            right: textLeft,
            top: "50%",
            transform: `translateY(-50%) scale(${isEnglish ? 1.18 : 1})`,
            opacity: isEnglish ? 0 : 0.96,
            transition:
              switchingToEnglish
                ? "opacity 0s linear, transform 0.55s cubic-bezier(0.45, 0.05, 0.3, 1)"
                : switchingFromEnglish
                  ? "opacity 0.55s cubic-bezier(0.45, 0.05, 0.3, 1), transform 0.55s cubic-bezier(0.45, 0.05, 0.3, 1)"
                  : isEnglish
                ? "opacity 0.55s cubic-bezier(0.45, 0.05, 0.3, 1), transform 0.55s cubic-bezier(0.45, 0.05, 0.3, 1)"
                : "opacity 0s linear, transform 0.55s cubic-bezier(0.45, 0.05, 0.3, 1)",
            color: isDark ? "#f4f4f5" : "#27272a",
            textShadow: isDark ? "0 1px 1px rgba(0,0,0,0.35)" : "none",
            lineHeight: 1,
          }}
        >
          УКР
        </span>
      </span>
    </button>
  );
}

function UaFlag() {
  return (
    <svg viewBox="0 0 24 24" className="h-full w-full">
      <rect width="24" height="12" fill="#0057b7" />
      <rect y="12" width="24" height="12" fill="#ffd700" />
    </svg>
  );
}
