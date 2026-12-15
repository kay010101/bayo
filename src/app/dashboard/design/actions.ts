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
export async function saveDesign(input: { theme: unknown; accent: unknown; design: unknown; cover?: unknown }): Promise<DesignResult> {
  const { store } = await requireOwner();
  const { m } = await getI18n();
  const raw: { theme: unknown; accent: unknown; design: unknown; cover?: unknown } =
    input && typeof input === "object" ? input : { theme: null, accent: null, design: null };
  if (!isTheme(raw.theme)) return { error: m.merchant.errors.theme };
  if (!isHex(raw.accent)) return { error: m.merchant.errors.accent };
  // parseDesign drops unknown keys and bad values, keeps every section exactly once and `products` visible.
  const design = parseDesign(raw.design);
  // Cover photo (stores.cover_image_id) is part of the same save: an image id of this store, or null to remove it.
  // Left out entirely (`undefined`) = keep the current cover.
  const keepCover = raw.cover === undefined;
  const cover = typeof raw.cover === "string" && isUuid(raw.cover.trim()) ? raw.cover.trim().toLowerCase() : null;
  if (!keepCover && raw.cover !== null && raw.cover !== "" && !cover) return { error: m.merchant.errors.imageNotYours };
  if (cover) {
    const [own] = await sql`select 1 from images where id = ${cover} and store_id = ${store.id}`;
    if (!own) return { error: m.merchant.errors.imageNotYours };
  }
  try {
    if (keepCover)
      await sql`update stores set theme = ${raw.theme}, accent = ${raw.accent.toLowerCase()}, design = ${sql.json(design)}
        where id = ${store.id}`;
    else
      await sql`update stores set theme = ${raw.theme}, accent = ${raw.accent.toLowerCase()}, design = ${sql.json(design)},
        cover_image_id = ${cover} where id = ${store.id}`;
  } catch {
    return { error: m.merchant.design.failed };
  }
  refresh(store.slug);
  return { ok: m.merchant.design.saved };
}
