"use client";

import { useRef, useState } from "react";
import { useI18n } from "@/i18n/client";

/** Thumbnails are a little larger on phones so the buttons on them are easy to hit. */
const TILE = "w-28 h-28 sm:w-24 sm:h-24";

/* Client-side downscale before upload: hosting functions take ~6 MB per request and phone photos are often bigger.
   The server re-encodes anyway, so 2000px on the long side loses nothing it would keep. */
const MAX_SIDE = 2000;
const SKIP_UNDER = 1.5 * 1024 * 1024; // already small and not too large: send as is
const TARGET = 4.5 * 1024 * 1024; // stay well under the request limit

async function decode(file: File): Promise<{ src: CanvasImageSource; w: number; h: number; close: () => void }> {
  if (typeof createImageBitmap === "function") {
    try {
      // from-image: honour the EXIF rotation phone cameras write.
      const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
      return { src: bmp, w: bmp.width, h: bmp.height, close: () => bmp.close() };
    } catch {
      /* fall through to <img> */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return { src: img, w: img.naturalWidth, h: img.naturalHeight, close: () => URL.revokeObjectURL(url) };
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
}

/** Returns a smaller file ready to upload, or the original when it is fine as is (or cannot be decoded here, e.g. HEIC on some browsers). */
export async function prepareImage(file: File): Promise<File> {
  if (file.type === "image/gif") return file; // may be animated: leave it to the server
  let img: Awaited<ReturnType<typeof decode>>;
  try {
    img = await decode(file);
  } catch {
    return file;
  }
  try {
    const long = Math.max(img.w, img.h);
    if (file.size <= SKIP_UNDER && long <= MAX_SIDE) return file;
    let side = Math.min(long, MAX_SIDE);
    for (const quality of [0.85, 0.75, 0.7]) {
      const scale = side / long;
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.w * scale));
      canvas.height = Math.max(1, Math.round(img.h * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) return file;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img.src, 0, 0, canvas.width, canvas.height);
      // Browsers without WebP encoding hand back PNG: use JPEG there.
      let blob = await toBlob(canvas, "image/webp", quality);
      if (!blob || blob.type !== "image/webp") blob = await toBlob(canvas, "image/jpeg", quality);
      if (!blob) return file;
      if (blob.size <= TARGET) {
        // No resize was needed and re-encoding did not help: keep the original.
        if (long <= MAX_SIDE && blob.size >= file.size) return file;
        const ext = blob.type === "image/webp" ? "webp" : "jpg";
        const base = file.name.replace(/\.[^.]+$/, "") || "photo";
        return new File([blob], `${base}.${ext}`, { type: blob.type, lastModified: file.lastModified });
      }
      side = Math.round(side * 0.8); // still too big (very detailed photo): try smaller
    }
    return file;
  } finally {
    img.close();
  }
}

/** Uploads to /api/upload and keeps the resulting image ids in a hidden input (comma-separated). */
export function ImageUploader({
  name,
  initial = [],
  max = 6,
  kind = "photo",
  label,
}: {
  name: string;
  initial?: string[];
  max?: number;
  kind?: "photo" | "logo";
  label: string;
}) {
  const [ids, setIds] = useState<string[]>(initial);
  const [busy, setBusy] = useState(0);
  const [phase, setPhase] = useState<"preparing" | "uploading" | null>(null);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const { m } = useI18n();
  const t = m.dashboard.uploader;

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    setError("");
    const room = max - ids.length;
    const list = Array.from(files).slice(0, room);
    setBusy(list.length);
    for (const file of list) {
      try {
        setPhase("preparing");
        const ready = await prepareImage(file);
        setPhase("uploading");
        const fd = new FormData();
        fd.append("file", ready);
        fd.append("kind", kind);
        const res = await fetch("/api/upload", { method: "POST", body: fd });
        const body = await res.json().catch(() => ({}));
        if (res.ok && body.id) setIds((prev) => [...prev, body.id]);
        else setError(body.error ?? t.failed);
      } catch {
        setError(t.failed); // network dropped
      }
      setBusy((b) => b - 1);
    }
    setPhase(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  const move = (i: number, dir: -1 | 1) =>
    setIds((prev) => {
      const next = [...prev];
      const j = i + dir;
      if (j < 0 || j >= next.length) return prev;
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  return (
    <div className="field">
      <span>{label}</span>
      <input type="hidden" name={name} value={ids.join(",")} />
      <div className="flex flex-wrap gap-3">
        {ids.map((id, i) => (
          <div key={id} className={`relative ${TILE} rounded-[12px] overflow-hidden ring-1 ring-line bg-surface group`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/img/${id}`} alt="" className={`w-full h-full ${kind === "logo" ? "object-contain p-2" : "object-cover"}`} />
            {i === 0 && max > 1 && (
              <span className="absolute top-1.5 start-1.5 chip bg-black/70 text-white text-[0.7rem]">{t.main}</span>
            )}
            {/* Sits on the photo, so it stays dark in both modes (bg-ink would turn light in dark mode).
                Icon buttons: words did not fit a thumbnail in every language; the full action is in the label. */}
            <div className="absolute inset-x-0 bottom-0 flex bg-black/65 text-white">
              {max > 1 && i > 0 && (
                <button
                  type="button"
                  className="flex-1 h-10 sm:h-9 grid place-items-center hover:bg-white/15 focus-visible:bg-white/15"
                  onClick={() => move(i, -1)}
                  aria-label={t.moveEarlierLabel}
                  title={t.moveEarlierLabel}
                >
                  {/* Earlier = toward where the row starts: left in English, right in RTL. */}
                  <svg viewBox="0 0 24 24" aria-hidden className="w-[18px] h-[18px] rtl:rotate-180" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M19 12H5M11 6l-6 6 6 6" />
                  </svg>
                </button>
              )}
              <button
                type="button"
                className="flex-1 h-10 sm:h-9 grid place-items-center hover:bg-white/15 focus-visible:bg-white/15"
                onClick={() => setIds((prev) => prev.filter((x) => x !== id))}
                aria-label={t.removeLabel}
                title={t.removeLabel}
              >
                <svg viewBox="0 0 24 24" aria-hidden className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-12M9 7V4h6v3" />
                </svg>
              </button>
            </div>
          </div>
        ))}
        {/* The first placeholder is the photo being worked on now; the rest wait their turn. */}
        {Array.from({ length: busy }).map((_, i) => (
          <div
            key={`b${i}`}
            className={`${TILE} rounded-[12px] bg-line/60 motion-safe:animate-pulse grid place-items-center text-center text-xs leading-snug text-muted p-2`}
            role={i === 0 ? "status" : undefined}
            aria-live={i === 0 ? "polite" : undefined}
          >
            {i === 0 && phase ? (phase === "preparing" ? t.preparing : t.uploading) : null}
          </div>
        ))}
        {ids.length + busy < max && (
          <label
            className={`${TILE} rounded-[12px] border-2 border-dashed border-line grid place-items-center text-center text-sm leading-snug p-1.5 text-muted cursor-pointer transition-colors duration-(--dur-fast) hover:border-bayo hover:text-bayo has-[:focus-visible]:border-bayo has-[:focus-visible]:text-bayo`}
          >
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif" /* iPhone converts HEIC to JPEG when HEIC is not listed */
              multiple={max > 1}
              className="sr-only"
              onChange={(e) => onFiles(e.target.files)}
            />
            <span>
              <svg viewBox="0 0 24 24" aria-hidden className="mx-auto mb-1 w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 5v14M5 12h14" />
              </svg>
              {ids.length ? t.another : t.add}
            </span>
          </label>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm font-medium text-bad">
          {error}
        </p>
      )}
    </div>
  );
}
