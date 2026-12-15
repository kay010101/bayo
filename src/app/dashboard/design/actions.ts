"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth";
import { isUuid, sql } from "@/lib/db";
import { getI18n } from "@/i18n/server";
import { isHex, isTheme, parseDesign } from "@/lib/store-design";

export type DesignResult = { ok?: string; error?: string } | undefined;

/** Refresh every page that shows the store's look: the storefront (all its pages) and the dashboard. */
function refresh(slug: string) {
  revalidatePath(`/s/${slug}`, "layout");
  revalidatePath("/dashboard", "layout");
}

/**
 * Save the whole look in one write: theme, button colour and the design options (font, corners, buttons,
 * product layout, photo shape, home sections). Called straight from the editor (not a form), so every value
 * is re-checked here: never trust the client.
 */
export async function saveDesign(input: { theme: unknown; accent: unknown; design: unknown }): Promise<DesignResult> {
  const { store } = await requireOwner();
  const { m } = await getI18n();
  const raw = input && typeof input === "object" ? input : { theme: null, accent: null, design: null };
  if (!isTheme(raw.theme)) return { error: m.merchant.errors.theme };
  if (!isHex(raw.accent)) return { error: m.merchant.errors.accent };
  // parseDesign drops unknown keys and bad values, keeps every section exactly once and `products` visible.
  const design = parseDesign(raw.design);
  try {
    await sql`update stores set theme = ${raw.theme}, accent = ${raw.accent.toLowerCase()}, design = ${sql.json(design)}
      where id = ${store.id}`;
  } catch {
    return { error: m.merchant.design.failed };
  }
  refresh(store.slug);
  return { ok: m.merchant.design.saved };
}

/** Cover photo (stores.cover_image_id): the uploader's hidden input, empty to remove it. */
export async function saveCover(_: DesignResult, form: FormData): Promise<DesignResult> {
  const { store } = await requireOwner();
  const { m } = await getI18n();
  const cover =
    String(form.get("cover") ?? "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .find(isUuid) ?? null;
  if (cover) {
    const [own] = await sql`select 1 from images where id = ${cover} and store_id = ${store.id}`;
    if (!own) return { error: m.merchant.errors.imageNotYours };
  }
  await sql`update stores set cover_image_id = ${cover} where id = ${store.id}`;
  refresh(store.slug);
  return { ok: m.merchant.design.media.coverSaved };
}
