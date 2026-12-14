import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { getStoreById, sql, type Store } from "./db";

const COOKIE = "bayo_session";
const key = () => new TextEncoder().encode(process.env.APP_SECRET!);

export type Session = { uid: string; sid: string };

export async function createSession(s: Session) {
  const token = await new SignJWT(s)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(key());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function destroySession() {
  (await cookies()).delete(COOKIE);
}

export async function getSession(): Promise<Session | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key());
    return { uid: String(payload.uid), sid: String(payload.sid) };
  } catch {
    return null;
  }
}

/** For dashboard pages and actions: the signed-in merchant's store, or a redirect to login. */
export async function requireStore(): Promise<{ session: Session; store: Store; userName: string }> {
  const session = await getSession();
  if (!session) redirect("/login");
  const store = await getStoreById(session.sid);
  if (!store) redirect("/login");
  const [u] = await sql<{ name: string }[]>`select name from users where id = ${session.uid}`;
  return { session, store, userName: u?.name ?? "" };
}

// --- Secrets at rest (Wayl tokens) -------------------------------------------------
const encKey = () => createHash("sha256").update(process.env.APP_SECRET!).digest();

export function encryptSecret(plain: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", encKey(), iv);
  const data = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), data].map((b) => b.toString("base64")).join(".");
}

export function decryptSecret(packed: string) {
  const [iv, tag, data] = packed.split(".").map((p) => Buffer.from(p, "base64"));
  const d = createDecipheriv("aes-256-gcm", encKey(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(data), d.final()]).toString("utf8");
}
