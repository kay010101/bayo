"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { createSession, destroySession, getImpersonation } from "@/lib/auth";
import { sql } from "@/lib/db";
import { GOVERNORATES, normalizeIraqiPhone } from "@/lib/iraq";
import { getSettings } from "@/lib/platform";
import { planFeatures } from "@/lib/plan";
import type { Locale } from "@/i18n/config";
import { getI18n } from "@/i18n/server";

export type FormState = { error?: string; field?: string; values?: Record<string, string> } | undefined;

/** Failed logins allowed per phone in LOCK_MINUTES before we stop checking passwords for it. */
const MAX_FAILS = 5;
const LOCK_MINUTES = 15;
/** A real bcrypt hash of a throwaway string: unknown phones are compared against it, so they take as long as known ones. */
const DUMMY_HASH = "$2b$10$BUItrvqHdZYjSdVw/FxTQeBur1Hxh79U6HjVUIXc4by.kk3YHbjnm";

/** Trim, drop control characters (incl. bidi overrides and zero-width marks), squeeze spaces, cap the length. */
function cleanText(v: FormDataEntryValue | null, max: number) {
  return String(v ?? "")
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

/** Postgres unique violation (another sign-up took the slug or phone between our check and our insert). */
function uniqueViolation(e: unknown): string | null {
  if (typeof e === "object" && e && (e as { code?: string }).code === "23505")
    return String((e as { constraint_name?: string }).constraint_name ?? "");
  return null;
}

/**
 * The store starts in the language the merchant signed up in, with Arabic next to it (most Iraqi customers read it).
 * Arabic sign-ups keep an Arabic-only store, as before. The merchant changes this in settings.
 */
function storeLanguages(locale: Locale): { languages: Locale[]; defaultLang: Locale } {
  if (locale === "ar") return { languages: ["ar"], defaultLang: "ar" };
  return { languages: [locale, "ar"], defaultLang: locale };
}

const RESERVED = new Set(["www", "app", "admin", "api", "mail", "help", "blog", "dashboard", "login", "signup", "bayo", "demo"]);

export async function signup(_: FormState, form: FormData): Promise<FormState> {
  const name = cleanText(form.get("name"), 60);
  const slug = cleanText(form.get("slug"), 40).toLowerCase();
  const phoneRaw = cleanText(form.get("phone"), 30);
  // bcrypt only reads the first 72 bytes; refuse to hash megabytes.
  const password = String(form.get("password") ?? "").slice(0, 200);
  const values = { name, slug, phone: phoneRaw };
  const [settings, { m, locale }] = await Promise.all([getSettings(), getI18n()]);
  const e = m.auth.errors;
  const langs = storeLanguages(locale);
  if (!settings.signups_open) return { error: e.signupsClosed, values };

  if (name.length < 2) return { error: e.name, field: "name", values };
  if (!/^[a-z0-9](?:[a-z0-9-]{1,28})[a-z0-9]$/.test(slug))
    return { error: e.slugFormat, field: "slug", values };
  if (RESERVED.has(slug)) return { error: e.slugReserved, field: "slug", values };
  const phone = normalizeIraqiPhone(phoneRaw);
  if (!phone) return { error: e.phone, field: "phone", values };
  if (password.length < 6) return { error: e.passwordShort, field: "password", values };

  const [taken] = await sql`select 1 from stores where slug = ${slug}`;
  if (taken) return { error: e.slugTaken, field: "slug", values };
  const [phoneTaken] = await sql`select 1 from users where phone = ${phone}`;
  if (phoneTaken) return { error: e.phoneTaken, field: "phone", values };

  const hash = await bcrypt.hash(password, 10);
  let ids: { storeId: string; userId: string };
  try {
    ids = await sql.begin(async (tx) => {
      const [s] = await tx<{ id: string }[]>`
        insert into stores (slug, name, whatsapp, trial_ends_at, languages, default_lang)
        values (${slug}, ${name}, ${phone}, now() + make_interval(days => ${settings.trial_days}),
                ${langs.languages}::text[], ${langs.defaultLang}) returning id`;
      const [u] = await tx<{ id: string }[]>`
        insert into users (store_id, name, phone, password_hash) values (${s.id}, ${name}, ${phone}, ${hash}) returning id`;
      // Sensible defaults: Baghdad 5,000, everywhere else 7,000. The merchant edits these in settings.
      for (const g of GOVERNORATES) {
        await tx`insert into delivery_zones (store_id, governorate, fee) values (${s.id}, ${g}, ${g === "بغداد" ? 5000 : 7000})`;
      }
      return { storeId: s.id, userId: u.id };
    });
  } catch (err) {
    const constraint = uniqueViolation(err);
    if (constraint === null) throw err;
    return constraint.includes("phone")
      ? { error: e.phoneTaken, field: "phone", values }
      : { error: e.slugTaken, field: "slug", values };
  }

  await createSession({ uid: ids.userId, sid: ids.storeId });
  // First run: a short, skippable setup (look, first product, share). /dashboard never forces it.
  redirect("/dashboard/welcome");
}

export async function login(_: FormState, form: FormData): Promise<FormState> {
  const phoneRaw = cleanText(form.get("phone"), 30);
  const password = String(form.get("password") ?? "").slice(0, 200);
  const values = { phone: phoneRaw };
  const e = (await getI18n()).m.auth.errors;
  const phone = normalizeIraqiPhone(phoneRaw);
  if (!phone) return { error: e.loginPhone, field: "phone", values };

  // Brute-force limit per phone, counted in the admin audit log (also shows the attempts to admins).
  const [{ fails }] = await sql<{ fails: number }[]>`
    select count(*)::int as fails from admin_audit
    where action = 'merchant_login_failed' and target_id = ${phone}
      and created_at > now() - make_interval(mins => ${LOCK_MINUTES})`;
  if (fails >= MAX_FAILS) return { error: e.loginLocked, values };

  const [u] = await sql<{ id: string; store_id: string; password_hash: string; role: string }[]>`
    select id, store_id, password_hash, role from users where phone = ${phone}`;
  // Always run one bcrypt compare, so a wrong phone and a wrong password take the same time.
  const ok = await bcrypt.compare(password, u?.password_hash ?? DUMMY_HASH);
  if (!u || !ok) {
    await sql`insert into admin_audit (admin_id, action, target_type, target_id)
              values (null, 'merchant_login_failed', 'user', ${phone})`;
    return { error: e.loginWrong, field: "password", values };
  }

  // Staff past the plan's seats (after a downgrade) are refused by getMerchant(); say why here instead of
  // signing them in only to bounce them back to this page. Same seat order as getMerchant (oldest first).
  if (u.role === "staff") {
    const [s] = await sql<{ plan: string; seat: number }[]>`
      select st.plan, (select count(*)::int from users o
        where o.store_id = me.store_id and o.role = 'staff' and (o.created_at, o.id) <= (me.created_at, me.id)) as seat
      from users me join stores st on st.id = me.store_id where me.id = ${u.id}`;
    if (!s || s.seat > planFeatures(s).staffSeats) return { error: e.staffLocked, values };
  }

  await createSession({ uid: u.id, sid: u.store_id });
  redirect("/dashboard");
}

export async function logout() {
  await destroySession();
  redirect("/");
}

/**
 * "Back to admin" from the impersonation banner: ends the admin's short merchant session (the admin's own
 * session is a separate cookie and stays) and returns to that store's admin page.
 */
export async function endImpersonation() {
  const imp = await getImpersonation();
  await destroySession();
  redirect(imp ? `/admin/stores/${imp.storeId}` : "/login");
}
