import { readableOn, type ThemeKey } from "@/lib/store-design";
import { themeOf } from "./presets";

/**
 * A tiny drawing of a store in a theme: page colour, a headline bar, two product cards at the theme's radius and
 * an order button in the accent. It shows the STORE's colours, so it never follows the dashboard's dark mode.
 * Decorative (aria-hidden): the theme's name is always written next to it. Server-safe (no hooks).
 */
export function ThemeSwatch({ theme, accent, className = "", cards = 2 }: { theme: ThemeKey; accent: string; className?: string; cards?: 2 | 4 }) {
  const t = themeOf(theme);
  // Scaled down from the storefront radius so small drawings still read as "sharp" or "round".
  const r = Math.round(Math.min(t.r, 18) * 0.55);
  return (
    <div aria-hidden className={`p-2.5 ring-1 ring-inset ring-black/[0.06] ${className}`} style={{ background: t.bg }}>
      <div className="flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: accent }} />
        <span className="h-1.5 w-1/2 rounded-full" style={{ background: t.fg, opacity: 0.8 }} />
      </div>
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        {Array.from({ length: cards }).map((_, i) => (
          <div key={i} className="aspect-[4/5]" style={{ background: t.card, borderRadius: r, boxShadow: t.card === "#ffffff" ? "0 0 0 1px rgba(0,0,0,.05)" : undefined }} />
        ))}
      </div>
      <div className="mt-2 h-3.5 grid place-items-center" style={{ background: accent, borderRadius: r + 3 }}>
        <span className="h-[3px] w-1/3 rounded-full" style={{ background: readableOn(accent), opacity: 0.85 }} />
      </div>
    </div>
  );
}
