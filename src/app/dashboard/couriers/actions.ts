"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireStore } from "@/lib/auth";
import { isUuid, sql } from "@/lib/db";
import { normalizeIraqiPhone } from "@/lib/iraq";
import { f } from "@/i18n/format";
import { getI18n } from "@/i18n/server";

// Every action starts with requireStore() and scopes every read/write by store.id:
// ids from another store simply match nothing.

export type CourierState = { error?: string; field?: "name" | "phone"; ok?: string; nonce?: number } | undefined;

/** Couriers one store may keep (active or not). Plenty for a shop; stops runaway inserts. */
const MAX_COURIERS = 50;

/** 24 random bytes → 32 url-safe characters. The link is the courier's only key, so it must be unguessable. */
const newToken = () => randomBytes(24).toString("base64url");

/** Trim, drop control and bidi characters, squeeze spaces, cap the length. */
const cleanText = (v: FormDataEntryValue | null, max: number) =>
  String(v ?? "")
    .replace(/[\u0000-\u001f\u007f-\u009f​‎‏‪-‮⁦-⁩﻿]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

const refresh = () => {
  revalidatePath("/dashboard/couriers");
  revalidatePath("/dashboard/orders");
};

export async function addCourier(_: CourierState, form: FormData): Promise<CourierState> {
  const { store } = await requireStore();
  const { m } = await getI18n();
  const t = m.merchant.couriers;
  const name = cleanText(form.get("name"), 60);
  const phone = normalizeIraqiPhone(cleanText(form.get("phone"), 30));
  if (name.length < 2) return { error: t.errors.name, field: "name" };
  if (!phone) return { error: t.errors.phone, field: "phone" };

  const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from couriers where store_id = ${store.id}`;
  if (n >= MAX_COURIERS) return { error: f(t.errors.tooMany, { n: MAX_COURIERS }) };
  await sql`insert into couriers (store_id, name, phone, token) values (${store.id}, ${name}, ${phone}, ${newToken()})`;
  refresh();
  return { ok: f(t.added, { name }), nonce: Date.now() };
}

/** A new link: the old one stops working at once (a lost phone, a courier who left). */
export async function regenerateCourierLink(form: FormData) {
  const { store } = await requireStore();
  const id = String(form.get("id") ?? "");
  if (!isUuid(id)) return;
  await sql`update couriers set token = ${newToken()} where id = ${id} and store_id = ${store.id}`;
  refresh();
}

/** Stop / restart a courier. Their link shows "disabled" while stopped; assigned orders stay assigned. */
export async function setCourierActive(form: FormData) {
  const { store } = await requireStore();
  const id = String(form.get("id") ?? "");
  const active = form.get("active") === "1";
  if (!isUuid(id)) return;
  await sql`update couriers set active = ${active} where id = ${id} and store_id = ${store.id}`;
  refresh();
}
