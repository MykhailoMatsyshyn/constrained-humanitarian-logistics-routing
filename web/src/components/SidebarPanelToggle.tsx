"use client";

import { type CSSProperties, type ReactNode } from "react";

export const SIDEBAR_TAB_WIDTH = 36;
export const SIDEBAR_EDGE_INSET = 12;
export const SIDEBAR_TAB_GAP = 6;
/** Max panel width (left & right map sidebars). */
export const SIDEBAR_PANEL_MAX_PX = 360;
export const SIDEBAR_PANEL_WIDTH = `min(${SIDEBAR_PANEL_MAX_PX}px, calc(100vw - 24px))`;

/** top-3 (12) + header 72 + gap bottom-3 (12) */
export const SIDEBAR_TOP = 96;

export const SIDEBAR_MOTION_MS = 680;
export const SIDEBAR_MOTION_EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

const SLIDE_MS = SIDEBAR_MOTION_MS;
const SLIDE_EASE = SIDEBAR_MOTION_EASE;

/** Sidebar occupied width from the screen edge */
export function sidebarInset(open: boolean): string {
  if (!open) return `${SIDEBAR_TAB_WIDTH}px`;
  return `calc(${SIDEBAR_EDGE_INSET}px + ${SIDEBAR_PANEL_WIDTH} + ${SIDEBAR_TAB_GAP}px + ${SIDEBAR_TAB_WIDTH}px)`;
}

/** Corridor offset for floating catalogs — same gap as between tab and panel */
export function corridorInset(open: boolean): string {
  return `calc(${sidebarInset(open)} + ${SIDEBAR_TAB_GAP}px)`;
}

/** `right` offset for saved-routes / vehicle catalog floats (left of collapse tab) */
export function floatingCatalogRight(panelOpen: boolean): string {
  return corridorInset(panelOpen);
}

export function corridorBetweenSidebarsStyle(
  leftOpen: boolean,
  rightOpen: boolean,
): CSSProperties {
  return {
    top: SIDEBAR_TOP,
    bottom: SIDEBAR_EDGE_INSET,
    left: corridorInset(leftOpen),
    right: corridorInset(rightOpen),
    transition: `left ${SIDEBAR_MOTION_MS}ms ${SIDEBAR_MOTION_EASE}, right ${SIDEBAR_MOTION_MS}ms ${SIDEBAR_MOTION_EASE}`,
  };
}

type SidebarSide = "left" | "right";

function panelToggleLabel(
  language: "en" | "uk",
  open: boolean,
  side: SidebarSide,
): string {
  const place =
    side === "right"
      ? language === "en"
        ? "right panel"
        : "праву панель"
      : language === "en"
        ? "left panel"
        : "ліву панель";
  if (open) {
    return language === "en" ? `Collapse ${place}` : `Згорнути ${place}`;
  }
  return language === "en" ? `Expand ${place}` : `Розгорнути ${place}`;
}

function SidebarChevronIcon({ stroke }: { stroke: string }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke={stroke}
      strokeWidth="2.35"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M9 6l6 6-6 6" />
    </svg>
  );
}

/** Sidebar + edge tab — slide and scale transition */
export function MapControlSidebar({
  side = "right",
  panelOpen,
  onTogglePanel,
  isDark,
  language,
  overlayStyle,
  children,
}: {
  side?: SidebarSide;
  panelOpen: boolean;
  onTogglePanel?: () => void;
  isDark: boolean;
  language: "en" | "uk";
  overlayStyle: CSSProperties;
  children: ReactNode;
}) {
  const isRight = side === "right";
  const hasTab = Boolean(onTogglePanel);
  const ink = isDark ? "#e4e4e7" : "#3f3f46";
  const edgeInset = panelOpen ? 12 : 0;

  const slideTransform =
    !hasTab || panelOpen
      ? "translateX(0)"
      : isRight
        ? `translateX(calc(100% - ${SIDEBAR_TAB_WIDTH}px))`
        : `translateX(calc(-100% + ${SIDEBAR_TAB_WIDTH}px))`;

  const chevronRotation =
    isRight === panelOpen ? "0deg" : "180deg";

  const motion = `${SLIDE_MS}ms ${SLIDE_EASE}`;

  const tabSurface: CSSProperties = {
    ...overlayStyle,
    border: isDark
      ? panelOpen
        ? "2px solid rgba(255,255,255,0.52)"
        : "2px solid rgba(255,255,255,0.44)"
      : panelOpen
        ? "2px solid rgba(15,23,42,0.34)"
        : "2px solid rgba(15,23,42,0.28)",
    borderRadius: panelOpen
      ? "16px"
      : isRight
        ? "16px 0 0 16px"
        : "0 16px 16px 0",
    boxShadow: panelOpen
      ? isDark
        ? isRight
          ? "inset 0 1px 0 rgba(255,255,255,0.08), -4px 0 18px rgba(0,0,0,0.35)"
          : "inset 0 1px 0 rgba(255,255,255,0.08), 4px 0 18px rgba(0,0,0,0.35)"
        : isRight
          ? "inset 0 1px 0 rgba(255,255,255,0.9), 0 4px 16px rgba(0,0,0,0.08)"
          : "inset 0 1px 0 rgba(255,255,255,0.9), 0 4px 16px rgba(0,0,0,0.08)"
      : isDark
        ? isRight
          ? "inset 0 1px 0 rgba(255,255,255,0.08), -2px 0 12px rgba(0,0,0,0.3)"
          : "inset 0 1px 0 rgba(255,255,255,0.08), 2px 0 12px rgba(0,0,0,0.3)"
        : isRight
          ? "inset 0 1px 0 rgba(255,255,255,0.9), -2px 0 10px rgba(0,0,0,0.06)"
          : "inset 0 1px 0 rgba(255,255,255,0.9), 2px 0 10px rgba(0,0,0,0.06)",
    transition: `border-radius ${motion}, box-shadow ${motion}`,
  };

  const panelSurface: CSSProperties = {
    ...overlayStyle,
    width: SIDEBAR_PANEL_WIDTH,
    borderRadius: "24px",
    transformOrigin: isRight ? "right center" : "left center",
    transform: panelOpen || !hasTab ? "scale(1)" : "scale(0.91)",
    transition: `transform ${motion}`,
  };

  const anchorStyle: CSSProperties = isRight
    ? {
        right: edgeInset,
        transition: `transform ${motion}, right ${motion}`,
        willChange: "transform, right",
      }
    : {
        left: edgeInset,
        transition: `transform ${motion}, left ${motion}`,
        willChange: "transform, left",
      };

  const tabButton = hasTab ? (
    <button
      type="button"
      onClick={onTogglePanel}
      aria-label={panelToggleLabel(language, panelOpen, side)}
      title={panelToggleLabel(language, panelOpen, side)}
      aria-expanded={panelOpen}
      className="pointer-events-auto flex h-[72px] w-9 shrink-0 cursor-pointer items-center justify-center self-center transition-[filter,box-shadow,border-color] duration-200 hover:brightness-110 focus-visible:outline-none"
      style={tabSurface}
    >
      <span
        className="flex items-center justify-center"
        style={{
          transition: `transform ${motion}`,
          transform: `rotate(${chevronRotation})`,
        }}
      >
        <SidebarChevronIcon stroke={ink} />
      </span>
    </button>
  ) : null;

  const panel = (
    <div
      className={`h-full min-h-0 shrink overflow-y-auto p-3 ${
        panelOpen || !hasTab ? "pointer-events-auto" : "pointer-events-none"
      }`}
      style={panelSurface}
    >
      {children}
    </div>
  );

  return (
    <div
      className="pointer-events-none absolute bottom-3 z-20 flex flex-row items-center gap-1.5"
      style={{
        top: SIDEBAR_TOP,
        ...anchorStyle,
        transform: slideTransform,
      }}
    >
      {isRight ? (
        <>
          {tabButton}
          {panel}
        </>
      ) : (
        <>
          {panel}
          {tabButton}
        </>
      )}
    </div>
  );
}
