// Usage: DATABASE_URL=postgres://... node scripts/migrate.mjs
import postgres from "postgres";
import { readFileSync } from "node:fs";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is missing");
  process.exit(1);
}
const sql = postgres(url, { max: 1, prepare: false });
await sql.unsafe(readFileSync(new URL("../db/schema.sql", import.meta.url), "utf8"));
console.log("schema applied");
await sql.end();
