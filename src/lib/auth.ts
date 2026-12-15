import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { getStoreById, sql, type Store } from "./db";
import { planFeatures } from "./plan";

const COOKIE = "bayo_session";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days
/** An admin inside a merchant's dashboard gets a short session, so a forgotten tab does not stay open for a month. */
const IMPERSONATION_AGE = 60 * 60 * 2; // 2 hours

/** The server secret. Refuses to run with a missing or weak one rather than sign with "undefined". */
export function appSecret(): string {
  const s = process.env.APP_SECRET ?? "";
  if (s.length < 32) throw new Error("APP_SECRET must be set to at least 32 characters");
  return s;
}

const key = () => new TextEncoder().encode(appSecret());

export type Session = { uid: string; sid: string };
/**
 * pv: fingerprint of the password hash (a new password ends older sessions).
 * ep: the user's session epoch (users.session_epoch); "sign out other devices" bumps it. Missing in older tokens = 0.
 * imp: the admin id when a Bayo admin opened this dashboard from /admin ("impersonation").
 */
type Token = Session & { pv: string; ep: number; imp?: string };

/** Short fingerprint of the password hash: changing or resetting the password ends every older session. */
const passwordVersion = (hash: string) => createHash("sha256").update(hash).digest("base64url").slice(0, 16);

const cookieOptions = () => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
});

/**
 * Signs this browser in as the user. Reads the CURRENT password hash and session epoch, so calling it again right
 * after a password change or an epoch bump keeps this browser signed in while every other session ends.
 * `impersonatedBy`: an admin entering the dashboard; the session is marked and lasts 2 hours.
 */
export async function createSession(s: Session, opts: { impersonatedBy?: string } = {}) {
  const [u] = await sql<{ password_hash: string; session_epoch: number }[]>`
    select password_hash, session_epoch from users where id = ${s.uid} and store_id = ${s.sid}`;
  if (!u) throw new Error("createSession: user does not belong to store");
  const imp = opts.impersonatedBy;
  const claims: Token = { uid: s.uid, sid: s.sid, pv: passwordVersion(u.password_hash), ep: u.session_epoch ?? 0 };
  if (imp) claims.imp = imp;
  const token = await new SignJWT(claims)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(imp ? "2h" : "30d")
    .sign(key());
  (await cookies()).set(COOKIE, token, { ...cookieOptions(), maxAge: imp ? IMPERSONATION_AGE : MAX_AGE });
}

/**
 * Re-signs the current browser after its user changed their password or signed out other devices.
 * An admin's impersonation session is never turned into a normal one (and those actions refuse it anyway).
 */
export async function reissueSession(me: Merchant) {
  await createSession(me.session, me.impersonatedBy ? { impersonatedBy: me.impersonatedBy } : {});
}

export async function destroySession() {
  // Overwrite with the same attributes so the browser really drops it (Secure/Path must match).
  (await cookies()).set(COOKIE, "", { ...cookieOptions(), maxAge: 0, expires: new Date(0) });
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function readToken(): Promise<Token | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    const uid = String(payload.uid ?? "");
    const sid = String(payload.sid ?? "");
    const pv = String(payload.pv ?? "");
    const ep = payload.ep === undefined ? 0 : Number(payload.ep);
    const imp = payload.imp === undefined ? undefined : String(payload.imp);
    if (!UUID.test(uid) || !UUID.test(sid) || !pv || !Number.isSafeInteger(ep)) return null;
    if (imp !== undefined && !UUID.test(imp)) return null;
    return { uid, sid, pv, ep, imp };
  } catch {
    return null;
  }
}

/**
 * Cheap check (signature + expiry only). Good for "show a dashboard link".
 * Anything that reads or writes merchant data must use getMerchant()/requireStore().
 */
export async function getSession(): Promise<Session | null> {
  const t = await readToken();
  return t ? { uid: t.uid, sid: t.sid } : null;
}

/** The admin id if this browser's merchant session was opened from /admin (signature + expiry only). */
export async function getImpersonation(): Promise<{ adminId: string; storeId: string } | null> {
  const t = await readToken();
  return t?.imp ? { adminId: t.imp, storeId: t.sid } : null;
}

export type UserRole = "owner" | "staff";
export type Merchant = {
  session: Session;
  store: Store;
  userName: string;
  role: UserRole;
  /** Set when a Bayo admin opened this dashboard from /admin: the admin's id. */
  impersonatedBy: string | null;
};

/**
 * Signed-in merchant, checked against the database: user still exists, still belongs to this store, password unchanged,
 * not signed out from another device (session epoch). A removed staff member's row is gone, so their session ends on the
 * next request. An impersonation session also ends if that admin account is removed.
 */
export async function getMerchant(): Promise<Merchant | null> {
  const t = await readToken();
  if (!t) return null;
  // For staff, `seat` is their place in the store's staff list (oldest first); the owner skips that count.
  const [u] = await sql<{ name: string; password_hash: string; role: string; session_epoch: number; seat: number | null; admin_ok: boolean }[]>`
    select u.name, u.password_hash, u.role, u.session_epoch,
      (${t.imp ?? null}::uuid is null or exists (select 1 from admins a where a.id = ${t.imp ?? null}::uuid)) as admin_ok,
      case when u.role = 'staff' then (
        select count(*)::int from users o
        where o.store_id = u.store_id and o.role = 'staff' and (o.created_at, o.id) <= (u.created_at, u.id)
      ) end as seat
    from users u where u.id = ${t.uid} and u.store_id = ${t.sid}`;
  if (!u || passwordVersion(u.password_hash) !== t.pv || (u.session_epoch ?? 0) !== t.ep || !u.admin_ok) return null;
  const store = await getStoreById(t.sid);
  if (!store) return null;
  // Anything but an explicit 'staff' is the owner (the column defaults to 'owner').
  const role: UserRole = u.role === "staff" ? "staff" : "owner";
  // After a downgrade, staff beyond the plan's seats are locked out until the owner upgrades or removes them.
  if (role === "staff" && (u.seat ?? Infinity) > planFeatures(store).staffSeats) return null;
  return { session: { uid: t.uid, sid: t.sid }, store, userName: u.name, role, impersonatedBy: t.imp ?? null };
}

/** For dashboard pages and actions: the signed-in merchant's store (owner or staff), or a redirect to login. */
export async function requireStore(): Promise<Merchant> {
  const me = await getMerchant();
  if (!me) redirect("/login");
  return me;
}

/**
 * Like requireStore(), but only the store owner gets through (settings, team, billing).
 * Staff are sent to the products page with a short "owner only" notice.
 */
export async function requireOwner(): Promise<Merchant> {
  const me = await requireStore();
  if (me.role !== "owner") redirect("/dashboard/products?owner_only=1");
  return me;
}

// --- Secrets at rest (Wayl tokens) -------------------------------------------------
const encKey = () => createHash("sha256").update(appSecret()).digest();

export function encryptSecret(plain: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", encKey(), iv);
  const data = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), data].map((b) => b.toString("base64")).join(".");
}

/** Throws if the value was tampered with or APP_SECRET changed; callers must catch. */
export function decryptSecret(packed: string) {
  const [iv, tag, data] = packed.split(".").map((p) => Buffer.from(p, "base64"));
  if (!iv || !tag || !data || iv.length !== 12 || tag.length !== 16) throw new Error("bad secret format");
  const d = createDecipheriv("aes-256-gcm", encKey(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(data), d.final()]).toString("utf8");
}
