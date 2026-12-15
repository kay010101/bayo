"use server";

import bcrypt from "bcryptjs";
import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth";
import { isUuid, sql } from "@/lib/db";
import { normalizeIraqiPhone } from "@/lib/iraq";
import { planFeatures } from "@/lib/plan";
import { getI18n } from "@/i18n/server";

/** A login to hand over once: shown on screen right after it is made, never stored in plain text. */
export type Credentials = { kind: "created" | "reset"; name: string; phone: string; password: string };
export type TeamState = { error?: string; field?: string; ok?: string; creds?: Credentials; nonce?: number } | undefined;

// No 0/O, 1/l/I: the password is read off a phone screen and typed by hand.
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
function tempPassword(len = 10) {
  let out = "";
  for (let i = 0; i < len; i++) out += ALPHABET[randomInt(ALPHABET.length)];
  return out;
}

/** Trim, drop control and bidi characters, squeeze spaces, cap the length (same as the sign-up form). */
const cleanText = (v: FormDataEntryValue | null, max: number) =>
  String(v ?? "")
    .replace(/[\u0000-\u001f\u007f-\u009f​‎‏‪-‮⁦-⁩﻿]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

const isUniqueViolation = (e: unknown) => typeof e === "object" && e !== null && (e as { code?: string }).code === "23505";

class SeatsFull extends Error {}

export async function addStaff(_: TeamState, form: FormData): Promise<TeamState> {
  const { store } = await requireOwner();
  const { m } = await getI18n();
  const e = m.dashboard.team.errors;
  const name = cleanText(form.get("name"), 60);
  const phone = normalizeIraqiPhone(cleanText(form.get("phone"), 30));
  if (name.length < 2) return { error: e.name, field: "name" };
  if (!phone) return { error: e.phone, field: "phone" };

  const seats = planFeatures(store).staffSeats;
  if (seats <= 0) return { error: e.full };
  // Phones are unique across Bayo (they are the login), so a number already used by any store is refused.
  const [taken] = await sql`select 1 from users where phone = ${phone}`;
  if (taken) return { error: e.phoneTaken, field: "phone" };

  const password = tempPassword();
  const hash = await bcrypt.hash(password, 10);
  try {
    await sql.begin(async (tx) => {
      // Lock the store row so two quick submits can't both take the last seat.
      await tx`select id from stores where id = ${store.id} for update`;
      const [{ n }] = await tx<{ n: number }[]>`
        select count(*)::int as n from users where store_id = ${store.id} and role = 'staff'`;
      if (n >= seats) throw new SeatsFull();
      await tx`insert into users (store_id, name, phone, password_hash, role)
               values (${store.id}, ${name}, ${phone}, ${hash}, 'staff')`;
    });
  } catch (err) {
    if (err instanceof SeatsFull) return { error: e.full };
    if (isUniqueViolation(err)) return { error: e.phoneTaken, field: "phone" };
    throw err;
  }
  revalidatePath("/dashboard/team");
  return { creds: { kind: "created", name, phone, password }, nonce: Date.now() };
}

/** Removing the row ends the staff member's sessions: getMerchant() looks the user up on every request. */
export async function removeStaff(_: TeamState, form: FormData): Promise<TeamState> {
  const { store } = await requireOwner();
  const { m } = await getI18n();
  const id = String(form.get("id") ?? "");
  if (!isUuid(id)) return { error: m.dashboard.team.errors.missing };
  const [gone] = await sql<{ name: string }[]>`
    delete from users where id = ${id} and store_id = ${store.id} and role = 'staff' returning name`;
  if (!gone) return { error: m.dashboard.team.errors.missing };
  revalidatePath("/dashboard/team");
  return { ok: gone.name, nonce: Date.now() };
}

/** A fresh temporary password. The session token carries a fingerprint of the hash, so the old sessions end too. */
export async function resetStaffPassword(_: TeamState, form: FormData): Promise<TeamState> {
  const { store } = await requireOwner();
  const { m } = await getI18n();
  const id = String(form.get("id") ?? "");
  if (!isUuid(id)) return { error: m.dashboard.team.errors.missing };
  const password = tempPassword();
  const hash = await bcrypt.hash(password, 10);
  const [u] = await sql<{ name: string; phone: string }[]>`
    update users set password_hash = ${hash}
    where id = ${id} and store_id = ${store.id} and role = 'staff' returning name, phone`;
  if (!u) return { error: m.dashboard.team.errors.missing };
  revalidatePath("/dashboard/team");
  return { creds: { kind: "reset", name: u.name, phone: u.phone, password }, nonce: Date.now() };
}
