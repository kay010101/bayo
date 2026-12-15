/**
 * Data + HTTP side of the share cards: /og/p/<productId>.png and /og/s/<slug>.png.
 * Rendered bytes are kept in a small in-memory LRU keyed by the ETag (a hash of everything drawn),
 * so a link pasted into ten chats is drawn once. No database table.
 */
import { createHash } from "node:crypto";
import { isLocale, type Locale } from "@/i18n/config";
import { money } from "@/i18n/format";
import { isUuid, sql, type Store } from "@/lib/db";
import { planFeatures } from "@/lib/plan";
import { storeAccess } from "@/lib/platform";
import { renderBayoCard, renderMarkOnly, renderPhotoOnly, renderProductCard, renderStoreCard, type CardStore, type Encoded } from "./render";

/** Bump when the drawing changes, so cached cards (ours, CDNs', apps') are redrawn. */
const VERSION = "1";

const CACHE_OK = "public, max-age=86400, stale-while-revalidate=604800";
/** Fallback images (missing data, font trouble) are only kept briefly so the real card shows up soon. */
const CACHE_SHORT = "public, max-age=300";

// ---------------------------------------------------------------------------------------------------------
// LRU of rendered cards

const MAX_ENTRIES = 120;
const MAX_BYTES = 48 * 1024 * 1024;
const lru = new Map<string, Encoded>();
let lruBytes = 0;
const inflight = new Map<string, Promise<{ img: Encoded; ok: boolean }>>();

function lruGet(key: string) {
  const hit = lru.get(key);
  if (hit) {
    lru.delete(key);
    lru.set(key, hit);
  }
  return hit;
}

function lruSet(key: string, img: Encoded) {
  if (lru.has(key)) return;
  lru.set(key, img);
  lruBytes += img.body.length;
  while (lru.size > MAX_ENTRIES || lruBytes > MAX_BYTES) {
    const oldest = lru.keys().next().value as string;
    lruBytes -= lru.get(oldest)!.body.length;
    lru.delete(oldest);
  }
}

// ---------------------------------------------------------------------------------------------------------

type StoreBits = Pick<
  Store,
  "id" | "slug" | "name" | "tagline" | "accent" | "logo_image_id" | "default_lang" | "plan" | "status" | "suspended_reason" | "trial_ends_at" | "plan_ends_at"
>;

/** Crawlers send no cookies, so cards use the store's default language. */
const cardLocale = (s: Pick<Store, "default_lang">): Locale => (isLocale(s.default_lang) ? s.default_lang : "ar");
const open = (s: StoreBits) => storeAccess(s).state === "open";

/** Image bytes, preferring a stored resized copy (smaller to decode) over the original. */
async function imageBytes(id: string | null | undefined, w: number): Promise<Buffer | null> {
  if (!id || !isUuid(id)) return null;
  const [row] = await sql<{ data: Buffer | null }[]>`
    select coalesce(
      (select data from image_variants where image_id = ${id} and w = ${w}),
      (select data from images where id = ${id})
    ) as data`;
  return row?.data ?? null;
}

const etagOf = (parts: unknown[]) => `"og${VERSION}-${createHash("sha1").update(JSON.stringify(parts)).digest("base64url").slice(0, 22)}"`;

function cardStore(s: StoreBits, logo: Buffer | null): CardStore {
  return {
    name: s.name,
    tagline: s.tagline ?? "",
    accent: s.accent,
    logo,
    locale: cardLocale(s),
    branding: !planFeatures(s).hideBranding,
  };
}

/** Draw with the given renderer; on any failure fall back to the photo alone, then the plain Bayo card. */
async function draw(render: () => Promise<Encoded>, photo: () => Promise<Buffer | null>, locale: Locale): Promise<{ img: Encoded; ok: boolean }> {
  try {
    return { img: await render(), ok: true };
  } catch (e) {
    console.error("[og] render failed", e);
  }
  try {
    const p = await photo();
    if (p) return { img: await renderPhotoOnly(p), ok: false };
  } catch {
    /* next fallback */
  }
  try {
    return { img: await renderBayoCard(locale), ok: false };
  } catch {
    return { img: await renderMarkOnly(), ok: false };
  }
}

/** Serve from cache or draw once (concurrent requests for the same card share one render). */
async function respond(req: Request, etag: string, cacheable: boolean, make: () => Promise<{ img: Encoded; ok: boolean }>): Promise<Response> {
  const head = { ETag: etag, "X-Content-Type-Options": "nosniff", "Cross-Origin-Resource-Policy": "cross-origin" };
  if (cacheable && req.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers: { ...head, "Cache-Control": CACHE_OK } });

  let img = cacheable ? lruGet(etag) : undefined;
  let ok = true;
  if (!img) {
    let job = inflight.get(etag);
    if (!job) {
      job = make().finally(() => inflight.delete(etag));
      inflight.set(etag, job);
    }
    const out = await job;
    img = out.img;
    ok = out.ok && cacheable;
    if (ok) lruSet(etag, img);
  }
  return new Response(new Uint8Array(img.body), {
    headers: {
      ...(ok ? head : { "X-Content-Type-Options": "nosniff", "Cross-Origin-Resource-Policy": "cross-origin" }),
      "Content-Type": img.type,
      "Content-Length": String(img.body.length),
      "Cache-Control": ok ? CACHE_OK : CACHE_SHORT,
    },
  });
}

/** The plain Bayo card (paused stores, unknown ids). */
function bayo(req: Request, locale: Locale = "ar") {
  return respond(req, etagOf(["bayo", locale]), true, async () => {
    try {
      return { img: await renderBayoCard(locale), ok: true };
    } catch (e) {
      console.error("[og] bayo card failed", e);
      return { img: await renderMarkOnly(), ok: false };
    }
  });
}

/** Never a 500: a 1×1 violet PNG if even the shape-only card can't be drawn. */
const LAST_RESORT = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4ry/xHwAFvAJ/1vcqpQAAAABJRU5ErkJggg==", "base64");
async function never500(req: Request, run: () => Promise<Response>): Promise<Response> {
  try {
    return await run();
  } catch (e) {
    console.error("[og] failed", e);
    try {
      const img = await renderMarkOnly();
      return new Response(new Uint8Array(img.body), { headers: { "Content-Type": img.type, "Cache-Control": CACHE_SHORT } });
    } catch {
      return new Response(new Uint8Array(LAST_RESORT), { headers: { "Content-Type": "image/png", "Cache-Control": CACHE_SHORT } });
    }
  }
}

// ---------------------------------------------------------------------------------------------------------
// Product card

type ProductRow = StoreBits & {
  product_id: string;
  product_name: string;
  price: number;
  compare_price: number | null;
  image: string | null;
};

export function productCard(req: Request, file: string): Promise<Response> {
  return never500(req, async () => {
    const id = /^([0-9a-f-]{36})\.png$/i.exec(file)?.[1];
    if (!id || !isUuid(id)) return bayo(req);
    const [row] = await sql<ProductRow[]>`
      select p.id as product_id, p.name as product_name, p.price, p.compare_price, p.images[1] as image,
             s.id, s.slug, s.name, s.tagline, s.accent, s.logo_image_id, s.default_lang, s.plan, s.status,
             s.suspended_reason, s.trial_ends_at, s.plan_ends_at
      from products p join stores s on s.id = p.store_id
      where p.id = ${id} and p.is_visible and not p.is_draft`;
    if (!row) return bayo(req);
    const locale = cardLocale(row);
    if (!open(row)) return bayo(req, locale);

    const store = cardStore(row, null);
    const compare = row.compare_price && row.compare_price > row.price ? money(row.compare_price, locale) : null;
    const etag = etagOf(["p", row.product_id, row.product_name, row.price, compare, row.image, row.name, row.logo_image_id, row.accent, locale, store.branding]);
    return respond(req, etag, true, () =>
      draw(
        async () => {
          const [photo, logo] = await Promise.all([imageBytes(row.image, 960), imageBytes(row.logo_image_id, 320)]);
          return renderProductCard({ store: { ...store, logo }, name: row.product_name, price: money(row.price, locale), compare, photo });
        },
        () => imageBytes(row.image, 1400),
        locale,
      ),
    );
  });
}

// ---------------------------------------------------------------------------------------------------------
// Store card

export function storeCard(req: Request, file: string): Promise<Response> {
  return never500(req, async () => {
    const slug = /^([a-z0-9-]{1,64})\.png$/i.exec(file)?.[1]?.toLowerCase();
    if (!slug) return bayo(req);
    const [s] = await sql<StoreBits[]>`
      select id, slug, name, tagline, accent, logo_image_id, default_lang, plan, status, suspended_reason, trial_ends_at, plan_ends_at
      from stores where slug = ${slug} limit 1`;
    if (!s) return bayo(req);
    const locale = cardLocale(s);
    if (!open(s)) return bayo(req, locale);

    const picks = await sql<{ image: string }[]>`
      select images[1] as image from products
      where store_id = ${s.id} and is_visible and not is_draft and cardinality(images) > 0
      order by sort desc, created_at desc limit 4`;
    const ids = picks.map((p) => p.image);
    const store = cardStore(s, null);
    const etag = etagOf(["s", s.slug, s.name, s.tagline, s.logo_image_id, s.accent, locale, store.branding, ids]);
    return respond(req, etag, true, () =>
      draw(
        async () => {
          const [logo, ...thumbs] = await Promise.all([imageBytes(s.logo_image_id, 320), ...ids.map((id) => imageBytes(id, 640))]);
          return renderStoreCard({ store: { ...store, logo }, thumbs: thumbs.filter((t): t is Buffer => !!t) });
        },
        () => imageBytes(ids[0], 1400),
        locale,
      ),
    );
  });
}

