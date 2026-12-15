import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { loadStore, storeI18n } from "../store";
import { MyOrders } from "./MyOrders";
import { TrackForm } from "./TrackForm";

type P = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const store = await loadStore((await params).slug);
  if (!store) return {};
  const { m } = await storeI18n(store);
  return { title: m.store.track.meta, robots: { index: false } };
}

export default async function TrackPage({ params }: P) {
  const { slug } = await params;
  const store = await loadStore(slug);
  if (!store) notFound();
  const { m } = await storeI18n(store);
  const t = m.store.track;

  return (
    <div className="mx-auto max-w-xl px-4 pt-8 pb-10 md:pt-12">
      <h1 className="sf-display text-3xl md:text-4xl font-bold leading-tight text-balance">{t.title}</h1>
      <p className="sf-muted mt-3 mb-8 text-pretty max-w-md">{t.intro}</p>
      <MyOrders slug={slug} />
      <TrackForm slug={slug} />
    </div>
  );
}
