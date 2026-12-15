import type { Metadata } from "next";
// The "Kufi" heading option is shown in its own face; the storefront loads it too (same family name).
import "@fontsource-variable/noto-kufi-arabic/wght.css";
import { getI18n } from "@/i18n/server";
import { requireOwner } from "@/lib/auth";
import { sql } from "@/lib/db";
import { isHex, isTheme, parseDesign } from "@/lib/store-design";
import { DesignEditor } from "./DesignEditor";

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.merchant.design.title };
}

/** Store design editor: every look option with a live preview of the real storefront (owner only). */
export default async function DesignPage() {
  const { store } = await requireOwner();
  // The product tab of the preview opens the first product a customer would see on the home page.
  const [first] = await sql<{ id: string }[]>`
    select id from products where store_id = ${store.id} and is_visible and not is_draft
    order by sort desc, created_at desc limit 1`;
  return (
    <DesignEditor
      store={{
        name: store.name,
        slug: store.slug,
        logo: store.logo_image_id,
        cover: store.cover_image_id,
        productId: first?.id ?? null,
      }}
      initial={{
        theme: isTheme(store.theme) ? store.theme : "soft",
        accent: isHex(store.accent) ? store.accent.toLowerCase() : "#111111",
        design: parseDesign(store.design),
      }}
    />
  );
}
