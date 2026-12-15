import type { Metadata } from "next";
import { CopyButton } from "@/components/CopyButton";
import { SubmitButton } from "@/components/FormBits";
import { requireOwner } from "@/lib/auth";
import { sql } from "@/lib/db";
import { getI18n } from "@/i18n/server";
import { dateFmt, f, money, num } from "@/i18n/format";
import { setCouponActive } from "./actions";
import { CreateCouponForm, DeleteCouponButton, EditCoupon } from "./CouponParts";
import { Badge, EmptyState, H2, PageHeader, toneOf } from "../_ui/kit";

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
  /** The end date as YYYY-MM-DD in Baghdad, for the edit form ("" = none). */
  expires_day: string;
};

export default async function CouponsPage() {
  // Owner only (staff are sent to products with the "owner only" notice): coupons are money off every order.
  const { store } = await requireOwner();
  const { m, locale } = await getI18n();
  const t = m.dashboard.coupons;
  const fmt = dateFmt(locale, { dateStyle: "medium" });
  const appUrl = process.env.APP_URL ?? "";
  const storeLink = appUrl ? `${appUrl.replace(/\/$/, "")}/s/${store.slug}` : "";

  const coupons = await sql<CouponRow[]>`
    select id, code, kind, value, min_subtotal, max_uses, used, expires_at, active,
           (expires_at is not null and expires_at <= now()) as expired,
           coalesce(to_char(expires_at at time zone 'Asia/Baghdad', 'YYYY-MM-DD'), '') as expires_day
    from coupons where store_id = ${store.id}
    order by active desc, created_at desc
    limit 200`;

  const valueText = (c: CouponRow) => (c.kind === "percent" ? `${num(c.value, locale)}%` : money(c.value, locale));

  return (
    <div className="grid gap-8">
      <PageHeader title={t.title} sub={t.intro} />

      <CreateCouponForm />

      <section aria-labelledby="coupon-list">
        <h2 id="coupon-list" className={H2}>
          {t.listTitle}
        </h2>
        {coupons.length === 0 ? (
          <EmptyState
            icon="coupon"
            className="mt-3"
            action={
              <a href="#c-code" className="btn btn-sm btn-quiet min-h-11">
                {t.newTitle}
              </a>
            }
          >
            {t.empty}
          </EmptyState>
        ) : (
          <ul className="mt-3 grid gap-4">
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
                <li key={c.id} className="panel p-5 md:p-6">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-2xl font-bold tracking-wide [overflow-wrap:anywhere]">
                        <bdi dir="ltr">{c.code}</bdi>
                      </p>
                      <p className="mt-1">
                        <span className="tag text-sm">{f(t.off, { value })}</span>
                      </p>
                    </div>
                    <Badge tone={toneOf("coupon", status)} dot={status === "active"}>{t.status[status]}</Badge>
                  </div>

                  <ul className="mt-4 grid sm:grid-cols-3 gap-x-6 gap-y-1.5 text-sm tabular-nums rounded-[20px] bg-paper/70 p-4 sm:rounded-none sm:bg-transparent sm:p-0 text-muted">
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
                  <EditCoupon id={c.id} code={c.code} maxUses={c.max_uses} expires={c.expires_day} />
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
