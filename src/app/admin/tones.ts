/**
 * Badge colours shared by server pages and client forms.
 * Soft fills with dark text in light mode; deep fills with light text in dark mode.
 * Same values as the merchant dashboard's TONE map (src/app/dashboard/_ui/kit.tsx): keep the two in step,
 * so a status has one colour everywhere. Every pair is ≥ 6.5:1 in light and ≥ 8.5:1 in dark.
 */
export const TONES = {
  good: "bg-[#e3f4ec] text-[#17603f] dark:bg-[#123325] dark:text-[#8fe0b6]",
  warn: "bg-[#fff3c4] text-[#5c4300] dark:bg-[#33290a] dark:text-[#ffe08a]",
  bad: "bg-[#fbe4e8] text-[#7d1426] dark:bg-[#3a1520] dark:text-[#ffc2cb]",
  info: "bg-[#ebe6ff] text-[#2c1499] dark:bg-[#231a4d] dark:text-[#d6ccff]",
  sky: "bg-[#e0f0fb] text-[#0b4a6f] dark:bg-[#0f2b3d] dark:text-[#a9d9f5]",
  neutral: "bg-chip text-[#4d4663] dark:text-[#c9c3d9]",
} as const;
export type Tone = keyof typeof TONES;

/** Every badge in the admin: same height, radius and weight; the words carry the meaning, colour is a second cue. */
export const badgeCls = "inline-flex items-center gap-1.5 rounded-full px-2.5 h-6 text-xs font-semibold whitespace-nowrap";

/** Success text: the ok token is 4.3:1 on white, so light mode uses the darker green from the badges (6.2:1). */
export const okText = "text-[#14653f] dark:text-ok";

/** One stroke style for every admin icon: 1.8px, round caps and joins, 24 viewBox. */
export const iconProps = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

/** Tables: one density and one header style on every admin page. The header sticks while the page scrolls (xl+). */
export const tableWrap = "hidden md:block panel overflow-x-auto xl:overflow-visible";
export const tableCls = "w-full text-sm border-separate border-spacing-0";
export const thCls =
  "sticky top-0 z-10 bg-surface text-xs font-medium text-muted px-4 py-3 whitespace-nowrap shadow-[inset_0_-1px_0_var(--color-line)] first:rounded-ss-[27px] last:rounded-se-[27px]";
/** Body cells: hairline between rows (border-separate needs it on the cells), none after the last row. */
export const tdCls =
  "px-4 py-3.5 align-middle border-b border-line group-last/row:border-b-0 transition-colors duration-(--dur-fast) group-hover/row:bg-chip/50 motion-reduce:transition-none group-last/row:first:rounded-es-[27px] group-last/row:last:rounded-ee-[27px]";
/** Row hover is painted on the cells so the last row keeps the panel's rounded corners. */
export const trCls = "group/row";

/** Links inside lists and tables: quiet until hovered, never colour alone. */
export const rowLink = "font-semibold underline decoration-transparent underline-offset-4 hover:decoration-current transition-[text-decoration-color] duration-(--dur-fast)";

/** A panel that is one big link (phone cards): lifts on hover, presses on tap. */
export const cardLift =
  "transition-[translate,box-shadow,scale] duration-(--dur-base) ease-(--ease-soft) hover:-translate-y-0.5 hover:shadow-lift active:scale-[0.99] motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100";
