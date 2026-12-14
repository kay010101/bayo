import { storeAccess } from "@/lib/platform";
import { customAlphabet } from "nanoid";
import { decryptSecret } from "@/lib/auth";
import { getStoreBySlug, sql, type OrderItem, type Product } from "@/lib/db";
import { GOVERNORATES, normalizeIraqiPhone } from "@/lib/iraq";
import { createWaylLink } from "@/lib/wayl";

const newRef = customAlphabet("23456789ABCDEFGHJKLMNPQRSTUVWXYZ", 6);
const bad = (error: string, field?: string, status = 400) => Response.json({ error, field }, { status });

type Body = {
  name?: string;
  phone?: string;
  governorate?: string;
  address?: string;
  note?: string;
  website?: string;
  method?: "cod" | "wayl";
  items?: { productId: string; qty: number; choices: Record<string, string> }[];
};

export async function POST(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const store = await getStoreBySlug(slug);
  if (!store) return bad("المتجر مو موجود", undefined, 404);
  if (storeAccess(store).state !== "open")
    return bad("المتجر متوقف مؤقتاً. راسله على الواتساب", undefined, 403);

  const b = (await req.json().catch(() => ({}))) as Body;
  if (b.website) return Response.json({ ref: "OK" }); // honeypot: pretend success for bots

  const name = String(b.name ?? "").trim().slice(0, 80);
  const phone = normalizeIraqiPhone(String(b.phone ?? ""));
  const governorate = String(b.governorate ?? "");
  const address = String(b.address ?? "").trim().slice(0, 300);
  const note = String(b.note ?? "").trim().slice(0, 300);
  const method = b.method === "wayl" ? "wayl" : "cod";

  if (name.length < 2) return bad("اكتب اسمك", "name");
  if (!phone) return bad("اكتب رقم موبايل عراقي صحيح، مثل 0770 123 4567", "phone");
  if (!(GOVERNORATES as readonly string[]).includes(governorate)) return bad("اختار المحافظة", "governorate");
  if (address.length < 4) return bad("اكتب المنطقة وأقرب نقطة دالة", "address");
  if (method === "cod" && !store.cod_enabled) return bad("هذا المتجر يقبل الدفع الإلكتروني فقط");
  if (method === "wayl" && !(store.wayl_enabled && store.wayl_token_enc)) return bad("الدفع الإلكتروني مو مفعّل بهذا المتجر");

  const reqItems = (b.items ?? []).filter((i) => /^[0-9a-f-]{36}$/i.test(i.productId) && i.qty > 0).slice(0, 50);
  if (!reqItems.length) return bad("السلة فارغة");

  const [zone] = await sql<{ fee: number }[]>`
    select fee from delivery_zones where store_id = ${store.id} and governorate = ${governorate} and enabled`;
  if (!zone) return bad(`المتجر ما يوصل لـ ${governorate} حالياً`, "governorate");

  // Prices always come from the database, never from the browser.
  const products = await sql<Product[]>`
    select * from products where store_id = ${store.id} and is_visible and id = any(${reqItems.map((i) => i.productId)}::uuid[])`;
  const items: OrderItem[] = [];
  for (const ri of reqItems) {
    const p = products.find((x) => x.id === ri.productId);
    if (!p) return bad("منتج بالسلة صار غير متوفر. احذفه وكمّل");
    const choices: Record<string, string> = {};
    for (const o of p.options) {
      const v = ri.choices?.[o.name];
      if (!v || !o.values.includes(v)) return bad(`اختار ${o.name} لـ ${p.name}`);
      choices[o.name] = v;
    }
    items.push({ productId: p.id, name: p.name, price: p.price, qty: Math.min(99, Math.floor(ri.qty)), choices, image: p.images[0] ?? null });
  }
  const subtotal = items.reduce((a, i) => a + i.price * i.qty, 0);
  const total = subtotal + zone.fee;
  const ref = newRef();

  const [order] = await sql<{ id: string }[]>`
    insert into orders (store_id, ref, customer_name, phone, governorate, address, note, items, subtotal, delivery_fee, total,
                        payment_method, payment_status)
    values (${store.id}, ${ref}, ${name}, ${phone}, ${governorate}, ${address}, ${note}, ${sql.json(items)}, ${subtotal},
            ${zone.fee}, ${total}, ${method}, ${method === "wayl" ? "pending" : "unpaid"})
    returning id`;

  if (method === "wayl") {
    const base = process.env.APP_URL ?? new URL(req.url).origin;
    const link = await createWaylLink({
      token: decryptSecret(store.wayl_token_enc!),
      env: store.wayl_env,
      referenceId: ref,
      total,
      lineItem: [
        ...items.map((i) => ({ label: `${i.name} × ${i.qty}`, amount: i.price * i.qty, type: "increase" as const })),
        { label: `توصيل ${governorate}`, amount: zone.fee, type: "increase" as const },
      ],
      webhookUrl: `${base}/api/wayl/webhook/${store.id}`,
      webhookSecret: store.wayl_webhook_secret,
      redirectionUrl: `${base}/s/${slug}/order/${ref}`,
    });
    if ("error" in link) {
      await sql`update orders set payment_status = 'failed' where id = ${order.id}`;
      return bad(`ما قدرنا نجهّز صفحة الدفع (${link.error}). جرّب الدفع عند الاستلام أو راسل المتجر`, undefined, 502);
    }
    await sql`update orders set wayl_url = ${link.url} where id = ${order.id}`;
    return Response.json({ ref, payUrl: link.url });
  }

  return Response.json({ ref });
}
