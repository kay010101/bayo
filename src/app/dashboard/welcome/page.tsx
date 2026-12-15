import type { Metadata } from "next";
import { getI18n } from "@/i18n/server";
import { requireOwner } from "@/lib/auth";
import { sql } from "@/lib/db";
import { WelcomeSteps, type WelcomeStore } from "./WelcomeSteps";

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.dashboard.welcome.meta };
}

/**
 * First run, reached from the sign-up redirect. Three skippable steps toward the activation event
 * (first product added + store link shared). Never forced: /dashboard does not redirect here.
 */
export default async function WelcomePage({ searchParams }: { searchParams: Promise<{ step?: string }> }) {
  // First-run setup (store look included) is the owner's: staff go to products with the owner-only notice.
  const { store } = await requireOwner();
  const { step } = await searchParams;
  const [[{ products }], cheapest] = await Promise.all([
    sql<{ products: number }[]>`
      select count(*)::int as products from products where store_id = ${store.id} and not is_draft`,
    // The governorate with the lowest fee, when only one has it: that's the city picked here before.
    sql<{ governorate: string }[]>`
      select governorate from delivery_zones
      where store_id = ${store.id} and fee = (select min(fee) from delivery_zones where store_id = ${store.id})`,
  ]);
  // ?step=1..3 keeps the place on reload (the client writes it as the merchant moves on).
  const n = Number(step);
  const initialStep = Number.isInteger(n) && n >= 1 && n <= 3 ? n - 1 : 0;
  const s: WelcomeStore = {
    name: store.name,
    slug: store.slug,
    logo: store.logo_image_id,
    theme: store.theme,
    accent: /^#[0-9a-f]{6}$/i.test(store.accent) ? store.accent : "#111111",
    // Baghdad is cheapest for every new store (sign-up default), so it only counts as a choice for other cities.
    city: cheapest.length === 1 && cheapest[0].governorate !== "بغداد" ? cheapest[0].governorate : "",
  };
  // Same link as the dashboard home; relative when APP_URL is unset, the client then prefixes its own origin.
  const link = `${process.env.APP_URL ?? ""}/s/${store.slug}`;
  return <WelcomeSteps store={s} link={link} productCount={products} initialStep={initialStep} />;
}
