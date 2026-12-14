// Pure helpers (safe in client components): statuses, periods and the ?s=&q=&range= filter.
import { latinDigits } from "@/i18n/format";

export const STATUSES = ["new", "confirmed", "shipped", "delivered", "cancelled"] as const;
export type Status = (typeof STATUSES)[number];
export const isStatus = (v: unknown): v is Status => typeof v === "string" && (STATUSES as readonly string[]).includes(v);

export const RANGES = ["today", "7d", "30d", "all"] as const;
export type Range = (typeof RANGES)[number];
export const RANGE_DAYS: Record<Range, number | null> = { today: 1, "7d": 7, "30d": 30, all: null };

export type OrderFilter = { status: Status | ""; q: string; range: Range };

type Params = { s?: string | string[]; q?: string | string[]; range?: string | string[] };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export function parseFilter(p: Params): OrderFilter {
  const s = one(p.s);
  const r = one(p.range);
  return {
    status: isStatus(s) ? s : "",
    // Arabic/Kurdish digits become 0-9 so a phone typed on any keyboard matches.
    q: latinDigits(one(p.q)).replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 60),
    range: (RANGES as readonly string[]).includes(r) ? (r as Range) : "all",
  };
}

/** Query string for a filter (empty values and the defaults are left out). */
export function filterQuery(f: Partial<OrderFilter>) {
  const u = new URLSearchParams();
  if (f.status) u.set("s", f.status);
  if (f.q) u.set("q", f.q);
  if (f.range && f.range !== "all") u.set("range", f.range);
  const s = u.toString();
  return s ? `?${s}` : "";
}
