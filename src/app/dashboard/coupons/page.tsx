import type { Metadata } from "next";
import { CopyButton } from "@/components/CopyButton";
import { SubmitButton } from "@/components/FormBits";
import { requireStore } from "@/lib/auth";
import { sql } from "@/lib/db";
import { getI18n } from "@/i18n/server";
import { dateFmt, f, money, num } from "@/i18n/format";
import { setCouponActive } from "./actions";
import { CreateCouponForm, DeleteCouponButton } from "./CouponParts";

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.dashboard.coupons.title };
}

type CouponRow = {
  id: string;
  code: string;
  kind: "percent" | "fixed";
  value: number;
  min_subtotal: number;
  max_uses: number | null;
  used: number;
  expires_at: Date | null;
  active: boolean;
  expired: boolean;
};

const STATUS_TONE = {
  active: "bg-[#e3f4ec] text-[#17603f] dark:bg-[#123325] dark:text-[#8fe0b6]",
  paused: "bg-chip text-muted",
  expired: "bg-[#fbe4e8] text-[#7d1426] dark:bg-[#3a1520] dark:text-[#ffc2cb]",
  usedUp: "bg-[#fbe4e8] text-[#7d1426] dark:bg-[#3a1520] dark:text-[#ffc2cb]",
} as const;

export default async function CouponsPage() {
  const { store } = await requireStore();
  const { m, locale } = await getI18n();
  const t = m.dashboard.coupons;
  const fmt = dateFmt(locale, { dateStyle: "medium" });
  const appUrl = process.env.APP_URL ?? "";
  const storeLink = appUrl ? `${appUrl.replace(/\/$/, "")}/s/${store.slug}` : "";

  const coupons = await sql<CouponRow[]>`
    select id, code, kind, value, min_subtotal, max_uses, used, expires_at, active,
           (expires_at is not null and expires_at <= now()) as expired
    from coupons where store_id = ${store.id}
    order by active desc, created_at desc
    limit 200`;

  const valueText = (c: CouponRow) => (c.kind === "percent" ? `${num(c.value, locale)}%` : money(c.value, locale));

  return (
    <div className="grid gap-8">
      <div>
        <h1 className="text-3xl font-bold">{t.title}</h1>
        <p className="mt-2 text-muted max-w-2xl leading-relaxed">{t.intro}</p>
      </div>

      <CreateCouponForm />

      <section aria-labelledby="coupon-list">
        <h2 id="coupon-list" className="text-xl font-semibold">
          {t.listTitle}
        </h2>
        {coupons.length === 0 ? (
          <div className="mt-4 panel px-6 py-10 text-center">
            <span aria-hidden className="mx-auto w-14 h-14 rounded-full bg-chip text-bayo grid place-items-center">
              <svg viewBox="0 0 24 24" className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 6h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4zM9.5 14.5l5-5M9.5 9.5h.01M14.5 14.5h.01" />
              </svg>
            </span>
            <p className="mt-4 text-muted max-w-md mx-auto leading-relaxed">{t.empty}</p>
          </div>
        ) : (
          <ul className="mt-4 grid gap-4">
            {coupons.map((c) => {
              const usedUp = c.max_uses != null && c.used >= c.max_uses;
              const status = !c.active ? "paused" : c.expired ? "expired" : usedUp ? "usedUp" : "active";
              const value = valueText(c);
              const expiry = c.expires_at ? fmt.format(new Date(c.expires_at)) : "";
              const caption = [
                f(t.caption, { code: c.code, value }),
                c.min_subtotal > 0 ? f(t.captionMin, { min: money(c.min_subtotal, locale) }) : "",
                expiry ? f(t.captionUntil, { date: expiry }) : "",
                storeLink ? f(t.captionLink, { link: storeLink }) : "",
              ]
                .filter(Boolean)
                .join("\n");
              return (
                <li key={c.id} className="panel p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-2xl font-bold tracking-wide [overflow-wrap:anywhere]">
                        <bdi dir="ltr">{c.code}</bdi>
                      </p>
                      <p className="mt-1">
                        <span className="tag text-sm">{f(t.off, { value })}</span>
                      </p>
                    </div>
                    <span className={`shrink-0 rounded-full px-3 py-1 text-sm font-medium ${STATUS_TONE[status]}`}>{t.status[status]}</span>
                  </div>

                  <ul className="mt-4 grid sm:grid-cols-3 gap-x-6 gap-y-1.5 text-sm rounded-[16px] bg-paper/70 p-3 sm:bg-transparent sm:p-0 text-muted">
                    <li>{c.min_subtotal > 0 ? f(t.minLine, { min: money(c.min_subtotal, locale) }) : t.noMin}</li>
                    <li>
                      {c.max_uses != null
                        ? f(t.uses, { used: num(c.used, locale), max: num(c.max_uses, locale) })
                        : f(t.usesUnlimited, { used: num(c.used, locale) })}
                    </li>
                    <li>{expiry ? f(t.expires, { date: expiry }) : t.noExpiry}</li>
                  </ul>

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
                    <CopyButton text={c.code} label={t.copyCode} done={t.copied} className="btn btn-sm btn-quiet max-sm:min-h-11" />
                    <CopyButton text={caption} label={t.copyCaption} done={t.copied} className="btn btn-sm btn-quiet max-sm:min-h-11" />
                    <form action={setCouponActive} className="sm:ms-auto">
                      <input type="hidden" name="id" value={c.id} />
                      <input type="hidden" name="active" value={c.active ? "0" : "1"} />
                      <SubmitButton className="btn btn-sm btn-quiet max-sm:min-h-11" pending={m.common.loading}>
                        {c.active ? t.pause : t.activate}
                      </SubmitButton>
                    </form>
                    <DeleteCouponButton id={c.id} code={c.code} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
