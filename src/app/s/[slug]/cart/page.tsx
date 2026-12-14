import { notFound } from "next/navigation";
import { getStoreBySlug, sql } from "@/lib/db";
import { GOVERNORATES } from "@/lib/iraq";
import { Checkout } from "./Checkout";

export const metadata = { title: "السلة" };

export default async function CartPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const store = await getStoreBySlug(slug);
  if (!store) notFound();
  const rows = await sql<{ governorate: string; fee: number }[]>`
    select governorate, fee from delivery_zones where store_id = ${store.id} and enabled`;
  const zones = GOVERNORATES.flatMap((g) => {
    const r = rows.find((x) => x.governorate === g);
    return r ? [{ governorate: g, fee: r.fee }] : [];
  });
  const canPayOnline = store.wayl_enabled && !!store.wayl_token_enc;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="sf-display text-3xl font-bold">السلة</h1>
      <Checkout slug={slug} zones={zones} cod={store.cod_enabled} online={canPayOnline} />
    </div>
  );
}
