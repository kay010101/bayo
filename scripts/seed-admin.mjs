// Creates the first platform admin from ADMIN_EMAIL / ADMIN_PASSWORD if it does not exist yet.
// Never overwrites an existing admin's password (change it from /admin/settings instead).
import postgres from "postgres";
import bcrypt from "bcryptjs";

const { DATABASE_URL, ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME } = process.env;
if (!DATABASE_URL || !ADMIN_EMAIL || !ADMIN_PASSWORD) {
  console.log("admin seed skipped (ADMIN_EMAIL / ADMIN_PASSWORD not set)");
  process.exit(0);
}
const sql = postgres(DATABASE_URL, { max: 1, prepare: false });
const email = ADMIN_EMAIL.trim().toLowerCase();
const [exists] = await sql`select 1 from admins where email = ${email}`;
if (exists) console.log("admin exists");
else {
  const hash = await bcrypt.hash(ADMIN_PASSWORD, 10);
  await sql`insert into admins (name, email, password_hash) values (${ADMIN_NAME || "Admin"}, ${email}, ${hash})`;
  console.log("admin created");
}
await sql.end();
