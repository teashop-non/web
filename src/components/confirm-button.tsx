"use client";

import { useEffect, useState } from "react";

/** 按一次變成「確定刪除？」，再按一次才執行 (不用跳出視窗) */
export function ConfirmButton({
  onConfirm,
  children,
  confirmText = "確定刪除？",
  className = "btn danger sm",
  disabled,
}: {
  onConfirm: () => void;
  children: React.ReactNode;
  confirmText?: string;
  className?: string;
  disabled?: boolean;
}) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <button
      type="button"
      className={className}
      disabled={disabled}
      style={armed ? { borderColor: "var(--red)", color: "var(--red)" } : undefined}
      onClick={() => (armed ? (setArmed(false), onConfirm()) : setArmed(true))}
    >
      {armed ? confirmText : children}
    </button>
  );
}
