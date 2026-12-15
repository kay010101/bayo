/**
 * Shared bits for every place a merchant picks the store's look (design editor, settings card, welcome steps).
 * Pure TypeScript, safe in client and server files.
 */
import { readableOn, THEMES, type ThemeKey } from "@/lib/store-design";

/** Button colour presets. `key` names the colour for screen readers (m.merchant.design.accent.colors). */
export const ACCENT_PRESETS = [
  { key: "black", hex: "#111111" },
  { key: "violet", hex: "#4f2bf5" },
  { key: "blue", hex: "#1d4ed8" },
  { key: "teal", hex: "#0f766e" },
  { key: "green", hex: "#15803d" },
  { key: "amber", hex: "#b45309" },
  { key: "orange", hex: "#ea580c" },
  { key: "pink", hex: "#c2185b" },
  { key: "wine", hex: "#8c2f45" },
  { key: "yellow", hex: "#ffd43b" },
] as const;

export type AccentKey = (typeof ACCENT_PRESETS)[number]["key"];

export function themeOf(key: ThemeKey) {
  return THEMES.find((t) => t.key === key) ?? THEMES[0];
}

/** WCAG relative luminance of a #rrggbb colour. */
function luminance(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two #rrggbb colours (1 to 21). */
export function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Readability of a button colour on a theme:
 * - `weakText`: the button's own label (white or near-black, see readableOn) is under 4.5:1;
 * - `blend`: the button itself almost disappears into the page (under 1.6:1);
 * - `outlineWeak`: outline buttons (accent text and border on the page) are under 3:1.
 */
export function accentChecks(accent: string, theme: ThemeKey) {
  const bg = themeOf(theme).bg;
  const onBg = contrast(accent, bg);
  return {
    weakText: contrast(accent, readableOn(accent)) < 4.5,
    blend: onBg < 1.6,
    outlineWeak: onBg < 3,
  };
}
