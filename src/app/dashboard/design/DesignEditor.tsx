"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { Spinner } from "@/components/FormBits";
import { useI18n } from "@/i18n/client";
import type { StoreDesign, ThemeKey } from "@/lib/store-design";
import { PageHeader, TONE, Icon } from "../_ui/kit";
import { saveDesign } from "./actions";
import { AccentPicker, MediaControls, Panel, SectionsList, StyleControls, ThemePicker } from "./Controls";
import { Preview, type PreviewHandle } from "./Preview";
import { firstOf, useHiddenValue } from "./useHiddenValue";

/** Everything the editor changes, in the shape the server action and the preview message take. */
export type Look = { theme: ThemeKey; accent: string; design: StoreDesign };

export type EditorStore = { name: string; slug: string; logo: string | null; cover: string | null; productId: string | null };

const same = (a: Look, b: Look) => a.theme === b.theme && a.accent === b.accent && JSON.stringify(a.design) === JSON.stringify(b.design);

/** Two columns (controls + sticky phone) from lg; below it the preview is a full-screen sheet. */
const LARGE = "(min-width: 1024px)";
const subscribeLarge = (cb: () => void) => {
  const mq = window.matchMedia(LARGE);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};
const useLarge = () =>
  useSyncExternalStore(
    subscribeLarge,
    () => window.matchMedia(LARGE).matches,
    () => false,
  );

const EYE = "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z";

export function DesignEditor({ store, initial }: { store: EditorStore; initial: Look }) {
  const { m } = useI18n();
  const t = m.merchant.design;
  const [saved, setSaved] = useState<Look>(initial);
  const [look, setLook] = useState<Look>(initial);
  // Cover photo: read from the uploader in the media panel, saved by the same Save as the rest of the look.
  const mediaRef = useRef<HTMLDivElement>(null);
  const [savedCover, setSavedCover] = useState(store.cover);
  /** Bumped on reset: re-mounts the cover uploader with the saved cover. */
  const [coverKey, setCoverKey] = useState(0);
  const cover = firstOf(useHiddenValue(mediaRef, "cover", store.cover ?? "", coverKey));
  const dirty = !same(look, saved) || cover !== savedCover;
  const [saving, startSaving] = useTransition();
  const [toast, setToast] = useState<{ tone: "good" | "bad"; text: string; id: number } | null>(null);
  const [said, setSaid] = useState("");
  const [sheet, setSheet] = useState(false);
  const isLarge = useLarge();
  const previewRef = useRef<PreviewHandle>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  /** Set once the merchant agreed to leave, so the browser does not ask a second time. */
  const leaving = useRef(false);

  const setDesign = useCallback(<K extends keyof StoreDesign>(key: K, value: StoreDesign[K]) => {
    setLook((l) => ({ ...l, design: { ...l.design, [key]: value } }));
  }, []);
  const setTheme = useCallback((theme: ThemeKey) => setLook((l) => ({ ...l, theme })), []);

  const announce = useCallback((text: string) => {
    // Clear first so the same sentence twice in a row is still read.
    setSaid("");
    requestAnimationFrame(() => setSaid(text));
  }, []);

  function save() {
    if (!dirty || saving) return;
    const snapshot = look;
    const coverNow = cover;
    startSaving(async () => {
      const r = await saveDesign({ ...snapshot, cover: coverNow }).catch(() => ({ error: t.failed }) as const);
      if (r && "ok" in r && r.ok) {
        setSaved(snapshot);
        // The preview shows the saved cover from the server: reload it once a new cover is stored.
        if (coverNow !== savedCover) previewRef.current?.reload();
        setSavedCover(coverNow);
        setToast({ tone: "good", text: r.ok, id: Date.now() });
      } else {
        setToast({ tone: "bad", text: r?.error ?? t.failed, id: Date.now() });
      }
    });
  }

  function reset() {
    setLook(saved);
    if (cover !== savedCover) setCoverKey((k) => k + 1);
  }

  // Toasts fade away by themselves (errors stay a little longer).
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), toast.tone === "bad" ? 7000 : 4000);
    return () => window.clearTimeout(id);
  }, [toast]);

  // Unsaved changes: the browser asks on reload/close, and we ask before in-app links take the merchant away.
  useEffect(() => {
    if (!dirty) return;
    leaving.current = false;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (leaving.current) return;
      e.preventDefault();
      e.returnValue = "";
    };
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return; // leaves the site: beforeunload asks
      if (url.pathname === window.location.pathname && url.search === window.location.search) return; // same page
      if (window.confirm(t.leave)) leaving.current = true;
      else {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty, t.leave]);

  const closeSheet = useCallback(() => {
    setSheet(false);
    requestAnimationFrame(() => openerRef.current?.focus());
  }, []);

  const saveButton = (extra = "") => (
    <button
      type="button"
      onClick={save}
      disabled={!dirty || saving}
      aria-busy={saving || undefined}
      className={`btn btn-primary min-h-11 whitespace-nowrap disabled:opacity-50 ${extra}`}
    >
      {saving ? (
        <>
          <Spinner />
          {t.bar.saving}
        </>
      ) : (
        <>
          <Icon name="check" />
          {t.bar.save}
        </>
      )}
    </button>
  );

  const status = (
    <p className="flex items-center gap-2 text-sm min-w-0">
      <span aria-hidden className={`w-2 h-2 shrink-0 rounded-full ${dirty ? "bg-[#d97706]" : "bg-ok"}`} />
      <span className={`truncate ${dirty ? "font-medium" : "text-muted"}`}>{dirty ? t.bar.unsaved : t.bar.clean}</span>
    </p>
  );

  return (
    <div>
      <PageHeader title={t.title} sub={t.sub} />
      <div className="mt-6 lg:grid lg:grid-cols-[minmax(0,1fr)_18.5rem] xl:grid-cols-[minmax(0,1fr)_21rem] lg:gap-8 lg:items-start">
        {/* While the phone preview sheet is open, the page behind it is out of reach. */}
        <div className="grid gap-5 min-w-0" inert={sheet && !isLarge}>
          <Panel id="design-theme" title={t.theme.title} note={t.theme.note}>
            <ThemePicker theme={look.theme} accent={look.accent} onChange={setTheme} />
          </Panel>

          <Panel id="design-accent" title={t.accent.title} note={t.accent.note}>
            <AccentPicker accent={look.accent} theme={look.theme} buttons={look.design.buttons} onChange={(accent) => setLook((l) => ({ ...l, accent }))} />
          </Panel>

          <Panel id="design-style" title={t.style.title} note={t.style.note}>
            <StyleControls design={look.design} theme={look.theme} storeName={store.name} onChange={setDesign} />
          </Panel>

          <Panel id="design-sections" title={t.sections.title} note={t.sections.note}>
            <SectionsList sections={look.design.sections} onChange={(s) => setDesign("sections", s)} announce={announce} />
          </Panel>

          <div ref={mediaRef}>
            <Panel id="design-media" title={t.media.title}>
              <MediaControls logo={store.logo} cover={savedCover} coverKey={coverKey} />
            </Panel>
          </div>

          {/* Save bar: sticks to the bottom of the screen (above the phone tab bar) while the controls scroll. */}
          <div className="sticky z-10 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] md:bottom-4 rounded-[20px] bg-surface/95 backdrop-blur ring-1 ring-line shadow-lift px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-2.5">
            <div className="min-w-0 flex-1 basis-full sm:basis-0">{status}</div>
            <div className="flex items-center gap-2 max-sm:w-full">
              <button
                ref={openerRef}
                type="button"
                onClick={() => setSheet(true)}
                aria-haspopup="dialog"
                className="lg:hidden btn btn-quiet min-h-11 px-4 whitespace-nowrap"
              >
                <svg viewBox="0 0 24 24" aria-hidden className="w-[18px] h-[18px] shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d={EYE} />
                </svg>
                {t.preview.open}
              </button>
              <button
                type="button"
                onClick={reset}
                disabled={!dirty || saving}
                aria-label={t.bar.reset}
                className="btn btn-quiet min-h-11 px-4 whitespace-nowrap disabled:opacity-50"
              >
                <Icon name="refresh" />
                <span className="sm:hidden">{t.bar.resetShort}</span>
                <span className="max-sm:hidden">{t.bar.reset}</span>
              </button>
              {saveButton("max-sm:flex-1")}
            </div>
          </div>
        </div>

        <Preview
          ref={previewRef}
          look={look}
          slug={store.slug}
          storeName={store.name}
          productId={store.productId}
          open={sheet}
          onClose={closeSheet}
          onTheme={setTheme}
          isLarge={isLarge}
          saveButton={
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">{status}</div>
              {saveButton()}
            </div>
          }
        />
      </div>

      {/* Announcements: section moves/toggles for screen readers, and the save result for everyone. */}
      <p aria-live="polite" className="sr-only">{said}</p>
      <div aria-live="polite" role="status" className="fixed inset-x-0 z-[60] bottom-[calc(12.5rem+env(safe-area-inset-bottom))] md:bottom-28 pointer-events-none flex justify-center px-4">
        {toast?.tone === "good" && <Toast key={toast.id} tone="good" text={toast.text} onClose={() => setToast(null)} />}
      </div>
      <div role="alert" className="fixed inset-x-0 z-[60] bottom-[calc(12.5rem+env(safe-area-inset-bottom))] md:bottom-28 pointer-events-none flex justify-center px-4">
        {toast?.tone === "bad" && <Toast key={toast.id} tone="bad" text={toast.text} onClose={() => setToast(null)} />}
      </div>
    </div>
  );
}

function Toast({ tone, text, onClose }: { tone: "good" | "bad"; text: string; onClose: () => void }) {
  const { m } = useI18n();
  return (
    <div
      className={`pointer-events-auto flex items-center gap-2 rounded-[20px] ps-4 pe-1.5 py-1.5 text-sm font-medium shadow-float max-w-md motion-safe:animate-[bubble-in_var(--dur-base)_var(--ease-soft)] ${TONE[tone]}`}
    >
      <Icon name={tone === "good" ? "check" : "close"} />
      <span className="py-1.5 leading-snug">{text}</span>
      <button type="button" onClick={onClose} aria-label={m.merchant.design.dismiss} className="w-9 h-9 shrink-0 rounded-full grid place-items-center hover:bg-black/5 dark:hover:bg-white/10">
        <Icon name="close" className="w-4 h-4" />
      </button>
    </div>
  );
}
