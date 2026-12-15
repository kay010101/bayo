import type { Metadata } from "next";
import { f, num } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { requireStore } from "@/lib/auth";
import { BulkUploader } from "./BulkUploader";
import { BULK_MAX } from "./limits";
import { PageHeader } from "../../_ui/kit";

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
      <PageHeader
        title={t.title}
        sub={f(t.intro, { max: num(BULK_MAX, locale) })}
        back={{ href: "/dashboard/products", label: m.dashboard.products.back }}
        className="mb-6"
      />
      <BulkUploader />
    </div>
  );
}
