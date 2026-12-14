import { customAlphabet } from "nanoid";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/i18n/config";
import { f } from "@/i18n/format";
import { messagesFor } from "@/i18n/messages";
import { storeAccess } from "@/lib/platform";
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
  /** The language the checkout was shown in; error messages come back in it. */
  locale?: string;
  items?: { productId: string; qty: number; choices: Record<string, string> }[];
};

export async function POST(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const b = ((await req.json().catch(() => null)) ?? {}) as Body;
  const store = await getStoreBySlug(slug);
  if (!store) return bad(messagesFor(isLocale(b.locale) ? b.locale : DEFAULT_LOCALE).store.api.notFound, undefined, 404);

  // Errors come back in the checkout's language when the store offers it, else in the store's default.
  const locale: Locale =
    isLocale(b.locale) && store.languages.includes(b.locale) ? b.locale : isLocale(store.default_lang) ? store.default_lang : DEFAULT_LOCALE;
  const { common, store: { api: t } } = messagesFor(locale);
  const govName = (g: string) => common.governorates[g] ?? g;

  if (storeAccess(store).state !== "open") return bad(t.paused, undefined, 403);
  if (b.website) return Response.json({ ref: "OK" }); // honeypot: pretend success for bots

  const name = String(b.name ?? "").trim().slice(0, 80);
  const phone = normalizeIraqiPhone(String(b.phone ?? ""));
  const governorate = String(b.governorate ?? "");
  const address = String(b.address ?? "").trim().slice(0, 300);
  const note = String(b.note ?? "").trim().slice(0, 300);
  const method = b.method === "wayl" ? "wayl" : "cod";

  if (name.length < 2) return bad(t.name, "name");
  if (!phone) return bad(t.phone, "phone");
  if (!(GOVERNORATES as readonly string[]).includes(governorate)) return bad(t.governorate, "governorate");
  if (address.length < 4) return bad(t.address, "address");
  if (method === "cod" && !store.cod_enabled) return bad(t.codOff);
  if (method === "wayl" && !(store.wayl_enabled && store.wayl_token_enc)) return bad(t.onlineOff);

  const reqItems = (b.items ?? []).filter((i) => /^[0-9a-f-]{36}$/i.test(i.productId) && i.qty > 0).slice(0, 50);
  if (!reqItems.length) return bad(t.emptyCart);

  const [zone] = await sql<{ fee: number }[]>`
    select fee from delivery_zones where store_id = ${store.id} and governorate = ${governorate} and enabled`;
  if (!zone) return bad(f(t.noDelivery, { gov: govName(governorate) }), "governorate");

  // Prices always come from the database, never from the browser.
  const products = await sql<Product[]>`
    select * from products where store_id = ${store.id} and is_visible and id = any(${reqItems.map((i) => i.productId)}::uuid[])`;
  const items: OrderItem[] = [];
  for (const ri of reqItems) {
    const p = products.find((x) => x.id === ri.productId);
    if (!p) return bad(t.unavailable);
    const choices: Record<string, string> = {};
    for (const o of p.options) {
      const v = ri.choices?.[o.name];
      if (!v || !o.values.includes(v)) return bad(f(t.chooseOption, { option: o.name, product: p.name }));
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
        { label: f(t.waylDelivery, { gov: govName(governorate) }), amount: zone.fee, type: "increase" as const },
      ],
      webhookUrl: `${base}/api/wayl/webhook/${store.id}`,
      webhookSecret: store.wayl_webhook_secret,
      redirectionUrl: `${base}/s/${slug}/order/${ref}`,
    });
    if ("error" in link) {
      await sql`update orders set payment_status = 'failed' where id = ${order.id}`;
      return bad(f(t.waylFailed, { error: link.error }), undefined, 502);
    }
    await sql`update orders set wayl_url = ${link.url} where id = ${order.id}`;
    return Response.json({ ref, payUrl: link.url });
  }

  return Response.json({ ref });
}
