"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { createSession, destroySession } from "@/lib/auth";
import { sql } from "@/lib/db";
import { GOVERNORATES, normalizeIraqiPhone } from "@/lib/iraq";
import { getSettings } from "@/lib/platform";

export type FormState = { error?: string; field?: string; values?: Record<string, string> } | undefined;

const RESERVED = new Set(["www", "app", "admin", "api", "mail", "help", "blog", "dashboard", "login", "signup", "bayo", "demo"]);

export async function signup(_: FormState, form: FormData): Promise<FormState> {
  const name = String(form.get("name") ?? "").trim();
  const slug = String(form.get("slug") ?? "").trim().toLowerCase();
  const phoneRaw = String(form.get("phone") ?? "");
  const password = String(form.get("password") ?? "");
  const values = { name, slug, phone: phoneRaw };
  const settings = await getSettings();
  if (!settings.signups_open) return { error: "التسجيل متوقف مؤقتاً. جرّب بعدين", values };

  if (name.length < 2) return { error: "اكتب اسم متجرك", field: "name", values };
  if (!/^[a-z0-9](?:[a-z0-9-]{1,28})[a-z0-9]$/.test(slug))
    return { error: "الرابط لازم يكون 3 إلى 30 حرف إنكليزي صغير أو رقم، ويقبل الشَرطة (-) بالنص", field: "slug", values };
  if (RESERVED.has(slug)) return { error: "هذا الرابط محجوز. جرّب اسم ثاني", field: "slug", values };
  const phone = normalizeIraqiPhone(phoneRaw);
  if (!phone) return { error: "رقم الموبايل لازم يكون عراقي، مثل 0770 123 4567", field: "phone", values };
  if (password.length < 6) return { error: "كلمة السر لازم تكون 6 أحرف أو أكثر", field: "password", values };

  const [taken] = await sql`select 1 from stores where slug = ${slug}`;
  if (taken) return { error: "هذا الرابط مستخدم. جرّب اسم ثاني", field: "slug", values };
  const [phoneTaken] = await sql`select 1 from users where phone = ${phone}`;
  if (phoneTaken) return { error: "هذا الرقم عنده حساب. سجّل دخول بدل التسجيل", field: "phone", values };

  const hash = await bcrypt.hash(password, 10);
  const { storeId, userId } = await sql.begin(async (tx) => {
    const [s] = await tx<{ id: string }[]>`
      insert into stores (slug, name, whatsapp, trial_ends_at)
      values (${slug}, ${name}, ${phone}, now() + make_interval(days => ${settings.trial_days})) returning id`;
    const [u] = await tx<{ id: string }[]>`
      insert into users (store_id, name, phone, password_hash) values (${s.id}, ${name}, ${phone}, ${hash}) returning id`;
    // Sensible defaults: Baghdad 5,000, everywhere else 7,000. The merchant edits these in settings.
    for (const g of GOVERNORATES) {
      await tx`insert into delivery_zones (store_id, governorate, fee) values (${s.id}, ${g}, ${g === "بغداد" ? 5000 : 7000})`;
    }
    return { storeId: s.id, userId: u.id };
  });

  await createSession({ uid: userId, sid: storeId });
  redirect("/dashboard?welcome=1");
}

export async function login(_: FormState, form: FormData): Promise<FormState> {
  const phoneRaw = String(form.get("phone") ?? "");
  const password = String(form.get("password") ?? "");
  const values = { phone: phoneRaw };
  const phone = normalizeIraqiPhone(phoneRaw);
  if (!phone) return { error: "اكتب رقم موبايل عراقي صحيح", field: "phone", values };

  const [u] = await sql<{ id: string; store_id: string; password_hash: string }[]>`
    select id, store_id, password_hash from users where phone = ${phone}`;
  if (!u || !(await bcrypt.compare(password, u.password_hash)))
    return { error: "الرقم أو كلمة السر غلط. تأكد منهم وجرّب مرة ثانية", field: "password", values };

  await createSession({ uid: u.id, sid: u.store_id });
  redirect("/dashboard");
}

export async function logout() {
  await destroySession();
  redirect("/");
}
