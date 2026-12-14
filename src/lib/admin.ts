import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import { sql } from "./db";

const COOKIE = "bayo_admin";
// A separate signing key from merchant sessions, so a merchant token can never pass as an admin one.
const key = () => new TextEncoder().encode(`admin:${process.env.APP_SECRET}`);

export type Admin = { id: string; name: string; email: string };

export async function createAdminSession(adminId: string) {
  const token = await new SignJWT({ aid: adminId, role: "admin" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("12h")
    .sign(key());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
}

export async function destroyAdminSession() {
  (await cookies()).delete(COOKIE);
}

export async function getAdmin(): Promise<Admin | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key());
    if (payload.role !== "admin") return null;
    const [a] = await sql<Admin[]>`select id, name, email from admins where id = ${String(payload.aid)}`;
    return a ?? null;
  } catch {
    return null;
  }
}

/** Every admin page and every admin action starts here. */
export async function requireAdmin(): Promise<Admin> {
  const a = await getAdmin();
  if (!a) redirect("/admin/login");
  return a;
}

export async function audit(adminId: string | null, action: string, targetType = "", targetId = "", detail: Record<string, unknown> = {}) {
  await sql`insert into admin_audit (admin_id, action, target_type, target_id, detail)
            values (${adminId}, ${action}, ${targetType}, ${targetId}, ${sql.json(detail as never)})`;
}

// Labels for audit actions live in the messages: m.admin.audit[action].
