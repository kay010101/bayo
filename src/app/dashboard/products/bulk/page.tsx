import type { Metadata } from "next";
import Link from "next/link";
import { f, num } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { requireStore } from "@/lib/auth";
import { BulkUploader } from "./BulkUploader";
import { BULK_MAX } from "./limits";

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.dashboard.bulk.meta };
}

export default async function BulkUpload() {
  await requireStore();
  const { m, locale } = await getI18n();
  const t = m.dashboard.bulk;
  return (
    <div className="max-w-3xl">
      <Link href="/dashboard/products" className="inline-flex items-center gap-1 min-h-11 -ms-1 pe-2 text-muted hover:text-ink">
        {/* Points back toward where reading starts: left in English, right in RTL. */}
        <svg viewBox="0 0 24 24" aria-hidden className="w-4 h-4 rtl:rotate-180" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M15 6l-6 6 6 6" />
        </svg>
        {m.dashboard.products.back}
      </Link>
      <h1 className="text-3xl font-bold">{t.title}</h1>
      <p className="mt-2 mb-6 text-muted max-w-xl">{f(t.intro, { max: num(BULK_MAX, locale) })}</p>
      <BulkUploader />
    </div>
  );
}
