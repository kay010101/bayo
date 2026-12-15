"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth";
import { sql } from "@/lib/db";
import { latinDigits } from "@/i18n/format";
import { getI18n } from "@/i18n/server";

export type MarketingState = { ok?: string; error?: string; field?: "meta" | "tiktok" } | undefined;

// Same rules as the storefront's <Pixels> (src/app/s/[slug]/_ui/Pixels.tsx).
const META = /^\d{10,20}$/;
const TIKTOK = /^[A-Z0-9]{15,30}$/;

const raw = (v: FormDataEntryValue | null) => latinDigits(String(v ?? "")).trim().slice(0, 4000);

/** The Meta Pixel ID from what was pasted: the bare ID, or the whole base code (fbq('init', '…')). */
function metaId(v: string) {
  const fromCode = v.match(/fbq\(\s*['"]init['"]\s*,\s*['"](\d+)['"]/);
  return fromCode ? fromCode[1] : v.replace(/[\s-]/g, "");
}

/** The TikTok Pixel ID from what was pasted: the bare ID, or the whole base code (ttq.load('…')). */
function tiktokId(v: string) {
  const fromCode = v.match(/ttq\.load\(\s*['"]([A-Za-z0-9]+)['"]/);
  return (fromCode ? fromCode[1] : v.replace(/\s/g, "")).toUpperCase();
}

export async function saveMarketing(_: MarketingState, form: FormData): Promise<MarketingState> {
  const { store } = await requireOwner();
  const { m } = await getI18n();
  const t = m.merchant.marketing;
  const meta = metaId(raw(form.get("meta")));
  const tiktok = tiktokId(raw(form.get("tiktok")));
  if (meta && !META.test(meta)) return { error: t.metaInvalid, field: "meta" };
  if (tiktok && !TIKTOK.test(tiktok)) return { error: t.tiktokInvalid, field: "tiktok" };
  try {
    await sql`update stores set meta_pixel_id = ${meta}, tiktok_pixel_id = ${tiktok} where id = ${store.id}`;
  } catch {
    return { error: t.failed };
  }
  revalidatePath("/dashboard/settings");
  revalidatePath(`/s/${store.slug}`, "layout");
  return { ok: t.saved };
}
