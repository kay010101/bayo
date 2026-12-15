"use server";

import { revalidatePath } from "next/cache";
import { requireStore } from "@/lib/auth";
import { isUuid, sql } from "@/lib/db";

// Every action starts with requireStore() and scopes every read/write by store.id,
// so a review id from another store simply matches nothing.

async function refresh(slug: string, productId: string | undefined) {
  revalidatePath("/dashboard/reviews");
  revalidatePath(`/s/${slug}`);
  if (productId) revalidatePath(`/s/${slug}/p/${productId}`);
}

/** Publish or hide a review. */
export async function setReviewStatus(form: FormData) {
  const { store } = await requireStore();
  const id = String(form.get("id") ?? "");
  const status = String(form.get("status") ?? "");
  if (!isUuid(id) || (status !== "published" && status !== "hidden")) return;
  const [row] = await sql<{ product_id: string }[]>`
    update reviews set status = ${status} where id = ${id} and store_id = ${store.id} returning product_id`;
  await refresh(store.slug, row?.product_id);
}

/** Delete a review for good, with its photo. */
export async function deleteReview(form: FormData) {
  const { store } = await requireStore();
  const id = String(form.get("id") ?? "");
  if (!isUuid(id)) return;
  const row = await sql.begin(async (tx) => {
    const [r] = await tx<{ product_id: string; image_id: string | null }[]>`
      delete from reviews where id = ${id} and store_id = ${store.id} returning product_id, image_id`;
    if (r?.image_id) await tx`delete from images where id = ${r.image_id} and store_id = ${store.id}`;
    return r;
  });
  await refresh(store.slug, row?.product_id);
}
