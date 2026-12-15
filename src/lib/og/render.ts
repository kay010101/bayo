/**
 * Share cards (Open Graph images), 1200×630: drawn as one SVG (shapes + text as glyph paths from text.ts),
 * rasterised by sharp, with photos composited on top. Pure: no database, no request objects.
 */
import sharp, { type OverlayOptions } from "sharp";
import type { Locale } from "@/i18n/config";
import { textDir, textEngine, type Dir, type Line, type TextEngine } from "./text";

export const W = 1200;
export const H = 630;

const C = {
  bg: "#F5F3FA",
  ink: "#1C1433",
  muted: "#6B6480",
  line: "#DCD7E8",
  tag: "#FFD43B",
  onTag: "#1C1433",
  bayo: "#4F2BF5",
  white: "#FFFFFF",
};

/** Brand name as the app writes it per language (src/i18n messages: dashboard.brand.name). */
const BRAND: Record<Locale, string> = { ar: "بايو", ckb: "بایۆ", bad: "بایۆ", en: "Bayo" };

export type CardStore = {
  name: string;
  tagline: string;
  accent: string;
  logo: Buffer | null;
  locale: Locale;
  /** false for plans that hide "made with Bayo". */
  branding: boolean;
};
export type ProductCard = { store: CardStore; name: string; price: string; compare: string | null; photo: Buffer | null };
export type StoreCard = { store: CardStore; thumbs: Buffer[] };

export type Encoded = { body: Buffer; type: "image/png" | "image/jpeg" };

const LIMIT = { limitInputPixels: 50_000_000, failOn: "none" as const };

// ---------------------------------------------------------------------------------------------------------
// Small helpers

const hexOk = (v: string) => (/^#[0-9a-f]{6}$/i.test(v) ? v : C.bayo);

/** Black or white, whichever reads on the colour (same rule as the storefront's --accent-fg). */
function readableOn(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45 ? "#111111" : "#ffffff";
}

/** `a` laid over `b` at the given opacity, as an opaque hex colour. */
function mix(a: string, b: string, t: number) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(((pa >> s) & 255) * t + ((pb >> s) & 255) * (1 - t));
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, "0")}`;
}

/** x of a box `w` wide that sits `offset` px from the reading-start edge. */
const fromStart = (dir: Dir, offset: number, w: number) => (dir === "rtl" ? W - offset - w : offset);

/** A rect path with its own radius per corner: tl, tr, br, bl. */
function roundRect(x: number, y: number, w: number, h: number, [tl, tr, br, bl]: [number, number, number, number]) {
  return (
    `M${x + tl},${y}H${x + w - tr}A${tr},${tr} 0 0 1 ${x + w},${y + tr}V${y + h - br}A${br},${br} 0 0 1 ${x + w - br},${y + h}` +
    `H${x + bl}A${bl},${bl} 0 0 1 ${x},${y + h - bl}V${y + tl}A${tl},${tl} 0 0 1 ${x + tl},${y}Z`
  );
}

/** The price tag: yellow, punched hole on the reading-start side, rounder there, tilted −2°. */
function tagSvg(te: TextEngine, price: Line, x: number, y: number, h: number, dir: Dir, bg: string) {
  const padStart = h * 0.3;
  const hole = h * 0.13;
  const gap = h * 0.22;
  const padEnd = h * 0.34;
  const w = padStart + hole * 2 + gap + price.width + padEnd;
  const big = h * 0.36;
  const small = h * 0.16;
  const radii: [number, number, number, number] = dir === "rtl" ? [small, big, big, small] : [big, small, small, big];
  const holeCx = dir === "rtl" ? x + w - padStart - hole : x + padStart + hole;
  const textX = dir === "rtl" ? holeCx - hole - gap : holeCx + hole + gap;
  const baseline = y + h / 2 + price.px * 0.36;
  const cx = x + w / 2;
  const cy = y + h / 2;
  return {
    w,
    svg:
      `<g transform="rotate(-2 ${cx} ${cy})">` +
      `<path d="${roundRect(x, y + 6, w, h, radii)}" fill="${C.onTag}" opacity="0.10"/>` +
      `<path d="${roundRect(x, y, w, h, radii)}" fill="${C.tag}"/>` +
      `<circle cx="${holeCx}" cy="${cy}" r="${hole}" fill="${bg}" stroke="${C.onTag}" stroke-width="${Math.max(2, h * 0.04)}"/>` +
      te.svg(price, textX, baseline, dir === "rtl" ? "right" : "left", C.onTag) +
      `</g>`,
  };
}

/** The Bayo mark: a small tilted price tag with its hole, then the brand name. */
function bayoMark(te: TextEngine, locale: Locale, dir: Dir, offset: number, baseline: number, color: string, size = 26) {
  const icon = size * 1.15;
  const name = te.layout(BRAND[locale], size, 700, dir);
  const total = icon + size * 0.4 + name.width;
  const x0 = fromStart(dir, offset, total);
  const iconX = dir === "rtl" ? x0 + total - icon : x0;
  const iconY = baseline - size * 0.82;
  const radii: [number, number, number, number] = [icon * 0.28, icon * 0.5, icon * 0.5, icon * 0.28];
  const nameX = dir === "rtl" ? iconX - size * 0.4 : iconX + icon + size * 0.4;
  return (
    `<g transform="rotate(-6 ${iconX + icon / 2} ${iconY + icon / 2})">` +
    `<path d="${roundRect(iconX, iconY, icon, icon, radii)}" fill="${C.tag}"/>` +
    `<circle cx="${iconX + icon / 2}" cy="${iconY + icon / 2}" r="${icon * 0.14}" fill="${C.bg}" stroke="${C.onTag}" stroke-width="1.5"/></g>` +
    te.svg(name, nameX, baseline, dir === "rtl" ? "right" : "left", color)
  );
}

/** Photo cropped to a box (focusing on the interesting part), with rounded corners or as a circle. */
async function photoLayer(buf: Buffer, w: number, h: number, radius: number, fit: "cover" | "contain" = "cover") {
  const img = await sharp(buf, LIMIT)
    .rotate()
    .resize(w, h, { fit, position: fit === "cover" ? sharp.strategy.attention : "centre", background: C.white })
    .flatten({ background: C.white })
    .toBuffer();
  const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" rx="${radius}" ry="${radius}"/></svg>`);
  return sharp(img).ensureAlpha().composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
}

/** Store logo in a circle on a white plate, ringed in the store's accent; a lettered disc when there's no logo. */
async function logoBits(te: TextEngine, store: CardStore, x: number, y: number, d: number, dir: Dir) {
  const accent = hexOk(store.accent);
  const cx = x + d / 2;
  const cy = y + d / 2;
  let svg = `<circle cx="${cx}" cy="${cy}" r="${d / 2 + d * 0.07}" fill="none" stroke="${accent}" stroke-width="${Math.max(3, d * 0.045)}"/>`;
  let layer: OverlayOptions | null = null;
  if (store.logo) {
    try {
      const input = await photoLayer(store.logo, Math.round(d), Math.round(d), d / 2, "contain");
      svg += `<circle cx="${cx}" cy="${cy}" r="${d / 2}" fill="${C.white}"/>`;
      layer = { input, left: Math.round(x), top: Math.round(y) };
    } catch {
      layer = null;
    }
  }
  if (!layer) {
    const first = Array.from(store.name.trim())[0] ?? "";
    const letter = te.layout(first, d * 0.46, 700, dir);
    svg += `<circle cx="${cx}" cy="${cy}" r="${d / 2}" fill="${accent}"/>` + te.svg(letter, cx, cy + d * 0.16, "center", readableOn(accent));
  }
  return { svg, layer };
}

function svgDoc(body: string, bg: string, accent: string) {
  // A soft wash of the store's accent in one corner, so cards of different stores don't all look the same.
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">` +
    `<defs><radialGradient id="wash" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="${accent}" stop-opacity="0.16"/>` +
    `<stop offset="1" stop-color="${accent}" stop-opacity="0"/></radialGradient>` +
    `<filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="18"/></filter></defs>` +
    `<rect width="${W}" height="${H}" fill="${bg}"/>` +
    body +
    `</svg>`
  );
}

async function encode(svg: string, layers: OverlayOptions[]): Promise<Encoded> {
  const flat = await sharp(Buffer.from(svg)).composite(layers).flatten({ background: C.bg }).toBuffer();
  return { body: await sharp(flat).png({ compressionLevel: 9, palette: true, quality: 92, effort: 8, dither: 0.6 }).toBuffer(), type: "image/png" };
}

// ---------------------------------------------------------------------------------------------------------
// Cards

export async function renderProductCard(p: ProductCard): Promise<Encoded> {
  const te = await textEngine();
  const { store } = p;
  const dir: Dir = store.locale === "en" ? "ltr" : "rtl";
  const end = dir === "rtl" ? "right" : "left";
  const accent = hexOk(store.accent);
  const layers: OverlayOptions[] = [];
  let body = "";

  // Photo on the reading-end side.
  const ph = { w: 540, h: H - 72, r: 40 };
  const phX = dir === "rtl" ? 36 : W - 36 - ph.w;
  body += `<circle cx="${dir === "rtl" ? W - 40 : 40}" cy="${H + 40}" r="420" fill="url(#wash)"/>`;
  body += `<rect x="${phX + 6}" y="${36 + 14}" width="${ph.w - 12}" height="${ph.h - 10}" rx="${ph.r}" fill="${C.ink}" opacity="0.16" filter="url(#soft)"/>`;
  let photoOk = false;
  if (p.photo) {
    try {
      layers.push({ input: await photoLayer(p.photo, ph.w, ph.h, ph.r), left: phX, top: 36 });
      photoOk = true;
    } catch {
      photoOk = false;
    }
  }
  if (!photoOk) {
    body += `<rect x="${phX}" y="36" width="${ph.w}" height="${ph.h}" rx="${ph.r}" fill="${mix(accent, C.bg, 0.16)}"/>`;
    const name = te.fit(store.name, 44, 700, ph.w - 80);
    body += te.svg(name, phX + ph.w / 2, 36 + ph.h / 2 + 16, "center", C.ink, `opacity="0.35"`);
  }

  // Text column on the reading-start side.
  const colStart = 76;
  const colW = W - 36 - ph.w - 40 - colStart;
  const startX = dir === "rtl" ? W - colStart : colStart;

  // Header: logo + store name.
  const d = 72;
  const logoX = fromStart(dir, colStart, d);
  const logo = await logoBits(te, store, logoX, 70, d, dir);
  body += logo.svg;
  if (logo.layer) layers.push(logo.layer);
  const storeName = te.fit(store.name, 30, 600, colW - d - 24, textDir(store.name, dir));
  body += te.svg(storeName, dir === "rtl" ? startX - d - 24 : startX + d + 24, 70 + d / 2 + 11, end, C.ink);

  // Product name, up to 2 lines.
  const nameLines = te.wrap(p.name, 60, 700, colW, 2, textDir(p.name, dir));
  const lh = 84;
  let y = nameLines.length > 1 ? 248 : 290;
  for (const l of nameLines) {
    body += te.svg(l, startX, y, end, C.ink);
    y += lh;
  }

  // Price tag, and under it the old price struck through when there is one.
  const price = te.layout(p.price, 50, 700, dir);
  const tagH = 90;
  const tagY = y - lh + 40;
  const tagW = price.width + tagH * 1.42;
  body += tagSvg(te, price, fromStart(dir, colStart, tagW), tagY, tagH, dir, C.bg).svg;
  if (p.compare) {
    const old = te.layout(p.compare, 30, 400, dir);
    const oy = tagY + tagH + 44;
    const ox = fromStart(dir, colStart + 8, old.width);
    body += te.svg(old, ox, oy, "left", C.muted);
    body += `<line x1="${ox - 3}" y1="${oy - 10}" x2="${ox + old.width + 3}" y2="${oy - 10}" stroke="${C.muted}" stroke-width="3" stroke-linecap="round"/>`;
  }

  if (store.branding) body += bayoMark(te, store.locale, dir, colStart, H - 62, C.muted);
  return encode(svgDoc(body, C.bg, accent), layers);
}

export async function renderStoreCard(s: StoreCard): Promise<Encoded> {
  const te = await textEngine();
  const { store } = s;
  const dir: Dir = store.locale === "en" ? "ltr" : "rtl";
  const end = dir === "rtl" ? "right" : "left";
  const accent = hexOk(store.accent);
  const layers: OverlayOptions[] = [];
  let body = `<circle cx="${dir === "rtl" ? 60 : W - 60}" cy="-40" r="460" fill="url(#wash)"/>`;
  const margin = 72;
  const thumbs = s.thumbs.slice(0, 4);

  if (!thumbs.length) {
    // No products yet: logo, name and tagline centred.
    const d = 168;
    const logo = await logoBits(te, store, W / 2 - d / 2, 120, d, dir);
    body += logo.svg;
    if (logo.layer) layers.push(logo.layer);
    body += te.svg(te.fit(store.name, 72, 700, W - 2 * margin), W / 2, 120 + d + 110, "center", C.ink);
    if (store.tagline) body += te.svg(te.fit(store.tagline, 34, 400, W - 2 * margin), W / 2, 120 + d + 170, "center", C.muted);
  } else {
    const d = 128;
    const logo = await logoBits(te, store, fromStart(dir, margin, d), 60, d, dir);
    body += logo.svg;
    if (logo.layer) layers.push(logo.layer);
    const textOffset = margin + d + 36;
    const textX = dir === "rtl" ? W - textOffset : textOffset;
    const textW = W - textOffset - margin;
    const name = te.fit(store.name, 62, 700, textW);
    if (store.tagline) {
      body += te.svg(name, textX, 60 + 66, end, C.ink);
      body += te.svg(te.fit(store.tagline, 30, 400, textW), textX, 60 + 116, end, C.muted);
    } else body += te.svg(name, textX, 60 + d / 2 + 22, end, C.ink);

    // Up to 4 product photos in reading order.
    const gap = 24;
    const tw = Math.floor((W - 2 * margin - 3 * gap) / 4);
    const th = 300;
    const ty = 236;
    for (let i = 0; i < thumbs.length; i++) {
      const x = fromStart(dir, margin + i * (tw + gap), tw);
      body += `<rect x="${x + 4}" y="${ty + 10}" width="${tw - 8}" height="${th - 6}" rx="28" fill="${C.ink}" opacity="0.14" filter="url(#soft)"/>`;
      try {
        layers.push({ input: await photoLayer(thumbs[i], tw, th, 28), left: x, top: ty });
      } catch {
        body += `<rect x="${x}" y="${ty}" width="${tw}" height="${th}" rx="28" fill="${mix(accent, C.bg, 0.16)}"/>`;
      }
    }
  }

  if (store.branding) body += bayoMark(te, store.locale, dir, margin, H - 34, C.muted, 24);
  return encode(svgDoc(body, C.bg, accent), layers);
}

/** Plain Bayo card: paused/suspended stores, missing products. Needs the text engine. */
export async function renderBayoCard(locale: Locale): Promise<Encoded> {
  const te = await textEngine();
  const dir: Dir = locale === "en" ? "ltr" : "rtl";
  const name = te.layout(BRAND[locale], 150, 700, dir);
  const icon = 150;
  const gap = 48;
  const total = icon + gap + name.width;
  const x0 = (W - total) / 2;
  const iconX = dir === "rtl" ? x0 + total - icon : x0;
  const nameX = dir === "rtl" ? iconX - gap : iconX + icon + gap;
  const body = bigTag(iconX, H / 2 - icon / 2 - 10, icon) + te.svg(name, nameX, H / 2 + 52, dir === "rtl" ? "right" : "left", C.white);
  return encode(plainDoc(body), []);
}

/** Last resort with no text at all (HarfBuzz or fonts unavailable): the tag mark on Bayo violet. */
export async function renderMarkOnly(): Promise<Encoded> {
  return encode(plainDoc(bigTag(W / 2 - 110, H / 2 - 110, 220)), []);
}

function bigTag(x: number, y: number, s: number) {
  return (
    `<g transform="rotate(-6 ${x + s / 2} ${y + s / 2})">` +
    `<path d="${roundRect(x, y + 10, s, s, [s * 0.28, s * 0.5, s * 0.5, s * 0.28])}" fill="#000" opacity="0.18"/>` +
    `<path d="${roundRect(x, y, s, s, [s * 0.28, s * 0.5, s * 0.5, s * 0.28])}" fill="${C.tag}"/>` +
    `<circle cx="${x + s / 2}" cy="${y + s / 2}" r="${s * 0.13}" fill="${C.bayo}" stroke="${C.onTag}" stroke-width="${s * 0.03}"/></g>`
  );
}

function plainDoc(body: string) {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">` +
    `<defs><radialGradient id="g" cx="0.85" cy="0.1" r="0.9"><stop offset="0" stop-color="#7B5CFF"/><stop offset="1" stop-color="${C.bayo}"/></radialGradient></defs>` +
    `<rect width="${W}" height="${H}" fill="url(#g)"/>${body}</svg>`
  );
}

/** Fallback when text can't be drawn: the product photo alone, cropped to 1200×630. */
export async function renderPhotoOnly(photo: Buffer): Promise<Encoded> {
  const body = await sharp(photo, LIMIT)
    .rotate()
    .resize(W, H, { fit: "cover", position: sharp.strategy.attention })
    .flatten({ background: C.white })
    .jpeg({ quality: 84, mozjpeg: true })
    .toBuffer();
  return { body, type: "image/jpeg" };
}

