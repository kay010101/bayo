import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { sql } from "@/lib/db";
import { GOVERNORATES } from "@/lib/iraq";
import { loadStore, storeI18n } from "../store";
import { Checkout } from "./Checkout";

type P = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const store = await loadStore((await params).slug);
  if (!store) return {};
  const { m } = await storeI18n(store);
  return { title: m.store.meta.cart, robots: { index: false } };
}

export default async function CartPage({ params }: P) {
  const { slug } = await params;
  const store = await loadStore(slug);
  if (!store) notFound();
  const { m } = await storeI18n(store);
  const rows = await sql<{ governorate: string; fee: number }[]>`
    select governorate, fee from delivery_zones where store_id = ${store.id} and enabled`;
  const zones = GOVERNORATES.flatMap((g) => {
    const r = rows.find((x) => x.governorate === g);
    return r ? [{ governorate: g, fee: r.fee }] : [];
  });
  const canPayOnline = store.wayl_enabled && !!store.wayl_token_enc;
  // Only offer the discount-code field when the store has a coupon that could work right now.
  const [{ hasCoupons }] = await sql<{ hasCoupons: boolean }[]>`
    select exists (
      select 1 from coupons
      where store_id = ${store.id} and active and (expires_at is null or expires_at > now())
        and (max_uses is null or used < max_uses)
    ) as "hasCoupons"`;

  // The transfer option names the store's own accounts ("Transfer (ZainCash / FIB)"), not a fixed list.
  const transferKinds = [...new Set((store.transfer_accounts ?? []).map((a) => a.kind))];

  return (
    <div className="mx-auto max-w-5xl px-4 pt-8 pb-10 md:pt-12">
      <h1 className="sf-display text-3xl md:text-4xl font-bold leading-tight">{m.store.cart.title}</h1>
      <Checkout
        slug={slug}
        zones={zones}
        cod={store.cod_enabled}
        online={canPayOnline}
        coupons={hasCoupons}
        transfer={store.transfer_enabled && store.transfer_accounts.length > 0}
        transferKinds={transferKinds}
      />
    </div>
  );
}
