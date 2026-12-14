"use client";

import { useSyncExternalStore } from "react";
import { useI18n } from "@/i18n/client";
import { LOCALE_COOKIE, LOCALE_NAME, LOCALE_SHORT, LOCALES, MODE_COOKIE, type Locale, type Mode } from "@/i18n/config";
import { f } from "@/i18n/format";

const YEAR = 60 * 60 * 24 * 365;
const setCookie = (k: string, v: string) => {
  document.cookie = `${k}=${v}; path=/; max-age=${YEAR}; samesite=lax`;
};

/** Language picker. On a store page pass only the languages that store offers. */
export function LangSwitcher({ options = [...LOCALES], className = "" }: { options?: Locale[]; className?: string }) {
  const { locale, m } = useI18n();
  if (options.length < 2) return null;
  return (
    <label className={`relative inline-flex items-center h-10 [@media(pointer:coarse)]:h-11 rounded-full ring-1 ring-current/20 hover:ring-current/40 cursor-pointer has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-bayo ${className}`}>
      <span className="sr-only">{m.common.chooseLanguage}</span>
      <svg viewBox="0 0 24 24" aria-hidden className="pointer-events-none ms-3 w-4 h-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8">
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3c2.5 2.6 3.7 5.6 3.7 9s-1.2 6.4-3.7 9c-2.5-2.6-3.7-5.6-3.7-9S9.5 5.6 12 3z" />
      </svg>
      {/* Short code on phones, full name from sm up; the real select sits on top, invisible. */}
      <span aria-hidden className="pointer-events-none ps-2 pe-3.5 text-sm font-medium whitespace-nowrap">
        <span className="sm:hidden">{LOCALE_SHORT[locale]}</span>
        <span className="hidden sm:inline">{LOCALE_NAME[locale]}</span>
      </span>
      <select
        value={locale}
        onChange={(e) => {
          setCookie(LOCALE_COOKIE, e.target.value);
          location.reload();
        }}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer text-ink bg-surface"
      >
        {options.map((l) => (
          <option key={l} value={l} lang={l === "bad" ? "kmr" : l}>
            {LOCALE_NAME[l]}
          </option>
        ))}
      </select>
    </label>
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
      className={`inline-grid place-items-center w-10 h-10 [@media(pointer:coarse)]:w-11 [@media(pointer:coarse)]:h-11 rounded-full ring-1 ring-current/20 hover:ring-current/40 ${className}`}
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
