"use client";

import Image from "next/image";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { uploadMedia } from "@/lib/storage.client";
import { setDrinkImage } from "@/lib/actions/products";

/** 品項主圖: 選檔 → 直接上傳 Storage → 寫回 drinks.image_path */
export function DrinkImageUpload({ drinkId, url }: { drinkId: string; url: string | null }) {
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [preview, setPreview] = useState<string | null>(url);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function onFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    start(async () => {
      const up = await uploadMedia("drinks", drinkId, file);
      if (!up.ok) return setError(up.error);
      const r = await setDrinkImage({ id: drinkId, image_path: up.path });
      if (!r.ok) return setError(r.error);
      setPreview(URL.createObjectURL(file));
      router.refresh();
    });
  }

  return (
    <div className="form-section" id="image">
      <div className="form-section-title">品項主圖</div>
      <div className="img-upload">
        {preview ? (
                    <Image
            className="img-preview"
            src={preview}
            alt=""
            width={120}
            height={120}
            unoptimized={preview.startsWith("blob:")}
          />
        ) : (
          <div className="img-preview">尚無圖片</div>
        )}
        <div style={{ display: "grid", gap: 8 }}>
          <label
            className="drop"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              onFile(e.dataTransfer.files[0]);
            }}
          >
            {pending ? "上傳中…" : "點這裡選圖片，或把圖片拖進來"}
            <input
              ref={input}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
              hidden
              onChange={(e) => onFile(e.target.files?.[0])}
            />
          </label>
          <span className="form-hint">JPG / PNG / WebP，10MB 以內</span>
          {preview && (
            <button
              className="btn sm ghost"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await setDrinkImage({ id: drinkId, image_path: null });
                  if (!r.ok) return setError(r.error);
                  setPreview(null);
                  router.refresh();
                })
              }
            >
              移除圖片
            </button>
          )}
          {error && <span className="form-error">{error}</span>}
        </div>
      </div>
    </div>
  );
}
