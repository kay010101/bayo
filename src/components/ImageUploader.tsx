"use client";

import { useRef, useState } from "react";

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
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    setError("");
    const room = max - ids.length;
    const list = Array.from(files).slice(0, room);
    setBusy(list.length);
    for (const file of list) {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("kind", kind);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const body = await res.json().catch(() => ({}));
      if (res.ok && body.id) setIds((prev) => [...prev, body.id]);
      else setError(body.error ?? "ما قدرنا نرفع الصورة. جرّب مرة ثانية");
      setBusy((b) => b - 1);
    }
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
          <div key={id} className="relative w-24 h-24 rounded-[12px] overflow-hidden ring-1 ring-line bg-surface group">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/img/${id}`} alt="" className={`w-full h-full ${kind === "logo" ? "object-contain p-2" : "object-cover"}`} />
            {i === 0 && max > 1 && (
              <span className="absolute top-1 start-1 chip bg-ink text-paper text-[0.7rem]">الرئيسية</span>
            )}
            <div className="absolute inset-x-0 bottom-0 flex justify-between bg-ink/70 text-paper text-xs">
              {max > 1 && (
                i > 0 && (
                  <button type="button" className="px-2 py-1" onClick={() => move(i, -1)}>
                    قدّم
                  </button>
                )
              )}
              <button
                type="button"
                className="px-2 py-1 ms-auto"
                onClick={() => setIds((prev) => prev.filter((x) => x !== id))}
                aria-label="احذف الصورة"
              >
                حذف
              </button>
            </div>
          </div>
        ))}
        {Array.from({ length: busy }).map((_, i) => (
          <div key={`b${i}`} className="w-24 h-24 rounded-[12px] bg-line/60 animate-pulse" aria-label="نرفع الصورة" />
        ))}
        {ids.length + busy < max && (
          <label className="w-24 h-24 rounded-[12px] border-2 border-dashed border-line grid place-items-center text-center text-sm text-muted cursor-pointer hover:border-bayo hover:text-bayo">
            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              multiple={max > 1}
              className="sr-only"
              onChange={(e) => onFiles(e.target.files)}
            />
            <span>
              <span className="block text-2xl leading-none">+</span>
              {ids.length ? "صورة ثانية" : "ضيف صورة"}
            </span>
          </label>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
    </div>
  );
}
