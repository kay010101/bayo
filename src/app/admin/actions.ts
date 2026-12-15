"use server";

import bcrypt from "bcryptjs";
import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { audit, createAdminSession, destroyAdminSession, requireAdmin } from "@/lib/admin";
import { createSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import { latinDigits } from "@/i18n/format";
import { normalizeIraqiPhone } from "@/lib/iraq";
import { f, num } from "@/i18n/format";
import { getI18n } from "@/i18n/server";

/** `field` names the input an error is about, so the form can focus it and link the message to it. */
export type AdminState = { error?: string; ok?: string; secret?: string; email?: string; field?: string } | undefined;

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const int = (f: FormData, k: string) => Number.parseInt(latinDigits(str(f, k)).replace(/[^\d]/g, ""), 10);
/** Result messages in the admin's language. */
const tr = async () => (await getI18n()).m.admin.result;

// ---------- Session ---------------------------------------------------------------

export async function adminLogin(_: AdminState, form: FormData): Promise<AdminState> {
  const r = await tr();
  const email = str(form, "email").toLowerCase();
  const password = String(form.get("password") ?? "");
  if (!email || !password) return { error: r.loginMissing, email, field: email ? "password" : "email" };

  const [{ fails }] = await sql<{ fails: number }[]>`
    select count(*)::int as fails from admin_audit
    where action = 'login_failed' and target_id = ${email} and created_at > now() - interval '15 minutes'`;
  if (fails >= 5) return { error: r.loginLocked, email };

  const [a] = await sql<{ id: string; password_hash: string }[]>`select id, password_hash from admins where email = ${email}`;
  if (!a || !(await bcrypt.compare(password, a.password_hash))) {
    await audit(null, "login_failed", "admin", email);
    return { error: r.loginWrong, email, field: "password" };
  }
  await sql`update admins set last_login_at = now() where id = ${a.id}`;
  await audit(a.id, "login", "admin", a.id);
  await createAdminSession(a.id);
  redirect("/admin");
}

export async function adminLogout() {
  await destroyAdminSession();
  redirect("/admin/login");
}

// ---------- Stores ----------------------------------------------------------------

function storePaths(id: string) {
  revalidatePath(`/admin/stores/${id}`);
  revalidatePath("/admin/stores");
  revalidatePath("/admin");
}

export async function extendTrial(form: FormData) {
  const admin = await requireAdmin();
  const id = str(form, "storeId");
  const days = Math.min(365, Math.max(1, int(form, "days") || 7));
  await sql`update stores set plan = 'trial',
              trial_ends_at = greatest(trial_ends_at, now()) + make_interval(days => ${days})
            where id = ${id}`;
  await audit(admin.id, "extend_trial", "store", id, { days });
  storePaths(id);
}

export async function recordPayment(_: AdminState, form: FormData): Promise<AdminState> {
  const { m, locale } = await getI18n();
  const r = m.admin.result;
  const admin = await requireAdmin();
  const id = str(form, "storeId");
  const plan = str(form, "plan");
  const months = int(form, "months");
  const amount = int(form, "amount");
  const method = str(form, "method") || "cash";
  const note = str(form, "note").slice(0, 300);
  if (!["basic", "pro"].includes(plan)) return { error: r.payPlan, field: "plan" };
  if (!months || months < 1 || months > 24) return { error: r.payMonths, field: "months" };
  if (Number.isNaN(amount) || amount < 0) return { error: r.payAmount, field: "amount" };

  await sql.begin(async (tx) => {
    await tx`insert into subscription_payments (store_id, plan, months, amount, method, note, admin_id)
             values (${id}, ${plan}, ${months}, ${amount}, ${method}, ${note}, ${admin.id})`;
    await tx`update stores set plan = ${plan},
               plan_ends_at = greatest(coalesce(plan_ends_at, now()), now()) + make_interval(months => ${months})
             where id = ${id}`;
  });
  await audit(admin.id, "record_payment", "store", id, { plan, months, amount, method });
  storePaths(id);
  revalidatePath("/admin/payments");
  return { ok: f(r.payOk, { months: f(months === 1 ? m.admin.count.months.one : m.admin.count.months.other, { n: num(months, locale) }) }) };
}

export async function suspendStore(form: FormData) {
  const admin = await requireAdmin();
  const id = str(form, "storeId");
  const reason = str(form, "reason").slice(0, 200);
  await sql`update stores set status = 'suspended', suspended_reason = ${reason} where id = ${id}`;
  await audit(admin.id, "suspend", "store", id, { reason });
  storePaths(id);
}

export async function unsuspendStore(form: FormData) {
  const admin = await requireAdmin();
  const id = str(form, "storeId");
  await sql`update stores set status = 'active', suspended_reason = '' where id = ${id}`;
  await audit(admin.id, "unsuspend", "store", id);
  storePaths(id);
}

const RESERVED = new Set(["www", "app", "admin", "api", "mail", "help", "blog", "dashboard", "login", "signup", "bayo"]);

export async function changeSlug(_: AdminState, form: FormData): Promise<AdminState> {
  const r = await tr();
  const admin = await requireAdmin();
  const id = str(form, "storeId");
  const slug = str(form, "slug").toLowerCase();
  if (!/^[a-z0-9](?:[a-z0-9-]{1,28})[a-z0-9]$/.test(slug)) return { error: r.slugFormat, field: "slug" };
  if (RESERVED.has(slug)) return { error: r.slugReserved, field: "slug" };
  const [taken] = await sql`select 1 from stores where slug = ${slug} and id <> ${id}`;
  if (taken) return { error: r.slugTaken, field: "slug" };
  const [old] = await sql<{ slug: string }[]>`update stores s set slug = ${slug} from stores o
    where s.id = ${id} and o.id = s.id returning o.slug`;
  await audit(admin.id, "change_slug", "store", id, { from: old?.slug, to: slug });
  storePaths(id);
  return { ok: r.slugOk };
}

export async function saveNote(_: AdminState, form: FormData): Promise<AdminState> {
  const r = await tr();
  const admin = await requireAdmin();
  const id = str(form, "storeId");
  await sql`update stores set admin_note = ${str(form, "note").slice(0, 2000)} where id = ${id}`;
  await audit(admin.id, "note", "store", id);
  storePaths(id);
  return { ok: r.noteOk };
}

function tempPassword() {
  const abc = "abcdefghjkmnpqrstuvwxyz23456789";
  return Array.from({ length: 10 }, () => abc[randomInt(abc.length)]).join("");
}

export async function resetOwnerPassword(_: AdminState, form: FormData): Promise<AdminState> {
  const r = await tr();
  const admin = await requireAdmin();
  const id = str(form, "storeId");
  const pw = tempPassword();
  const hash = await bcrypt.hash(pw, 10);
  const rows = await sql`update users set password_hash = ${hash} where store_id = ${id} and role = 'owner' returning id`;
  if (!rows.length) return { error: r.ownerMissing };
  await audit(admin.id, "reset_password", "store", id);
  return { ok: r.resetOk, secret: pw };
}

export async function impersonate(form: FormData) {
  const admin = await requireAdmin();
  const id = str(form, "storeId");
  const [u] = await sql<{ id: string }[]>`select id from users where store_id = ${id} and role = 'owner' order by created_at limit 1`;
  if (!u) return;
  await audit(admin.id, "impersonate", "store", id);
  await createSession({ uid: u.id, sid: id });
  redirect("/dashboard");
}

export async function deleteStore(_: AdminState, form: FormData): Promise<AdminState> {
  const r = await tr();
  const admin = await requireAdmin();
  const id = str(form, "storeId");
  const confirm = str(form, "confirm").toLowerCase();
  const [s] = await sql<{ slug: string; name: string }[]>`select slug, name from stores where id = ${id}`;
  if (!s) return { error: r.storeMissing };
  if (confirm !== s.slug) return { error: f(r.deleteConfirm, { slug: s.slug }), field: "confirm" };
  await sql`delete from stores where id = ${id}`;
  await audit(admin.id, "delete_store", "store", id, { slug: s.slug, name: s.name });
  revalidatePath("/admin/stores");
  redirect("/admin/stores?deleted=1");
}

// ---------- Platform --------------------------------------------------------------

export async function saveSettings(_: AdminState, form: FormData): Promise<AdminState> {
  const r = await tr();
  const admin = await requireAdmin();
  const trial = int(form, "trial_days");
  const basic = int(form, "price_basic");
  const pro = int(form, "price_pro");
  const wa = str(form, "support_whatsapp");
  const support = wa ? normalizeIraqiPhone(wa) : "";
  if (!trial || trial < 1 || trial > 90) return { error: r.trialRange, field: "trial_days" };
  if (!basic || !pro) return { error: r.prices, field: basic ? "price_pro" : "price_basic" };
  if (support === null) return { error: r.supportPhone, field: "support_whatsapp" };
  const values: Record<string, unknown> = {
    signups_open: form.get("signups_open") === "on",
    trial_days: trial,
    price_basic: basic,
    price_pro: pro,
    support_whatsapp: support,
    announcement: { text: str(form, "announcement").slice(0, 280), active: form.get("announcement_active") === "on" },
  };
  for (const [k, v] of Object.entries(values)) {
    await sql`insert into platform_settings (key, value) values (${k}, ${sql.json(v as never)})
              on conflict (key) do update set value = excluded.value`;
  }
  await audit(admin.id, "settings", "platform", "", values);
  revalidatePath("/", "layout");
  return { ok: r.settingsOk };
}

export async function addAdmin(_: AdminState, form: FormData): Promise<AdminState> {
  const r = await tr();
  const admin = await requireAdmin();
  const name = str(form, "name");
  const email = str(form, "email").toLowerCase();
  if (name.length < 2) return { error: r.adminName, field: "name" };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: r.adminEmail, field: "email" };
  const [taken] = await sql`select 1 from admins where email = ${email}`;
  if (taken) return { error: r.adminTaken, field: "email" };
  const pw = tempPassword() + tempPassword().slice(0, 4);
  await sql`insert into admins (name, email, password_hash) values (${name}, ${email}, ${await bcrypt.hash(pw, 10)})`;
  await audit(admin.id, "add_admin", "admin", email);
  revalidatePath("/admin/settings");
  return { ok: f(r.adminOk, { name }), secret: pw };
}

export async function changeMyPassword(_: AdminState, form: FormData): Promise<AdminState> {
  const r = await tr();
  const admin = await requireAdmin();
  const current = String(form.get("current") ?? "");
  const next = String(form.get("next") ?? "");
  if (next.length < 10) return { error: r.pwShort, field: "next" };
  const [a] = await sql<{ password_hash: string }[]>`select password_hash from admins where id = ${admin.id}`;
  if (!(await bcrypt.compare(current, a.password_hash))) return { error: r.pwWrong, field: "current" };
  await sql`update admins set password_hash = ${await bcrypt.hash(next, 10)} where id = ${admin.id}`;
  await audit(admin.id, "change_password", "admin", admin.id);
  return { ok: r.pwOk };
}
