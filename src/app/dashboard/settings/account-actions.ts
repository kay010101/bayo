"use server";

import bcrypt from "bcryptjs";
import { getI18n } from "@/i18n/server";
import { reissueSession, requireStore, type Merchant } from "@/lib/auth";
import { sql } from "@/lib/db";

// The signed-in user's own account (owner or staff): change password, sign out other devices.
// Both end every other session (new password fingerprint / bumped session epoch) and re-sign THIS browser,
// so the person doing it stays in. An admin inside the dashboard ("impersonation") may do neither.

export type AccountState = { error?: string; ok?: string; field?: string; nonce?: number } | undefined;

/** Same limit as login: wrong current passwords count as failed logins for this phone. */
const MAX_FAILS = 5;
const LOCK_MINUTES = 15;

/**
 * Push subscriptions of the user's other devices go too: a phone that was signed out should stop getting order
 * notifications. `keep` is this browser's own push endpoint (sent by the form), if it has one.
 */
async function dropOtherDevices(me: Merchant, keep: string) {
  await sql`delete from push_subscriptions
            where user_id = ${me.session.uid} and store_id = ${me.session.sid} and endpoint <> ${keep}`;
}

const endpointOf = (form: FormData) => String(form.get("keep_endpoint") ?? "").slice(0, 1024);

export async function changePassword(_: AccountState, form: FormData): Promise<AccountState> {
  const me = await requireStore();
  const t = (await getI18n()).m.dashboard.accountSecurity;
  const e = t.errors;
  if (me.impersonatedBy) return { error: t.impersonating };

  // bcrypt only reads the first 72 bytes; refuse to hash megabytes.
  const current = String(form.get("current") ?? "").slice(0, 200);
  const next = String(form.get("next") ?? "").slice(0, 200);
  const confirm = String(form.get("confirm") ?? "").slice(0, 200);
  if (!current) return { error: e.current, field: "current" };
  if (next.length < 6) return { error: e.short, field: "next" };
  if (next !== confirm) return { error: e.mismatch, field: "confirm" };

  const [u] = await sql<{ phone: string; password_hash: string }[]>`
    select phone, password_hash from users where id = ${me.session.uid} and store_id = ${me.session.sid}`;
  if (!u) return { error: e.wrong, field: "current" };
  const [{ fails }] = await sql<{ fails: number }[]>`
    select count(*)::int as fails from admin_audit
    where action = 'merchant_login_failed' and target_id = ${u.phone}
      and created_at > now() - make_interval(mins => ${LOCK_MINUTES})`;
  if (fails >= MAX_FAILS) return { error: e.locked };
  if (!(await bcrypt.compare(current, u.password_hash))) {
    await sql`insert into admin_audit (admin_id, action, target_type, target_id)
              values (null, 'merchant_login_failed', 'user', ${u.phone})`;
    return { error: e.wrong, field: "current" };
  }
  if (next === current) return { error: e.same, field: "next" };

  const hash = await bcrypt.hash(next, 10);
  await sql`update users set password_hash = ${hash} where id = ${me.session.uid} and store_id = ${me.session.sid}`;
  await dropOtherDevices(me, endpointOf(form));
  await reissueSession(me);
  return { ok: t.saved, nonce: Date.now() };
}

export async function signOutOtherDevices(_: AccountState, form: FormData): Promise<AccountState> {
  const me = await requireStore();
  const t = (await getI18n()).m.dashboard.accountSecurity;
  if (me.impersonatedBy) return { error: t.impersonating };
  await sql`update users set session_epoch = session_epoch + 1 where id = ${me.session.uid} and store_id = ${me.session.sid}`;
  await dropOtherDevices(me, endpointOf(form));
  await reissueSession(me);
  return { ok: t.signedOut, nonce: Date.now() };
}
