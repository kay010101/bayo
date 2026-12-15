"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { SubmitButton, keepFormValues } from "@/components/FormBits";
import { ImageUploader } from "@/components/ImageUploader";
import { useI18n } from "@/i18n/client";
import { f, latinDigits, num } from "@/i18n/format";
import {
  BUTTONS,
  CARDS,
  FONTS,
  isHex,
  RADII,
  RATIOS,
  readableOn,
  THEMES,
  type Section,
  type SectionKey,
  type StoreDesign,
  type ThemeKey,
} from "@/lib/store-design";
import { H2, Icon, TONE } from "../_ui/kit";
import { saveCover, type DesignResult } from "./actions";
import { ACCENT_PRESETS, accentChecks, themeOf } from "./presets";
import { ThemeSwatch } from "./ThemeSwatch";

/* ------------------------------------------------------------------ shared */

/** Small stroke icons not in the kit (same style: 24 viewBox, 1.8 stroke, round caps). */
const PATHS = {
  up: "M6 15l6-6 6 6",
  down: "M6 9l6 6 6-6",
  lock: "M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5z",
  info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 7.5h.01",
  auto: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z",
} as const;
export function Glyph({ d, className = "w-[18px] h-[18px]" }: { d: keyof typeof PATHS; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[d]} />
    </svg>
  );
}

/** One settings card of the editor: title, one-line note, content. */
export function Panel({ id, title, note, children }: { id: string; title: string; note?: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={`${id}-title`} className="panel p-5 md:p-6 @container">
      <h2 id={`${id}-title`} className={H2}>{title}</h2>
      {note && <p className="mt-1 text-sm text-muted leading-relaxed">{note}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

/** Focus ring for visually hidden radios: drawn on the visible tile next to them. */
const PEER_FOCUS = "peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-bayo";

/* ------------------------------------------------------------------ theme */

export function ThemePicker({ theme, accent, onChange }: { theme: ThemeKey; accent: string; onChange: (t: ThemeKey) => void }) {
  const { m } = useI18n();
  const t = m.merchant.design;
  return (
    <div role="radiogroup" aria-labelledby="design-theme-title" className="grid grid-cols-2 @lg:grid-cols-3 gap-3">
      {THEMES.map((th) => {
        const on = theme === th.key;
        return (
          <label key={th.key} className="group cursor-pointer">
            <input
              type="radio"
              name="theme"
              value={th.key}
              checked={on}
              onChange={() => onChange(th.key)}
              aria-labelledby={`theme-${th.key}-name`}
              aria-describedby={`theme-${th.key}-desc`}
              className="peer sr-only"
            />
            <span
              className={`block h-full rounded-[20px] bg-surface p-2 ring-1 ring-line transition-[box-shadow,translate] duration-(--dur-fast) ease-(--ease-soft) motion-reduce:transition-none hover:-translate-y-0.5 hover:shadow-lift active:scale-[.98] peer-checked:ring-2 peer-checked:ring-bayo ${PEER_FOCUS}`}
            >
              <ThemeSwatch theme={th.key} accent={accent} className="rounded-[14px]" />
              <span className="block px-1 pt-2.5 pb-1">
                <span className="flex items-center justify-between gap-2">
                  <span id={`theme-${th.key}-name`} className="font-semibold leading-snug">{t.themes[th.key].name}</span>
                  {on && (
                    <span aria-hidden className="w-5 h-5 shrink-0 rounded-full bg-bayo-solid text-white grid place-items-center">
                      <Icon name="check" className="w-3.5 h-3.5" />
                    </span>
                  )}
                </span>
                <span id={`theme-${th.key}-desc`} className="mt-0.5 block text-xs text-muted leading-relaxed">{t.themes[th.key].desc}</span>
              </span>
            </span>
          </label>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ accent */

export function AccentPicker({ accent, theme, buttons, onChange }: { accent: string; theme: ThemeKey; buttons: StoreDesign["buttons"]; onChange: (hex: string) => void }) {
  const { m } = useI18n();
  const t = m.merchant.design.accent;
  /** What the merchant is typing in the code field; null = show the current colour. */
  const [draft, setDraft] = useState<string | null>(null);
  const normal = (v: string) => {
    const s = latinDigits(v).trim().replace(/^#?/, "#");
    return s.toLowerCase();
  };
  const invalid = draft !== null && draft.trim() !== "" && !isHex(normal(draft));
  const preset = ACCENT_PRESETS.some((p) => p.hex === accent);
  const checks = accentChecks(accent, theme);
  const hints = [
    checks.weakText && t.weakText,
    checks.blend ? t.blend : checks.outlineWeak && buttons === "outline" ? t.outlineWeak : null,
  ].filter((h): h is string => !!h);

  return (
    <div className="grid gap-5">
      <div role="radiogroup" aria-labelledby="design-accent-title" className="flex flex-wrap gap-2.5">
        {ACCENT_PRESETS.map((p) => {
          const on = accent === p.hex;
          return (
            <label key={p.key} className="cursor-pointer" title={t.colors[p.key]}>
              <input type="radio" name="accent" value={p.hex} checked={on} onChange={() => onChange(p.hex)} className="peer sr-only" />
              <span className="sr-only">{t.colors[p.key]}</span>
              <span
                aria-hidden
                className={`w-11 h-11 rounded-full grid place-items-center ring-1 ring-black/10 dark:ring-white/15 transition-transform duration-(--dur-fast) motion-reduce:transition-none active:scale-95 peer-checked:ring-[3px] peer-checked:ring-ink peer-checked:ring-offset-2 peer-checked:ring-offset-surface ${PEER_FOCUS}`}
                style={{ background: p.hex, color: readableOn(p.hex) }}
              >
                {on && <Icon name="check" className="w-5 h-5" />}
              </span>
            </label>
          );
        })}
      </div>

      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        {/* The native picker, dressed as a swatch: a rainbow until a custom colour is chosen. */}
        <label
          className={`relative w-11 h-11 shrink-0 rounded-full overflow-hidden cursor-pointer ring-1 ring-black/10 dark:ring-white/15 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-bayo ${
            preset ? "" : "ring-[3px] ring-ink ring-offset-2 ring-offset-surface"
          }`}
          title={t.customPick}
        >
          <span className="sr-only">{t.customPick}</span>
          <span
            aria-hidden
            className="absolute inset-0"
            style={{ background: preset ? "conic-gradient(#ef4444,#f59e0b,#eab308,#22c55e,#06b6d4,#3b82f6,#8b5cf6,#ec4899,#ef4444)" : accent }}
          />
          <input type="color" value={accent} onChange={(e) => onChange(e.target.value.toLowerCase())} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
        </label>
        <label className="field w-40">
          <span>{t.hex}</span>
          <input
            className="input font-mono tabular-nums rtl:text-right"
            dir="ltr"
            inputMode="text"
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            maxLength={7}
            value={draft ?? accent.toUpperCase()}
            aria-invalid={invalid || undefined}
            aria-describedby={invalid ? "accent-hex-error" : hints.length ? "accent-hints" : undefined}
            onFocus={() => setDraft(accent.toUpperCase())}
            onChange={(e) => {
              setDraft(e.target.value);
              const v = normal(e.target.value);
              if (isHex(v)) onChange(v);
            }}
            onBlur={() => setDraft(null)}
          />
        </label>
        {/* How an order button reads in this colour. */}
        <span
          aria-hidden
          className="h-11 px-5 rounded-full grid place-items-center text-sm font-semibold whitespace-nowrap ring-1 ring-black/10 dark:ring-white/15"
          style={{ background: accent, color: readableOn(accent) }}
        >
          {t.sample}
        </span>
      </div>
      {invalid && (
        <p id="accent-hex-error" className="-mt-2 text-sm font-medium text-bad">
          {t.hexInvalid}
        </p>
      )}
      {hints.length > 0 && (
        <ul id="accent-hints" className="grid gap-2">
          {hints.map((h) => (
            <li key={h} className={`flex items-start gap-2 rounded-[12px] px-3 py-2.5 text-sm leading-relaxed ${TONE.warn}`}>
              <Glyph d="info" className="w-[18px] h-[18px] mt-0.5" />
              {h}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ------------------------------------------------------------- option tiles */

const DIAGRAM = "w-10 h-7";
function Diagram({ children }: { children: React.ReactNode }) {
  return (
    <svg viewBox="0 0 40 28" aria-hidden className={`${DIAGRAM} shrink-0`} fill="currentColor" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  );
}

function radiusIcon(rx: number) {
  return (
    <Diagram>
      <rect x="9" y="4" width="22" height="20" rx={rx} fillOpacity=".14" />
    </Diagram>
  );
}

const ICON = {
  radius: (v: StoreDesign["radius"], theme: ThemeKey) =>
    radiusIcon(v === "theme" ? Math.min(themeOf(theme).r, 18) * 0.5 : v === "sharp" ? 0 : v === "soft" ? 4 : 9),
  buttons: (v: StoreDesign["buttons"]) => (
    <Diagram>
      {v === "outline" ? (
        <rect x="4" y="8.5" width="32" height="11" rx="3" fill="none" />
      ) : (
        <rect x="4" y="8.5" width="32" height="11" rx={v === "pill" ? 5.5 : 3} stroke="none" />
      )}
    </Diagram>
  ),
  cards: (v: StoreDesign["cards"]) => (
    <Diagram>
      {v === "grid2" && (
        <g stroke="none" fillOpacity=".75">
          <rect x="9" y="2" width="10.5" height="11" rx="2" />
          <rect x="20.5" y="2" width="10.5" height="11" rx="2" />
          <rect x="9" y="15" width="10.5" height="11" rx="2" />
          <rect x="20.5" y="15" width="10.5" height="11" rx="2" />
        </g>
      )}
      {v === "grid1" && (
        <>
          <rect x="11" y="2" width="18" height="16" rx="2" stroke="none" fillOpacity=".75" />
          <path d="M11 22h18M11 26h11" fill="none" />
        </>
      )}
      {v === "list" && (
        <>
          <g stroke="none" fillOpacity=".75">
            <rect x="7" y="2" width="7" height="7" rx="1.5" />
            <rect x="7" y="10.5" width="7" height="7" rx="1.5" />
            <rect x="7" y="19" width="7" height="7" rx="1.5" />
          </g>
          <path d="M17 5.5h16M17 14h16M17 22.5h12" fill="none" />
        </>
      )}
    </Diagram>
  ),
  ratio: (v: StoreDesign["ratio"]) => (
    <Diagram>
      {v === "portrait" ? <rect x="13" y="2" width="14" height="24" rx="2" fillOpacity=".14" /> : <rect x="10" y="4" width="20" height="20" rx="2" fillOpacity=".14" />}
    </Diagram>
  ),
};

/** Families for the heading-font tiles (the storefront maps data-font to the same faces). */
const FONT_FAMILY: Record<Exclude<StoreDesign["font"], "theme">, string> = {
  plex: '"IBM Plex Sans Arabic", system-ui, sans-serif',
  naskh: '"Noto Naskh Arabic", serif',
  kufi: '"Noto Kufi Arabic Variable", "Noto Kufi Arabic", sans-serif',
};

/** A row of visual choices (native radios, so arrow keys and screen readers work as expected). */
function Tiles<T extends string>({
  id,
  title,
  options,
  value,
  onChange,
  label,
  icon,
  cols,
}: {
  id: string;
  title: string;
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
  label: (v: T) => string;
  icon: (v: T) => React.ReactNode;
  cols: string;
}) {
  return (
    <div>
      <h3 id={id} className="mb-2.5 text-sm font-semibold">{title}</h3>
      <div role="radiogroup" aria-labelledby={id} className={`grid gap-2 ${cols}`}>
        {options.map((o) => (
          <label key={o} className="cursor-pointer min-w-0">
            <input type="radio" name={id} value={o} checked={value === o} onChange={() => onChange(o)} className="peer sr-only" />
            <span
              className={`flex h-full min-h-[4.75rem] flex-col items-center justify-center gap-1.5 rounded-[12px] bg-surface px-1.5 py-2.5 text-muted ring-1 ring-line transition-[color,box-shadow,background-color,scale] duration-(--dur-fast) motion-reduce:transition-none hover:text-ink hover:ring-field active:scale-[.98] peer-checked:bg-chip peer-checked:text-ink peer-checked:ring-2 peer-checked:ring-bayo ${PEER_FOCUS}`}
            >
              {icon(o)}
              <span className="max-w-full text-center text-[0.8rem] sm:text-sm font-medium leading-tight [overflow-wrap:anywhere]">{label(o)}</span>
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}

export function StyleControls({ design, theme, storeName, onChange }: {
  design: StoreDesign;
  theme: ThemeKey;
  storeName: string;
  onChange: <K extends keyof StoreDesign>(key: K, value: StoreDesign[K]) => void;
}) {
  const { m } = useI18n();
  const t = m.merchant.design;
  // The font tiles write the store's own name in each face (cut short when it is long).
  const sample = storeName.trim();
  return (
    <div className="grid gap-6">
      <Tiles
        id="design-font"
        title={t.font.title}
        options={FONTS}
        value={design.font}
        onChange={(v) => onChange("font", v)}
        label={(v) => t.font.options[v]}
        cols="grid-cols-2 @md:grid-cols-4"
        icon={(v) =>
          v === "theme" ? (
            <span className="h-7 grid place-items-center">
              <Glyph d="auto" className="w-6 h-6" />
            </span>
          ) : (
            <span aria-hidden className="h-7 max-w-full truncate px-1 text-lg leading-7 text-ink" style={{ fontFamily: FONT_FAMILY[v], fontWeight: 600 }}>
              {sample}
            </span>
          )
        }
      />
      <Tiles
        id="design-radius"
        title={t.radius.title}
        options={RADII}
        value={design.radius}
        onChange={(v) => onChange("radius", v)}
        label={(v) => t.radius.options[v]}
        cols="grid-cols-2 @md:grid-cols-4"
        icon={(v) => ICON.radius(v, theme)}
      />
      <Tiles
        id="design-buttons"
        title={t.buttons.title}
        options={BUTTONS}
        value={design.buttons}
        onChange={(v) => onChange("buttons", v)}
        label={(v) => t.buttons.options[v]}
        cols="grid-cols-3"
        icon={ICON.buttons}
      />
      <Tiles
        id="design-cards"
        title={t.cards.title}
        options={CARDS}
        value={design.cards}
        onChange={(v) => onChange("cards", v)}
        label={(v) => t.cards.options[v]}
        cols="grid-cols-3"
        icon={ICON.cards}
      />
      <Tiles
        id="design-ratio"
        title={t.ratio.title}
        options={RATIOS}
        value={design.ratio}
        onChange={(v) => onChange("ratio", v)}
        label={(v) => t.ratio.options[v]}
        cols="grid-cols-2 @md:grid-cols-4"
        icon={ICON.ratio}
      />
    </div>
  );
}

/* ---------------------------------------------------------------- sections */

/**
 * Home-page sections in order: up/down buttons and a show/hide switch per row; `products` is locked on.
 * Focus stays on the button that was pressed (or moves to its twin when it reaches the end), and each change is
 * announced through `announce`.
 */
export function SectionsList({ sections, onChange, announce }: { sections: Section[]; onChange: (s: Section[]) => void; announce: (text: string) => void }) {
  const { m, locale } = useI18n();
  const t = m.merchant.design.sections;
  const refs = useRef(new Map<string, HTMLButtonElement>());
  /** The arrow button to focus once the moved row has re-rendered (moving a node in the DOM can drop focus). */
  const focusNext = useRef<string | null>(null);

  useEffect(() => {
    if (!focusNext.current) return;
    refs.current.get(focusNext.current)?.focus();
    focusNext.current = null;
  }, [sections]);

  const name = (k: SectionKey) => t.items[k].name;

  function move(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= sections.length) return;
    const next = [...sections];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
    const key = sections[i].key;
    // At the top or bottom the pressed arrow gets disabled: keep focus on the row's other arrow.
    const edge = j === 0 || j === sections.length - 1;
    focusNext.current = `${key}:${edge ? (dir === -1 ? "down" : "up") : dir === -1 ? "up" : "down"}`;
    announce(f(t.moved, { name: name(key), n: num(j + 1, locale), total: num(sections.length, locale) }));
  }

  function toggle(i: number) {
    const s = sections[i];
    if (s.key === "products") return;
    onChange(sections.map((x, k) => (k === i ? { ...x, visible: !x.visible } : x)));
    announce(f(s.visible ? t.hiddenNow : t.shownNow, { name: name(s.key) }));
  }

  const arrow =
    "w-11 h-11 shrink-0 rounded-full grid place-items-center text-muted transition-colors duration-(--dur-fast) motion-reduce:transition-none hover:bg-chip hover:text-ink active:bg-chip disabled:opacity-30 disabled:hover:bg-transparent disabled:cursor-not-allowed";

  return (
    <ol className="grid gap-2">
      {sections.map((s, i) => {
        const locked = s.key === "products";
        return (
          <li
            key={s.key}
            className={`flex items-center gap-2 sm:gap-3 rounded-[20px] border border-line bg-surface ps-3 pe-1.5 py-1.5 transition-colors duration-(--dur-fast) ${
              s.visible ? "" : "bg-paper/60 dark:bg-paper/40"
            }`}
          >
            <span aria-hidden className="w-7 h-7 shrink-0 rounded-full bg-chip text-xs font-semibold tabular-nums grid place-items-center">
              {num(i + 1, locale)}
            </span>
            <div className={`min-w-0 flex-1 py-1.5 ${s.visible ? "" : "opacity-60"}`}>
              <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-medium leading-snug">
                {name(s.key)}
                {!s.visible && <span className="rounded-full bg-chip px-2 text-[0.7rem] font-semibold leading-5 text-muted">{t.hiddenBadge}</span>}
              </p>
              <p className="text-xs text-muted leading-relaxed">{t.items[s.key].hint}</p>
            </div>
            <div className="flex items-center shrink-0">
              <button
                ref={(el) => {
                  if (el) refs.current.set(`${s.key}:up`, el);
                  else refs.current.delete(`${s.key}:up`);
                }}
                type="button"
                className={arrow}
                disabled={i === 0}
                onClick={() => move(i, -1)}
                aria-label={f(t.up, { name: name(s.key) })}
                title={f(t.up, { name: name(s.key) })}
              >
                <Glyph d="up" />
              </button>
              <button
                ref={(el) => {
                  if (el) refs.current.set(`${s.key}:down`, el);
                  else refs.current.delete(`${s.key}:down`);
                }}
                type="button"
                className={arrow}
                disabled={i === sections.length - 1}
                onClick={() => move(i, 1)}
                aria-label={f(t.down, { name: name(s.key) })}
                title={f(t.down, { name: name(s.key) })}
              >
                <Glyph d="down" />
              </button>
              {locked ? (
                <span className="w-14 h-11 grid place-items-center text-muted" title={t.locked}>
                  <Glyph d="lock" />
                  <span className="sr-only">{t.locked}</span>
                </span>
              ) : (
                <span className="w-14 h-11 grid place-items-center">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={s.visible}
                    aria-label={f(t.show, { name: name(s.key) })}
                    onClick={() => toggle(i)}
                    className={`relative w-11 h-7 rounded-full transition-colors duration-(--dur-fast) motion-reduce:transition-none ${
                      s.visible ? "bg-bayo-solid" : "bg-field"
                    }`}
                  >
                    <span
                      aria-hidden
                      className={`absolute top-1 start-1 w-5 h-5 rounded-full bg-white shadow-soft transition-transform duration-(--dur-fast) ease-(--ease-soft) motion-reduce:transition-none ${
                        s.visible ? "translate-x-4 rtl:-translate-x-4" : ""
                      }`}
                    />
                  </button>
                </span>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/* ----------------------------------------------------------- logo & cover */

export function MediaControls({ logo, cover, onCoverSaved }: { logo: string | null; cover: string | null; onCoverSaved: () => void }) {
  const { m } = useI18n();
  const t = m.merchant.design.media;
  const [state, action] = useActionState<DesignResult, FormData>(async (prev, fd) => {
    const r = await saveCover(prev, fd);
    if (r?.ok) onCoverSaved();
    return r;
  }, undefined);
  return (
    <div className="grid gap-6 @lg:grid-cols-[minmax(0,13rem)_1fr] @lg:gap-8">
      <div className="grid gap-3 content-start justify-items-start">
        <h3 className="text-sm font-semibold">{t.logo}</h3>
        <div className="flex items-center gap-3">
          <span className="w-16 h-16 shrink-0 rounded-[12px] ring-1 ring-line bg-surface overflow-hidden grid place-items-center">
            {logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/img/${logo}`} alt="" className="w-full h-full object-contain p-1.5" />
            ) : (
              <span className="text-xs text-muted text-center leading-tight px-1">{t.noLogo}</span>
            )}
          </span>
          <p className="text-sm text-muted leading-relaxed">{t.logoNote}</p>
        </div>
        <Link href="/dashboard/settings#set-info" className="btn btn-sm btn-quiet min-h-11 sm:min-h-10">
          <Icon name="photos" />
          {t.logoOpen}
        </Link>
      </div>
      <form action={action} onReset={keepFormValues} className="grid gap-3 content-start @max-lg:border-t @max-lg:border-line @max-lg:pt-6 @lg:border-s @lg:border-line @lg:ps-8">
        <ImageUploader name="cover" kind="photo" max={1} initial={cover ? [cover] : []} label={t.cover} />
        <p className="text-sm text-muted leading-relaxed">{t.coverNote}</p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <SubmitButton className="btn btn-sm btn-quiet min-h-11 sm:min-h-10 max-sm:w-full" pending={m.common.loading}>
            {t.coverSave}
          </SubmitButton>
          {state && (
            <p role={state.error ? "alert" : "status"} className={`inline-flex items-center gap-1.5 text-sm font-medium ${state.error ? "text-bad" : "text-ok"}`}>
              {!state.error && <Icon name="check" className="w-4 h-4" />}
              {state.error ?? state.ok}
            </p>
          )}
        </div>
      </form>
    </div>
  );
}
