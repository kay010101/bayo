/**
 * Arabic-capable text → SVG paths for the share cards (/og/*).
 *
 * next/og (satori) does not shape Arabic, and librsvg (inside sharp) would need system fonts we don't ship.
 * So text is shaped here with HarfBuzz (harfbuzzjs, wasm) using IBM Plex Sans Arabic from @fontsource,
 * and every glyph is written into the SVG as a <path>. No font is needed where the SVG is rasterised.
 *
 * Fontsource splits the family into subsets: the "arabic" file has Arabic + Kurdish letters but no Latin
 * letters, digits or ".", the "latin" file has those. Each character goes to the subset that has it, and a
 * small bidi pass (enough for one-line labels: product names, prices, store names) orders the runs.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { woffToSfnt } from "./woff";

type HB = typeof import("harfbuzzjs");
type HBFont = InstanceType<HB["Font"]>;

export type Weight = 400 | 600 | 700;
export type Dir = "rtl" | "ltr";

type Face = { key: string; font: HBFont; upem: number; paths: Map<number, string> };
type Pair = { arabic: Face; latin: Face };

/** One shaped glyph, in px, x from the left edge of the line, y offset (up is negative). */
type Glyph = { face: Face; gid: number; x: number; y: number };
export type Line = { glyphs: Glyph[]; width: number; px: number; text: string };

const WEIGHTS: Weight[] = [400, 600, 700];
const FONT_DIR = path.join(process.cwd(), "node_modules", "@fontsource", "ibm-plex-sans-arabic", "files");

// ---------------------------------------------------------------------------------------------------------
// Loading (once per server process)

let engine: Promise<TextEngine> | null = null;

/** The shared text engine. Rejects if HarfBuzz or the font files can't be loaded (callers fall back). */
export function textEngine(): Promise<TextEngine> {
  if (!engine) {
    engine = load().catch((e) => {
      engine = null; // try again on a later request (e.g. after a cold start hiccup)
      throw e;
    });
  }
  return engine;
}

async function load(): Promise<TextEngine> {
  const hb: HB = await import("harfbuzzjs");
  const faces = new Map<Weight, Pair>();
  await Promise.all(
    WEIGHTS.map(async (w) => {
      const [arabic, latin] = await Promise.all(
        (["arabic", "latin"] as const).map(async (subset) => {
          const woff = await readFile(path.join(FONT_DIR, `ibm-plex-sans-arabic-${subset}-${w}-normal.woff`));
          const face = new hb.Face(new hb.Blob(woffToSfnt(woff)));
          const font = new hb.Font(face);
          return { key: `${subset}-${w}`, font, upem: face.upem || 1000, paths: new Map<number, string>() } satisfies Face;
        }),
      );
      faces.set(w, { arabic, latin });
    }),
  );
  return new TextEngine(hb, faces);
}

// ---------------------------------------------------------------------------------------------------------
// Bidi (a compact take on UAX #9 for single lines, no explicit embeddings)

type Cls = "R" | "L" | "EN" | "CS" | "ET" | "N";

function classify(cp: number, ch: string): Cls {
  if ((cp >= 0x30 && cp <= 0x39) || (cp >= 0x660 && cp <= 0x669) || (cp >= 0x6f0 && cp <= 0x6f9)) return "EN";
  if (
    (cp >= 0x590 && cp <= 0x8ff) ||
    (cp >= 0xfb1d && cp <= 0xfdff) ||
    (cp >= 0xfe70 && cp <= 0xfefc) ||
    (cp >= 0x10e60 && cp <= 0x10eff) ||
    (cp >= 0x1ee00 && cp <= 0x1eeff)
  )
    return cp === 0x60c ? "CS" : cp === 0x66a ? "ET" : "R";
  if (cp === 0x2c || cp === 0x2e || cp === 0x3a || cp === 0x2f || cp === 0x66b || cp === 0x66c) return "CS";
  if (cp === 0x25 || cp === 0x24 || cp === 0x23 || cp === 0x2b || cp === 0xb0) return "ET";
  if (/[\p{L}\p{M}]/u.test(ch)) return "L";
  return "N";
}

/** Paragraph direction from the first strong letter (P2/P3), else the given default. */
export function textDir(text: string, fallback: Dir = "rtl"): Dir {
  for (const ch of text) {
    const c = classify(ch.codePointAt(0)!, ch);
    if (c === "R") return "rtl";
    if (c === "L") return "ltr";
  }
  return fallback;
}

/**
 * Embedding level per code point. Differences from full UAX #9, on purpose:
 * a number after Latin letters stays with them ("iPhone 15" keeps its order inside Arabic text).
 */
function levels(cls: Cls[], base: 0 | 1): number[] {
  const n = cls.length;
  const c = cls.slice();
  // W4: a single separator between two numbers joins them ("15,000").
  for (let i = 1; i < n - 1; i++) if (c[i] === "CS" && c[i - 1] === "EN" && c[i + 1] === "EN") c[i] = "EN";
  // W5: terminators next to numbers join them ("25%").
  for (let i = 0; i < n; i++) {
    if (c[i] !== "ET") continue;
    let j = i;
    while (j < n && c[j] === "ET") j++;
    if ((i > 0 && c[i - 1] === "EN") || (j < n && c[j] === "EN")) for (let k = i; k < j; k++) c[k] = "EN";
    i = j - 1;
  }
  // Numbers take the direction of the last strong letter before them (sos = paragraph direction).
  const eff: ("R" | "L" | null)[] = new Array(n).fill(null);
  const isNum: boolean[] = new Array(n).fill(false);
  let last: "R" | "L" = base ? "R" : "L";
  for (let i = 0; i < n; i++) {
    if (c[i] === "R" || c[i] === "L") last = eff[i] = c[i] as "R" | "L";
    else if (c[i] === "EN") {
      eff[i] = last;
      isNum[i] = true;
    }
  }
  // N1/N2: neutrals between two equal directions take it, else the paragraph direction.
  const out: number[] = new Array(n);
  for (let i = 0; i < n; i++) {
    let d = eff[i];
    if (!d) {
      let j = i;
      while (j < n && !eff[j]) j++;
      const before = i > 0 ? eff[i - 1]! : base ? "R" : "L";
      const after = j < n ? eff[j]! : base ? "R" : "L";
      d = before === after ? before : base ? "R" : "L";
      for (let k = i; k < j; k++) eff[k] = d;
      for (let k = i; k < j; k++) out[k] = d === "R" ? 1 : base ? 2 : 0;
      i = j - 1;
      continue;
    }
    if (base === 0) out[i] = d === "R" ? (isNum[i] ? 2 : 1) : 0;
    else out[i] = d === "R" && !isNum[i] ? 1 : 2;
  }
  return out;
}

/** L2: reverse runs from the highest level down to the lowest odd level. */
function reorder<T extends { level: number }>(runs: T[]): T[] {
  const out = runs.slice();
  if (!out.length) return out;
  const max = Math.max(...out.map((r) => r.level));
  const minOdd = Math.min(...out.map((r) => (r.level % 2 ? r.level : r.level + 1)));
  for (let lvl = max; lvl >= minOdd; lvl--) {
    for (let i = 0; i < out.length; ) {
      if (out[i].level < lvl) {
        i++;
        continue;
      }
      let j = i;
      while (j < out.length && out[j].level >= lvl) j++;
      out.splice(i, j - i, ...out.slice(i, j).reverse());
      i = j;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------

/** Strip controls and bidi overrides (we do our own ordering), collapse whitespace. */
export function cleanText(s: string): string {
  return s
    .replace(/[\u0000-\u001f\u007f-\u009f‎‏‪-‮⁦-⁩﻿]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const round = (v: number) => Math.round(v * 100) / 100;

export class TextEngine {
  private hb: HB;
  private faces: Map<Weight, Pair>;
  constructor(hb: HB, faces: Map<Weight, Pair>) {
    this.hb = hb;
    this.faces = faces;
  }

  /** Shape one line (no wrapping). */
  layout(input: string, px: number, weight: Weight, dir?: Dir): Line {
    const text = cleanText(input);
    const pair = this.faces.get(weight)!;
    const chars = Array.from(text);
    if (!chars.length) return { glyphs: [], width: 0, px, text };
    const base: 0 | 1 = (dir ?? textDir(text)) === "rtl" ? 1 : 0;
    const cps = chars.map((ch) => ch.codePointAt(0)!);
    const cls = chars.map((ch, i) => classify(cps[i], ch));
    const lv = levels(cls, base);

    // Pick a subset per character: the one that has it, preferring Arabic in RTL runs, Latin in LTR runs.
    // Neutrals (spaces, joiners, punctuation) stay with the previous character's subset when it has them.
    const has = (f: Face, cp: number) => f.font.glyph(cp) !== undefined;
    const pick: Face[] = new Array(chars.length);
    for (let i = 0; i < chars.length; i++) {
      const cp = cps[i];
      const first = lv[i] % 2 ? pair.arabic : pair.latin;
      const second = first === pair.arabic ? pair.latin : pair.arabic;
      const prev = i > 0 ? pick[i - 1] : null;
      if ((cls[i] === "N" || cls[i] === "CS") && prev && lv[i - 1] === lv[i] && has(prev, cp)) pick[i] = prev;
      else pick[i] = has(first, cp) ? first : has(second, cp) ? second : first;
    }

    // Runs of equal level and subset, shaped separately, then put in visual order.
    type Run = { level: number; face: Face; text: string };
    const runs: Run[] = [];
    for (let i = 0; i < chars.length; i++) {
      const last = runs[runs.length - 1];
      if (last && last.level === lv[i] && last.face === pick[i]) last.text += chars[i];
      else runs.push({ level: lv[i], face: pick[i], text: chars[i] });
    }

    const glyphs: Glyph[] = [];
    let x = 0;
    for (const run of reorder(runs)) {
      const scale = px / run.face.upem;
      const buf = new this.hb.Buffer();
      buf.addText(run.text);
      buf.setDirection(run.level % 2 ? this.hb.Direction.RTL : this.hb.Direction.LTR);
      buf.guessSegmentProperties();
      this.hb.shape(run.face.font, buf);
      for (const g of buf.getGlyphInfosAndPositions()) {
        glyphs.push({ face: run.face, gid: g.codepoint, x: x + (g.xOffset ?? 0) * scale, y: -(g.yOffset ?? 0) * scale });
        x += (g.xAdvance ?? 0) * scale;
      }
    }
    return { glyphs, width: x, px, text };
  }

  /** Width in px of one line of text. */
  measure(text: string, px: number, weight: Weight, dir?: Dir): number {
    return this.layout(text, px, weight, dir).width;
  }

  /** One line that fits maxWidth, cut with "…" if needed. */
  fit(text: string, px: number, weight: Weight, maxWidth: number, dir?: Dir): Line {
    return this.wrap(text, px, weight, maxWidth, 1, dir)[0] ?? this.layout("", px, weight, dir);
  }

  /** Greedy word wrap to at most maxLines; the last line ends in "…" when text is left over. */
  wrap(input: string, px: number, weight: Weight, maxWidth: number, maxLines: number, dir?: Dir): Line[] {
    const text = cleanText(input);
    const d = dir ?? textDir(text);
    const words = text.split(" ").filter(Boolean);
    const lines: Line[] = [];
    let i = 0;
    while (i < words.length && lines.length < maxLines) {
      const isLast = lines.length === maxLines - 1;
      let cur = words[i];
      let line = this.layout(cur, px, weight, d);
      // A single word wider than the box: cut it by characters.
      if (line.width > maxWidth) {
        line = this.ellipsize(cur, px, weight, maxWidth, d);
        lines.push(line);
        i++;
        if (!isLast) continue;
        break;
      }
      let j = i + 1;
      while (j < words.length) {
        const next = this.layout(`${cur} ${words[j]}`, px, weight, d);
        if (next.width > maxWidth) break;
        cur = `${cur} ${words[j]}`;
        line = next;
        j++;
      }
      if (isLast && j < words.length) line = this.ellipsize(`${cur} ${words.slice(j).join(" ")}`, px, weight, maxWidth, d);
      lines.push(line);
      i = j;
    }
    return lines;
  }

  /** Longest prefix of `text` (whole words when possible) that fits with a trailing "…". */
  private ellipsize(text: string, px: number, weight: Weight, maxWidth: number, dir: Dir): Line {
    const words = text.split(" ");
    for (let k = words.length - 1; k >= 1; k--) {
      const l = this.layout(`${words.slice(0, k).join(" ")}…`, px, weight, dir);
      if (l.width <= maxWidth) return l;
    }
    const chars = Array.from(words[0]);
    for (let k = chars.length - 1; k >= 1; k--) {
      const l = this.layout(`${chars.slice(0, k).join("")}…`, px, weight, dir);
      if (l.width <= maxWidth) return l;
    }
    return this.layout("…", px, weight, dir);
  }

  /**
   * SVG for a line. `x` is where the line is anchored: its left edge ("left"), right edge ("right") or middle.
   * `baseline` is the y of the text baseline.
   */
  svg(line: Line, x: number, baseline: number, anchor: "left" | "right" | "center", fill: string, extra = ""): string {
    if (!line.glyphs.length) return "";
    const left = anchor === "left" ? x : anchor === "right" ? x - line.width : x - line.width / 2;
    let out = `<g fill="${fill}"${extra ? ` ${extra}` : ""}>`;
    for (const g of line.glyphs) {
      const d = this.path(g.face, g.gid);
      if (!d) continue;
      const s = Math.round((line.px / g.face.upem) * 1e6) / 1e6;
      out += `<path transform="matrix(${s} 0 0 ${-s} ${round(left + g.x)} ${round(baseline + g.y)})" d="${d}"/>`;
    }
    return `${out}</g>`;
  }

  private path(face: Face, gid: number): string {
    let d = face.paths.get(gid);
    if (d === undefined) {
      d = face.font.glyphToPath(gid);
      face.paths.set(gid, d);
    }
    return d;
  }
}
