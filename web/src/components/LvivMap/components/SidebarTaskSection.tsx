"use client";

import type { CSSProperties, ReactNode } from "react";

type SidebarTaskSectionProps = {
  title: string;
  open: boolean;
  onToggle: () => void;
  isDark: boolean;
  overlayStyle: CSSProperties;
  children?: ReactNode;
  subtitle?: string;
  /** Bottom border on expanded content + spacing before the next section */
  footerRule?: boolean;
};

export function SidebarTaskSection({
  title,
  open,
  onToggle,
  isDark,
  children,
  subtitle,
  footerRule = false,
}: SidebarTaskSectionProps) {
  const hasBody = children != null && children !== false;
  const titleColor = isDark ? "#f4f4f5" : "#18181b";
  const muted = isDark ? "#a1a1aa" : "#71717a";
  const ruleColor = isDark ? "rgba(255,255,255,0.22)" : "rgba(0,0,0,0.18)";

  return (
    <section className="w-full">
      <button
        type="button"
        className="flex w-full cursor-pointer flex-col gap-2 px-1 py-1 text-left outline-none transition-opacity duration-200 hover:opacity-90 focus-visible:ring-2 focus-visible:ring-sky-500/35 rounded-sm"
        aria-expanded={open}
        onClick={onToggle}
      >
        <span className="flex w-full items-center gap-3">
          <span
            className="min-w-0 flex-1 text-[15px] font-medium uppercase leading-snug tracking-[0.03em]"
            style={{ color: titleColor }}
          >
            {title}
          </span>
          <span
            className="shrink-0 text-[26px] font-semibold leading-none transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              color: muted,
              transform: open ? "rotate(90deg)" : "rotate(0deg)",
            }}
            aria-hidden
          >
            ›
          </span>
        </span>
        {subtitle ? (
          <span
            className="block text-[11px] font-medium leading-snug -mt-1"
            style={{ color: muted }}
          >
            {subtitle}
          </span>
        ) : null}
        <span
          className="block h-px w-full shrink-0"
          style={{ background: ruleColor }}
          aria-hidden
        />
      </button>

      {hasBody ? (
        <div
          className="grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{
            gridTemplateRows: open ? "1fr" : "0fr",
            opacity: open ? 1 : 0,
          }}
        >
          <div className="min-h-0 overflow-hidden">
            <div className="px-1 pt-2.5 pb-1">{children}</div>
            {footerRule ? (
              <div className="px-1 pt-2 pb-5">
                <span
                  className="block h-px w-full shrink-0"
                  style={{ background: ruleColor }}
                  aria-hidden
                />
              </div>
            ) : null}
          </div>
        </div>
      ) : (
        <div
          className="overflow-hidden transition-[max-height,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{
            maxHeight: open ? 32 : 0,
            opacity: open ? 1 : 0,
          }}
          aria-hidden={!open}
        >
          <div className="min-h-[20px] px-1 pt-2" />
        </div>
      )}
    </section>
  );
}
