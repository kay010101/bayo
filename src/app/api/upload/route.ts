import sharp from "sharp";
import { getSession } from "@/lib/auth";
import { sql } from "@/lib/db";

const MAX_BYTES = 12 * 1024 * 1024;

// Trial storage: images live in Postgres as compressed WebP. Swap for R2 later behind this route.
export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return Response.json({ error: "سجّل دخولك أول" }, { status: 401 });

  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return Response.json({ error: "ما وصلت صورة" }, { status: 400 });
  if (file.size > MAX_BYTES) return Response.json({ error: "الصورة أكبر من 12 ميغا" }, { status: 413 });
  const kind = form.get("kind") === "logo" ? "logo" : "photo";

  try {
    const input = Buffer.from(await file.arrayBuffer());
    const pipeline = sharp(input).rotate();
    const resized =
      kind === "logo"
        ? pipeline.resize(512, 512, { fit: "inside", withoutEnlargement: true })
        : pipeline.resize(1400, 1400, { fit: "inside", withoutEnlargement: true });
    const { data, info } = await resized.webp({ quality: 80 }).toBuffer({ resolveWithObject: true });
    const [row] = await sql<{ id: string }[]>`
      insert into images (store_id, data, width, height)
      values (${session.sid}, ${data}, ${info.width}, ${info.height})
      returning id`;
    return Response.json({ id: row.id });
  } catch {
    return Response.json({ error: "ما قدرنا نقرأ الصورة. جرّب صورة JPG أو PNG" }, { status: 422 });
  }
}
