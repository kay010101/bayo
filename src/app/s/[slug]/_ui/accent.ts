import { isHex } from "@/lib/store-design";

/**
 * True for a near-black accent (the default #111111, charcoal, very deep navy or wine): on a dark page such a fill
 * all but disappears (contrast under ~1.6:1 against the dark themes' backgrounds). The store root then gets
 * `data-accent-dark`, and storefront.css inverts accent fills to a light colour on dark pages only.
 * Relative luminance (WCAG) below 0.04 ≈ #383838; such colours always take white text (readableOn → #ffffff).
 */
export function isDarkAccent(hex: string): boolean {
  if (!isHex(hex)) return false;
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.04;
}
