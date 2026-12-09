"use client";

import { useEffect, useRef } from "react";

/**
 * 頭像選單 (<details>)。
 * 點選單裡的連結換頁後自動收起 (Next 換頁不會重建 DOM，原本會一直開著)，
 * 點選單外面或按 Esc 也會收起。
 */
export function NavMenu({ label, title, children }: { label: string; title: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const close = () => {
      if (ref.current) ref.current.open = false;
    };
    const onPointerDown = (e: PointerEvent) => {
      if (ref.current?.open && !ref.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <details
      ref={ref}
      className="nav-menu"
      onClick={(e) => {
        if ((e.target as HTMLElement).closest("a")) e.currentTarget.open = false;
      }}
    >
      <summary className="nav-avatar" title={title}>
        {label}
      </summary>
      <div className="nav-menu-pop">{children}</div>
    </details>
  );
}
