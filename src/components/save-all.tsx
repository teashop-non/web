"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/toast";
import { useUnsavedWarning } from "@/components/use-unsaved-warning";

/** 每個區塊 (基本資訊、劑量表、上市紀錄…) 登記: 有沒有未存的修改 + 怎麼存。save 回傳 true = 成功 */
type Saver = { label: string; dirty: boolean; save: () => Promise<boolean> };

const Ctx = createContext<{ register: (id: string, s: Saver | null) => void } | null>(null);

/**
 * 品項編輯頁「一次存全部」: 各區塊照常有自己的儲存鍵，
 * 只要有任何區塊改過沒存，下方就浮出一條「儲存全部變更」。
 */
export function SaveAllProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const toast = useToast();
  const savers = useRef(new Map<string, Saver>());
  const [, bump] = useState(0);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string[]>([]);

  const register = useCallback((id: string, s: Saver | null) => {
    const prev = savers.current.get(id);
    if (s) savers.current.set(id, s);
    else savers.current.delete(id);
    if (prev?.dirty !== s?.dirty || prev?.label !== s?.label) bump((n) => n + 1);
  }, []);

  const ctx = useMemo(() => ({ register }), [register]);
  const dirty = [...savers.current.values()].filter((s) => s.dirty);
  useUnsavedWarning(dirty.length > 0);

  async function saveAll() {
    setBusy(true);
    setFailed([]);
    const bad: string[] = [];
    // 依序存 (基本資訊先存，劑量表、上市紀錄再存)，失敗的區塊會顯示自己的錯誤訊息
    for (const s of dirty) if (!(await s.save())) bad.push(s.label);
    setBusy(false);
    setFailed(bad);
    if (bad.length === 0) toast.show(`✓ 已儲存：${dirty.map((s) => s.label).join("、")}`);
    router.refresh();
  }

  return (
    <Ctx.Provider value={ctx}>
      {children}
      {(dirty.length > 0 || failed.length > 0) && (
        <div className="save-all-bar" role="status">
          <span>
            {dirty.length > 0 ? (
              <>● 還沒存：<b>{dirty.map((s) => s.label).join("、")}</b></>
            ) : null}
            {failed.length > 0 && <span className="form-error" style={{ marginLeft: 8 }}>{failed.join("、")} 沒存成功，請看該區塊的錯誤訊息</span>}
          </span>
          {dirty.length > 0 && (
            <button className="btn primary" onClick={saveAll} disabled={busy}>
              {busy ? "儲存中…" : `儲存全部變更（${dirty.length}）`}
            </button>
          )}
        </div>
      )}
      {toast.node}
    </Ctx.Provider>
  );
}

/** 區塊登記自己 (沒有包在 SaveAllProvider 裡時什麼都不做) */
export function useSaveAll(id: string, label: string, dirty: boolean, save: () => Promise<boolean>) {
  const ctx = useContext(Ctx);
  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => {
    if (!ctx) return;
    ctx.register(id, { label, dirty, save: () => saveRef.current() });
  }, [ctx, id, label, dirty]);
  useEffect(() => () => ctx?.register(id, null), [ctx, id]);
  return Boolean(ctx);
}
