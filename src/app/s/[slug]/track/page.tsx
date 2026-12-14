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
    <div className="mx-auto max-w-xl px-4 py-10">
      <h1 className="sf-display text-3xl font-bold">{t.title}</h1>
      <p className="sf-muted mt-2 mb-8">{t.intro}</p>
      <MyOrders slug={slug} />
      <TrackForm slug={slug} />
    </div>
  );
}
