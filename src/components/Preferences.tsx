"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { useI18n } from "@/i18n/client";
import { DIR, LOCALE_COOKIE, LOCALE_NAME, LOCALE_SHORT, LOCALES, MODE_COOKIE, type Locale, type Mode } from "@/i18n/config";
import { f } from "@/i18n/format";

const YEAR = 60 * 60 * 24 * 365;
const setCookie = (k: string, v: string) => {
  document.cookie = `${k}=${v}; path=/; max-age=${YEAR}; samesite=lax`;
};

/**
 * Language picker: a menu button (WAI-ARIA menu of radio items). On a store page pass only the languages that
 * store offers.
 * Keyboard: Enter / Space / ArrowDown / ArrowUp open it with focus on the current language; arrows, Home and End
 * move; Enter or Space choose; Escape closes and returns focus to the button; Tab closes and moves on.
 * The popover has its own surface and ink colours, so it reads the same on a light header and on a dark sidebar,
 * and it opens upward / toward the other side when there is no room.
 */
export function LangSwitcher({ options = [...LOCALES], className = "" }: { options?: Locale[]; className?: string }) {
  const { locale, m } = useI18n();
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState({ up: false, flip: false });
  const rootRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  const items = () => Array.from(menuRef.current?.querySelectorAll<HTMLElement>("[role=menuitemradio]") ?? []);

  useEffect(() => {
    if (!open) return;
    // Focus lands on the language in use, so the first arrow press moves from there.
    const list = items();
    (list.find((el) => el.getAttribute("aria-checked") === "true") ?? list[0])?.focus();
    const outside = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  if (options.length < 2) return null;

  const show = () => {
    const r = btnRef.current?.getBoundingClientRect();
    if (r) {
      const h = options.length * 44 + 20;
      const w = 216;
      const rtl = getComputedStyle(btnRef.current!).direction === "rtl";
      setPlace({
        up: window.innerHeight - r.bottom < h && r.top > h,
        // Default: the menu's start edge sits on the button's start edge. Flip when it would leave the screen.
        flip: rtl ? r.right - w < 8 : r.left + w > window.innerWidth - 8,
      });
    }
    setOpen(true);
  };
  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) btnRef.current?.focus();
  };
  const choose = (l: Locale) => {
    if (l === locale) return close(true);
    setCookie(LOCALE_COOKIE, l);
    location.reload();
  };
  const onMenuKey = (e: React.KeyboardEvent) => {
    const list = items();
    const i = list.indexOf(document.activeElement as HTMLElement);
    let next = -1;
    if (e.key === "ArrowDown") next = (i + 1) % list.length;
    else if (e.key === "ArrowUp") next = (i - 1 + list.length) % list.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = list.length - 1;
    else if (e.key === "Escape") {
      e.stopPropagation();
      return close(true);
    } else if (e.key === "Tab") return setOpen(false);
    if (next >= 0) {
      e.preventDefault();
      list[next]?.focus();
    }
  };

  return (
    <div ref={rootRef} className={`relative inline-flex ${className}`}>
      <button
        ref={btnRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`${m.common.chooseLanguage}: ${LOCALE_NAME[locale]}`}
        onClick={() => (open ? close(false) : show())}
        onKeyDown={(e) => {
          if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
            e.preventDefault();
            show();
          }
        }}
        className="inline-flex items-center gap-2 h-10 [@media(pointer:coarse)]:h-11 ps-3 pe-2.5 rounded-full text-sm font-medium whitespace-nowrap cursor-pointer ring-1 ring-current/20 hover:ring-current/40 hover:bg-current/5 aria-expanded:ring-current/50 aria-expanded:bg-current/5 active:scale-[0.98] transition-[box-shadow,background-color,scale] duration-(--dur-fast) ease-(--ease-soft) motion-reduce:transition-none motion-reduce:active:scale-100"
      >
        <svg viewBox="0 0 24 24" aria-hidden className="w-[18px] h-[18px] shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3c2.5 2.6 3.7 5.6 3.7 9s-1.2 6.4-3.7 9c-2.5-2.6-3.7-5.6-3.7-9S9.5 5.6 12 3z" />
        </svg>
        {/* Short code on phones, full name from sm up. */}
        <span aria-hidden>
          <span className="sm:hidden">{LOCALE_SHORT[locale]}</span>
          <span className="hidden sm:inline">{LOCALE_NAME[locale]}</span>
        </span>
        <svg viewBox="0 0 24 24" aria-hidden className={`w-4 h-4 shrink-0 opacity-70 transition-transform duration-(--dur-base) ease-(--ease-soft) motion-reduce:transition-none ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {open && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={m.common.chooseLanguage}
          onKeyDown={onMenuKey}
          className={`absolute z-50 w-[216px] max-w-[calc(100vw-1rem)] grid gap-0.5 p-1.5 rounded-[20px] bg-surface text-ink border border-line shadow-float text-start font-normal transition-[opacity,translate] duration-(--dur-base) ease-(--ease-soft) starting:opacity-0 motion-reduce:transition-none ${
            place.up ? "bottom-full mb-2 starting:translate-y-2" : "top-full mt-2 starting:-translate-y-2"
          } ${place.flip ? "end-0" : "start-0"}`}
        >
          {options.map((l) => {
            const on = l === locale;
            return (
              <button
                key={l}
                type="button"
                role="menuitemradio"
                aria-checked={on}
                tabIndex={-1}
                lang={l === "bad" ? "kmr" : l}
                dir={DIR[l]}
                onClick={() => choose(l)}
                className={`flex items-center justify-between gap-3 w-full min-h-11 px-3 rounded-[14px] text-sm cursor-pointer hover:bg-chip focus:bg-chip focus-visible:outline-bayo! focus-visible:outline-2 focus-visible:-outline-offset-2 active:scale-[0.98] transition-[background-color,scale] duration-(--dur-fast) motion-reduce:transition-none motion-reduce:active:scale-100 ${
                  on ? "font-semibold" : "font-medium"
                }`}
              >
                <span>{LOCALE_NAME[l]}</span>
                {on && (
                  <svg viewBox="0 0 24 24" aria-hidden className="w-[18px] h-[18px] shrink-0 text-bayo" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

const ICON: Record<Mode, string> = {
  system: "M4 5h16v11H4zM9 20h6M12 16v4",
  light: "M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4",
  dark: "M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z",
};
const NEXT: Record<Mode, Mode> = { system: "light", light: "dark", dark: "system" };

const readMode = () => (document.documentElement.dataset.mode as Mode | undefined) ?? "system";
const subscribeMode = (cb: () => void) => {
  const o = new MutationObserver(cb);
  o.observe(document.documentElement, { attributes: true, attributeFilter: ["data-mode"] });
  return () => o.disconnect();
};

/** Cycles automatic → light → dark. Works instantly, remembered in a cookie. */
export function ModeToggle({ className = "" }: { className?: string }) {
  const { m } = useI18n();
  const mode = useSyncExternalStore(subscribeMode, readMode, () => "system" as Mode);
  const label = m.common.mode[mode];
  return (
    <button
      type="button"
      onClick={() => {
        const next = NEXT[mode];
        setCookie(MODE_COOKIE, next);
        document.documentElement.dataset.mode = next;
      }}
      title={label}
      aria-label={f(m.common.mode.switchTo, { mode: label })}
      className={`inline-grid place-items-center w-10 h-10 [@media(pointer:coarse)]:w-11 [@media(pointer:coarse)]:h-11 rounded-full cursor-pointer ring-1 ring-current/20 hover:ring-current/40 hover:bg-current/5 active:scale-[0.96] transition-[box-shadow,background-color,scale] duration-(--dur-fast) ease-(--ease-soft) motion-reduce:transition-none motion-reduce:active:scale-100 ${className}`}
    >
      <svg viewBox="0 0 24 24" aria-hidden className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d={ICON[mode]} />
      </svg>
    </button>
  );
}

/** Both controls side by side. */
export function Preferences({ options, className = "" }: { options?: Locale[]; className?: string }) {
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <LangSwitcher options={options} />
      <ModeToggle />
    </div>
  );
}
