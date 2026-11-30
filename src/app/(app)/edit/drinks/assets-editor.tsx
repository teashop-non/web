"use client";

import Image from "next/image";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createAsset, deleteAsset, setAssetMarketing } from "@/lib/actions/assets";
import { uploadMedia } from "@/lib/storage.client";
import { ASSET_KIND } from "@/lib/labels";
import { ConfirmButton } from "@/components/confirm-button";
import type { Database } from "@/lib/database.types";

type Asset = Database["public"]["Tables"]["assets"]["Row"];
type Kind = Asset["kind"];

/** 產品素材: 照片上傳到 Storage；影片 / 大檔貼 Teams 或雲端連結 */
export function AssetsEditor({ drinkId, assets, urls }: { drinkId: string; assets: Asset[]; urls: Record<string, string> }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [kind, setKind] = useState<Kind>("photo");
  const [link, setLink] = useState({ url: "", title: "", kind: "video" as Kind });

  function upload(file?: File) {
    if (!file) return;
    setError(null);
    start(async () => {
      const up = await uploadMedia("drinks", drinkId, file);
      if (!up.ok) return setError(up.error);
      const r = await createAsset({ drink_id: drinkId, kind, storage_path: up.path, title: file.name });
      if (!r.ok) return setError(r.error);
      router.refresh();
    });
  }

  function addLink() {
    setError(null);
    start(async () => {
      const r = await createAsset({ drink_id: drinkId, kind: link.kind, external_url: link.url.trim(), title: link.title });
      if (!r.ok) return setError(r.fieldErrors ? "連結格式不對，要以 https:// 開頭" : r.error);
      setLink({ ...link, url: "", title: "" });
      router.refresh();
    });
  }

  return (
    <div className="form-section" id="assets">
      <div className="form-section-title">產品素材（照片、主視覺、影片連結）</div>
      {assets.length > 0 && (
        <div className="asset-grid" style={{ marginBottom: 14 }}>
          {assets.map((a) => (
            <div key={a.id} className="asset-card">
              {a.storage_path && urls[a.storage_path] ? (
                                <Image src={urls[a.storage_path]} alt={a.title ?? ""} width={240} height={100} sizes="240px" />
              ) : (
                <a className="asset-link" href={a.external_url ?? "#"} target="_blank" rel="noreferrer">開啟連結 ↗</a>
              )}
              <div className="meta">
                <b>{ASSET_KIND[a.kind]}</b>
                {a.title && <span className="muted" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{a.title}</span>}
                <label className="form-check">
                  <input
                    type="checkbox"
                    checked={a.marketing_ok}
                    disabled={pending}
                    onChange={(e) => start(async () => { await setAssetMarketing({ id: a.id, marketing_ok: e.target.checked }); router.refresh(); })}
                  />
                  可給行銷使用
                </label>
                <ConfirmButton onConfirm={() => start(async () => { await deleteAsset({ id: a.id }); router.refresh(); })} disabled={pending}>
                  刪除
                </ConfirmButton>
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="form-row" style={{ alignItems: "flex-end" }}>
        <div className="form-group narrow" style={{ flex: "0 0 130px" }}>
          <label className="form-label">上傳圖片的類型</label>
          <select className="form-select" value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
            {(["key_visual", "photo", "print", "social", "other"] as Kind[]).map((k) => <option key={k} value={k}>{ASSET_KIND[k]}</option>)}
          </select>
        </div>
        <label className="drop" style={{ flex: 1 }}>
          {pending ? "處理中…" : "點這裡上傳圖片（JPG / PNG / WebP，10MB 以內）"}
          <input type="file" hidden accept="image/jpeg,image/png,image/webp,image/avif,image/gif" onChange={(e) => upload(e.target.files?.[0])} />
        </label>
      </div>
      <div className="form-row" style={{ alignItems: "flex-end" }}>
        <div className="form-group narrow" style={{ flex: "0 0 130px" }}>
          <label className="form-label">連結類型</label>
          <select className="form-select" value={link.kind} onChange={(e) => setLink({ ...link, kind: e.target.value as Kind })}>
            {(Object.keys(ASSET_KIND) as Kind[]).map((k) => <option key={k} value={k}>{ASSET_KIND[k]}</option>)}
          </select>
        </div>
        <div className="form-group" style={{ flex: 2 }}>
          <label className="form-label">Teams / 雲端連結</label>
          <input className="form-input" value={link.url} onChange={(e) => setLink({ ...link, url: e.target.value })} placeholder="https://…" />
        </div>
        <div className="form-group">
          <label className="form-label">說明（選填）</label>
          <input className="form-input" value={link.title} onChange={(e) => setLink({ ...link, title: e.target.value })} placeholder="例如：教學影片" />
        </div>
        <button className="btn" onClick={addLink} disabled={pending || !link.url.trim()}>＋ 加連結</button>
      </div>
      {error && <p className="form-error">{error}</p>}
    </div>
  );
}
