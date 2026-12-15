/**
 * Store look: theme + design options + home-page section order.
 *
 * One source of truth shared by the storefront (server render), the design editor (live preview),
 * settings/welcome pickers, the landing page mockups and server-side validation.
 * Pure TypeScript, no server imports: safe in client components.
 *
 * How it reaches the page: the storefront root `.sf` carries data attributes (see `designAttrs`), and all
 * visual differences are CSS keyed on them. That is what lets the editor's live preview change the look
 * inside an iframe with no reload (see `applyDesign` + `DESIGN_MESSAGE`).
 */

/* ------------------------------------------------------------------ themes */

export const THEME_KEYS = ["soft", "boutique", "night", "souq", "noir", "pulse"] as const;
export type ThemeKey = (typeof THEME_KEYS)[number];

/** Swatch data for pickers and mockups. Keep in step with `.sf[data-theme=…]` in the CSS. */
export const THEMES: { key: ThemeKey; bg: string; fg: string; card: string; r: number; dark: boolean }[] = [
  { key: "soft", bg: "#ffffff", fg: "#17141f", card: "#f5f4f8", r: 14, dark: false },
  { key: "boutique", bg: "#fbf6f4", fg: "#2a1a1f", card: "#f3e9e6", r: 2, dark: false },
  { key: "night", bg: "#121016", fg: "#f3f1f7", card: "#1d1a24", r: 22, dark: true },
  { key: "souq", bg: "#f6efe3", fg: "#3a2414", card: "#ecdfca", r: 12, dark: false },
  { key: "noir", bg: "#14110d", fg: "#f2eadb", card: "#1f1a14", r: 0, dark: true },
  { key: "pulse", bg: "#f4f6f8", fg: "#0c0f14", card: "#ffffff", r: 18, dark: false },
];

export function isTheme(v: unknown): v is ThemeKey {
  return typeof v === "string" && (THEME_KEYS as readonly string[]).includes(v);
}

/* ---------------------------------------------------------- design options */

/** Heading face. "theme" = the theme's own choice. */
export const FONTS = ["theme", "plex", "naskh", "kufi"] as const;
/** Corner rounding. "theme" = the theme's own radius. */
export const RADII = ["theme", "sharp", "soft", "round"] as const;
/** Main buttons (order, add to cart, checkout). */
export const BUTTONS = ["solid", "outline", "pill"] as const;
/** Product grid on phones (tablet/desktop scale up from it). "list" = one product per row, photo beside text. */
export const CARDS = ["grid2", "grid1", "list"] as const;
/** Product photo shape in cards. */
export const RATIOS = ["portrait", "square"] as const;

/** Home-page sections, in default order. `products` can't be hidden. */
export const SECTION_KEYS = ["cover", "intro", "categories", "products", "reviews", "trust"] as const;
export type SectionKey = (typeof SECTION_KEYS)[number];
export type Section = { key: SectionKey; visible: boolean };

export type StoreDesign = {
  font: (typeof FONTS)[number];
  radius: (typeof RADII)[number];
  buttons: (typeof BUTTONS)[number];
  cards: (typeof CARDS)[number];
  ratio: (typeof RATIOS)[number];
  sections: Section[];
};

export const DEFAULT_DESIGN: StoreDesign = {
  font: "theme",
  radius: "theme",
  buttons: "solid",
  cards: "grid2",
  ratio: "portrait",
  sections: SECTION_KEYS.map((key) => ({ key, visible: true })),
};

function pick<T extends readonly string[]>(list: T, v: unknown, fallback: T[number]): T[number] {
  return typeof v === "string" && (list as readonly string[]).includes(v) ? (v as T[number]) : fallback;
}

/**
 * Turn anything (the `stores.design` jsonb, a form field, a postMessage payload) into a valid design.
 * Unknown keys are dropped, bad values fall back to defaults, every section appears exactly once
 * (missing ones are appended in default order, visible), and `products` is always visible.
 */
export function parseDesign(raw: unknown): StoreDesign {
  let o: Record<string, unknown> = {};
  if (typeof raw === "string") {
    try {
      o = JSON.parse(raw) ?? {};
    } catch {
      o = {};
    }
  } else if (raw && typeof raw === "object") o = raw as Record<string, unknown>;

  const seen = new Set<SectionKey>();
  const sections: Section[] = [];
  if (Array.isArray(o.sections)) {
    for (const s of o.sections) {
      const key = (s as Section | null)?.key;
      if (!(SECTION_KEYS as readonly string[]).includes(key as string) || seen.has(key as SectionKey)) continue;
      seen.add(key as SectionKey);
      sections.push({ key: key as SectionKey, visible: key === "products" ? true : (s as Section).visible !== false });
    }
  }
  for (const key of SECTION_KEYS) if (!seen.has(key)) sections.push({ key, visible: true });

  return {
    font: pick(FONTS, o.font, DEFAULT_DESIGN.font),
    radius: pick(RADII, o.radius, DEFAULT_DESIGN.radius),
    buttons: pick(BUTTONS, o.buttons, DEFAULT_DESIGN.buttons),
    cards: pick(CARDS, o.cards, DEFAULT_DESIGN.cards),
    ratio: pick(RATIOS, o.ratio, DEFAULT_DESIGN.ratio),
    sections,
  };
}

/* ------------------------------------------------------------------ colour */

export function isHex(v: unknown): v is string {
  return typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v);
}

/** Text colour that reads on `hex`: whichever of near-black / white has the higher WCAG contrast (crossover ≈ L 0.18). */
export function readableOn(hex: string): "#111111" | "#ffffff" {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // contrast vs white = 1.05/(L+.05); vs #111111 (L≈0.0056) = (L+.05)/0.0556
  return (L + 0.05) / 0.0556 >= 1.05 / (L + 0.05) ? "#111111" : "#ffffff";
}

/* ----------------------------------------------------- applying to the page */

/** Data attributes for the storefront root `.sf`. Spread onto the element: `<div {...designAttrs(...)}>`. */
export function designAttrs(theme: ThemeKey, accent: string, d: StoreDesign) {
  return {
    "data-theme": theme,
    "data-accent": readableOn(accent) === "#111111" ? "light" : undefined,
    "data-font": d.font,
    "data-radius": d.radius,
    "data-buttons": d.buttons,
    "data-cards": d.cards,
    "data-ratio": d.ratio,
  } as const;
}

/** CSS variables for the root `.sf`. */
export function designStyle(accent: string) {
  return { "--accent": accent, "--accent-fg": readableOn(accent) } as Record<string, string>;
}

/** Inline order for a home-page section wrapper (wrappers sit in one flex column). */
export function sectionOrder(d: StoreDesign, key: SectionKey) {
  return Math.max(0, d.sections.findIndex((s) => s.key === key));
}
export function sectionVisible(d: StoreDesign, key: SectionKey) {
  return d.sections.find((s) => s.key === key)?.visible ?? true;
}

/** postMessage type the editor sends to the preview iframe. */
export const DESIGN_MESSAGE = "bayo:design";
export type DesignMessage = { type: typeof DESIGN_MESSAGE; theme: ThemeKey; accent: string; design: StoreDesign };

/**
 * Apply a design to an already rendered storefront, client side (the preview iframe).
 * `root` is the `.sf` element; section wrappers are `[data-section=<key>]` inside it.
 */
export function applyDesign(root: HTMLElement, theme: ThemeKey, accent: string, d: StoreDesign) {
  for (const [k, v] of Object.entries(designAttrs(theme, accent, d))) {
    if (v === undefined) root.removeAttribute(k);
    else root.setAttribute(k, v);
  }
  for (const [k, v] of Object.entries(designStyle(accent))) root.style.setProperty(k, v);
  root.querySelectorAll<HTMLElement>("[data-section]").forEach((el) => {
    const key = el.dataset.section as SectionKey;
    el.style.order = String(sectionOrder(d, key));
    el.hidden = !sectionVisible(d, key);
  });
}
