"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { prepareImage } from "@/components/ImageUploader";
import { useI18n } from "@/i18n/client";
import { count, f, num } from "@/i18n/format";
import { createDrafts } from "./actions";
import { BULK_MAX } from "./limits";
import { Spinner } from "@/components/FormBits";
import { Icon, Notice } from "../../_ui/kit";

/** At most this many photos are prepared/uploaded at the same time (phones on slow data choke on more). */
const CONCURRENCY = 2;
/** Same list the single-photo uploader uses: iPhone converts HEIC to JPEG when HEIC is not listed. */
const ACCEPT = "image/jpeg,image/png,image/webp,image/gif";

type Status = "waiting" | "preparing" | "uploading" | "done" | "failed";
type Item = { key: string; preview: string; status: Status; progress: number; id?: string; error?: string };

/** POST /api/upload with real upload progress (fetch cannot report it). Resolves with the image id or an error. */
function send(file: File, onProgress: (pct: number) => void, xhrs: Map<string, XMLHttpRequest>, key: string) {
  return new Promise<{ id?: string; error?: string }>((resolve) => {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("kind", "photo");
    const xhr = new XMLHttpRequest();
    xhrs.set(key, xhr);
    xhr.open("POST", "/api/upload");
    xhr.responseType = "json";
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.min(99, Math.round((e.loaded / e.total) * 100)));
    };
    const finish = (r: { id?: string; error?: string }) => {
      xhrs.delete(key);
      resolve(r);
    };
    xhr.onload = () => {
      const body = (xhr.response ?? {}) as { id?: unknown; error?: unknown };
      if (xhr.status >= 200 && xhr.status < 300 && typeof body.id === "string") finish({ id: body.id });
      else finish({ error: typeof body.error === "string" ? body.error : undefined });
    };
    xhr.onerror = () => finish({});
    xhr.onabort = () => finish({});
    xhr.send(fd);
  });
}

export function BulkUploader() {
  const { m, locale } = useI18n();
  const t = m.dashboard.bulk;
  const [items, setItems] = useState<Item[]>([]);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const [creating, startCreate] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);
  // Worker state lives in refs so the upload loop never reads a stale render.
  const files = useRef(new Map<string, File>());
  const queue = useRef<string[]>([]);
  const active = useRef(0);
  const xhrs = useRef(new Map<string, XMLHttpRequest>());
  const previews = useRef(new Set<string>());
  const seq = useRef(0);

  const update = (key: string, patch: Partial<Item>) =>
    setItems((prev) => prev.map((it) => (it.key === key ? { ...it, ...patch } : it)));

  const dropPreview = (url: string) => {
    if (previews.current.delete(url)) URL.revokeObjectURL(url);
  };

  async function run(key: string, file: File) {
    update(key, { status: "preparing", progress: 0, error: undefined });
    let ready = file;
    try {
      ready = await prepareImage(file);
    } catch {
      /* send the original; the server re-encodes anyway */
    }
    if (!files.current.has(key)) return; // removed meanwhile
    update(key, { status: "uploading" });
    const res = await send(ready, (progress) => update(key, { progress }), xhrs.current, key);
    if (!files.current.has(key)) return;
    if (res.id) update(key, { status: "done", progress: 100, id: res.id });
    else update(key, { status: "failed", progress: 0, error: res.error ?? t.failed });
  }

  function pump() {
    while (active.current < CONCURRENCY && queue.current.length) {
      const key = queue.current.shift()!;
      const file = files.current.get(key);
      if (!file) continue;
      active.current++;
      void run(key, file).finally(() => {
        active.current--;
        pump();
      });
    }
  }

  function addFiles(list: FileList | File[] | null) {
    if (!list?.length) return;
    setError("");
    // Server sniffs the real format; here we only skip things that are clearly not photos (videos, PDFs).
    const all = Array.from(list);
    const picked = all.filter((file) => !file.type || file.type.startsWith("image/"));
    const skipped = all.length - picked.length;
    const room = BULK_MAX - files.current.size;
    const take = picked.slice(0, Math.max(0, room));
    // Say what was left out and why: files that aren't photos, and photos over the batch limit.
    setNotice(
      [
        skipped > 0 ? count(skipped, m.dashboard.productsExtra.skipped, locale) : "",
        picked.length > take.length ? f(t.limit, { max: num(BULK_MAX, locale) }) : "",
      ]
        .filter(Boolean)
        .join(" "),
    );
    if (!take.length) {
      if (inputRef.current) inputRef.current.value = "";
      return;
    }
    const fresh: Item[] = take.map((file) => {
      const key = `p${++seq.current}`;
      const preview = URL.createObjectURL(file);
      previews.current.add(preview);
      files.current.set(key, file);
      queue.current.push(key);
      return { key, preview, status: "waiting", progress: 0 };
    });
    setItems((prev) => [...prev, ...fresh]);
    pump();
    if (inputRef.current) inputRef.current.value = "";
  }

  function remove(item: Item) {
    files.current.delete(item.key);
    queue.current = queue.current.filter((k) => k !== item.key);
    xhrs.current.get(item.key)?.abort();
    dropPreview(item.preview);
    setItems((prev) => prev.filter((it) => it.key !== item.key));
    setNotice("");
  }

  function retry(item: Item) {
    if (!files.current.has(item.key)) return;
    update(item.key, { status: "waiting", progress: 0, error: undefined });
    queue.current.push(item.key);
    pump();
  }

  // Free the full-size previews once the server copy is shown, and everything on leaving the page.
  useEffect(() => {
    const all = previews.current;
    const live = xhrs.current;
    return () => {
      for (const url of all) URL.revokeObjectURL(url);
      all.clear();
      for (const x of live.values()) x.abort();
    };
  }, []);

  const busy = items.some((it) => it.status === "waiting" || it.status === "preparing" || it.status === "uploading");
  const ready = items.filter((it) => it.status === "done" && it.id);
  const failed = items.filter((it) => it.status === "failed").length;

  // Leaving mid-upload loses the batch: let the browser ask first.
  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  function create() {
    setError("");
    const ids = ready.map((it) => it.id!);
    startCreate(async () => {
      try {
        const res = await createDrafts(ids); // redirects to the products page on success
        if (res?.error) setError(res.error);
      } catch (e) {
        // redirect() arrives as a thrown control-flow signal: let it through.
        if (e && typeof e === "object" && "digest" in e) throw e;
        setError(t.createFailed);
      }
    });
  }

  const full = items.length >= BULK_MAX;

  return (
    <div className="grid gap-5">
      {!full && (
        <label
          className={`panel grid place-items-center gap-3 text-center p-8 md:p-12 border-2 border-dashed cursor-pointer transition-colors duration-(--dur-fast) motion-reduce:transition-none has-[:focus-visible]:border-bayo ${
            dragging ? "border-bayo bg-bayo/5" : "border-line hover:border-bayo"
          }`}
          onDragEnter={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = "copy";
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            addFiles(e.dataTransfer.files);
          }}
        >
          <input ref={inputRef} type="file" accept={ACCEPT} multiple className="sr-only" onChange={(e) => addFiles(e.target.files)} />
          <svg viewBox="0 0 24 24" aria-hidden className="w-10 h-10 text-bayo" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="4" width="18" height="16" rx="3" />
            <circle cx="9" cy="10" r="1.8" />
            <path d="M21 16l-5-5-9 9" />
          </svg>
          <span className="hidden md:block text-lg font-semibold">{t.drop}</span>
          <span className="btn btn-primary pointer-events-none">{t.choose}</span>
          <span className="text-sm text-muted">{f(t.formats, { max: num(BULK_MAX, locale) })}</span>
        </label>
      )}

      {notice && (
        <Notice tone="warn">{notice}</Notice>
      )}

      {items.length > 0 && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="font-semibold tabular-nums">{f(t.chosen, { n: num(items.length, locale), max: num(BULK_MAX, locale) })}</span>
            <span className="text-muted tabular-nums" role="status" aria-live="polite">
              {f(t.progress, { done: num(ready.length, locale), total: num(items.length, locale) })}
            </span>
          </div>

          <ul className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2.5">
            {items.map((it, i) => (
              <li key={it.key} className="relative aspect-square rounded-[12px] overflow-hidden ring-1 ring-line bg-surface">
                {/* Server thumbnail once uploaded (much lighter than the phone original). */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={it.id ? `/img/${it.id}?w=320` : it.preview}
                  alt={f(t.photoLabel, { n: num(i + 1, locale) })}
                  decoding="async"
                  onLoad={() => {
                    if (it.id) dropPreview(it.preview);
                  }}
                  className={`w-full h-full object-cover ${it.status === "done" ? "" : "opacity-60"}`}
                />
                {it.status !== "done" && (
                  // Sits on the photo, so it stays dark in both modes.
                  <div className="absolute inset-x-0 bottom-0 bg-black/70 text-white text-[0.72rem] leading-tight px-2 py-1.5">
                    <span className={it.status === "failed" ? "font-semibold text-[#ffb4b4]" : ""}>{t.status[it.status]}</span>
                    {it.status === "uploading" && (
                      <span
                        className="mt-1 block h-1 rounded-full bg-white/25 overflow-hidden"
                        role="progressbar"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={it.progress}
                        aria-label={f(t.photoLabel, { n: num(i + 1, locale) })}
                      >
                        <span className="block h-full bg-white transition-[width]" style={{ width: `${it.progress}%` }} />
                      </span>
                    )}
                    {it.status === "failed" && (
                      <button type="button" className="mt-1 block underline min-h-6" onClick={() => retry(it)} title={it.error}>
                        {t.retry}
                      </button>
                    )}
                  </div>
                )}
                {it.status === "done" && (
                  <span className="absolute bottom-1.5 start-1.5 w-6 h-6 rounded-full grid place-items-center bg-ok text-white dark:text-paper" aria-label={t.status.done}>
                    <Icon name="check" className="w-4 h-4" />
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => remove(it)}
                  disabled={creating}
                  className="absolute top-1 end-1 w-9 h-9 grid place-items-center rounded-full bg-black/65 text-white hover:bg-black/80 disabled:opacity-40"
                  aria-label={`${t.remove} (${f(t.photoLabel, { n: num(i + 1, locale) })})`}
                  title={t.remove}
                >
                  <Icon name="close" className="w-4 h-4" />
                </button>
              </li>
            ))}
          </ul>

          {failed > 0 && !busy && (
            <p role="alert" className="text-sm font-medium text-bad">
              {t.someFailed}
            </p>
          )}
          {error && (
            <Notice tone="bad">{error}</Notice>
          )}

          {/* Sticky so the thumb reaches it without scrolling past 30 photos; on phones it sits above the fixed bottom nav. */}
          <div className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] md:bottom-4 z-10 grid gap-1.5">
            <button
              type="button"
              className="btn btn-primary w-full min-h-[52px] shadow-lift"
              disabled={busy || creating || ready.length === 0}
              aria-busy={creating}
              onClick={create}
            >
              {creating && <Spinner />}
              {creating
                ? t.creating
                : f(ready.length === 1 ? t.create.one : t.create.other, { n: num(ready.length, locale) })}
            </button>
            {busy && <p className="text-center text-xs text-muted">{t.waitUploads}</p>}
          </div>
        </>
      )}
    </div>
  );
}
