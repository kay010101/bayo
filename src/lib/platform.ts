import { cache } from "react";
import { connection } from "next/server";
import { sql, type Store } from "./db";

export type Announcement = { text: string; active: boolean };
export type PlatformSettings = {
  signups_open: boolean;
  trial_days: number;
  price_basic: number;
  price_pro: number;
  support_whatsapp: string;
  announcement: Announcement;
};

const DEFAULTS: PlatformSettings = {
  signups_open: true,
  trial_days: 14,
  price_basic: 15000,
  price_pro: 30000,
  support_whatsapp: "",
  announcement: { text: "", active: false },
};

/** One read per request. */
export const getSettings = cache(async (): Promise<PlatformSettings> => {
  await connection(); // settings change at runtime, so pages that read them render per request
  const rows = await sql<{ key: string; value: unknown }[]>`select key, value from platform_settings`;
  const out = { ...DEFAULTS } as Record<string, unknown>;
  for (const r of rows) if (r.key in DEFAULTS) out[r.key] = r.value;
  return out as PlatformSettings;
});

/** Plan keys. Show them with m.common.plans[plan] (src/i18n/messages/common). */
export const PLAN_KEYS = ["trial", "basic", "pro"] as const;
export type Plan = (typeof PLAN_KEYS)[number];

export type Access =
  | { state: "open"; kind: "trial" | "paid"; endsAt: Date | null; daysLeft: number | null }
  | { state: "trial_expired"; endsAt: Date }
  | { state: "plan_expired"; endsAt: Date }
  | { state: "suspended"; reason: string };

const dayMs = 86_400_000;

/** Whether a store may sell right now, and why not. */
export function storeAccess(store: Pick<Store, "status" | "suspended_reason" | "plan" | "trial_ends_at" | "plan_ends_at">): Access {
  if (store.status === "suspended") return { state: "suspended", reason: store.suspended_reason };
  if (store.plan === "trial") {
    const end = new Date(store.trial_ends_at);
    if (end.getTime() < Date.now()) return { state: "trial_expired", endsAt: end };
    return { state: "open", kind: "trial", endsAt: end, daysLeft: Math.ceil((end.getTime() - Date.now()) / dayMs) };
  }
  if (!store.plan_ends_at) return { state: "open", kind: "paid", endsAt: null, daysLeft: null };
  const end = new Date(store.plan_ends_at);
  if (end.getTime() < Date.now()) return { state: "plan_expired", endsAt: end };
  return { state: "open", kind: "paid", endsAt: end, daysLeft: Math.ceil((end.getTime() - Date.now()) / dayMs) };
}
