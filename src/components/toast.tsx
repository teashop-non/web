"use client";

import { useCallback, useEffect, useState } from "react";

/** 右下角提示，2.5 秒後消失 */
export function useToast() {
  const [toast, setToast] = useState<{ text: string; err?: boolean } | null>(null);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(t);
  }, [toast]);
  const show = useCallback((text: string, err = false) => setToast({ text, err }), []);
  const node = toast ? <div className={`toast ${toast.err ? "err" : ""}`}>{toast.text}</div> : null;
  return { show, node };
}
