import type { Metadata } from "next";
import Link from "next/link";
import { SubmitButton } from "@/components/FormBits";
import { dateFmt, f, money, num } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { requireStore } from "@/lib/auth";
import { sql } from "@/lib/db";
import { PLAN_FEATURES } from "@/lib/plan";
import { getSettings, storeAccess } from "@/lib/platform";
import { cancelRequest } from "./actions";
import { Checkout } from "./BillingParts";
import { bayoTransferAccounts, platformWayl, type SubscriptionRequest } from "./platform";

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.dashboard.billing.title };
}

/** `fresh`: an unpaid Wayl link is offered again for a day. `just_decided`: decided within the last hour. */
type Row = SubscriptionRequest & { reason: string | null; fresh: boolean; just_decided: boolean };

const TONE = {
  good: "bg-[#e3f4ec] text-[#17603f] dark:bg-[#123325] dark:text-[#8fe0b6]",
  warn: "bg-[#fff3c4] text-[#5c4300] dark:bg-[#33290a] dark:text-[#ffe08a]",
  bad: "bg-[#fbe4e8] text-[#7d1426] dark:bg-[#3a1520] dark:text-[#ffc2cb]",
  info: "bg-[#ebe6ff] text-[#2c1499] dark:bg-[#231a4d] dark:text-[#d6ccff]",
  quiet: "bg-chip text-muted",
} as const;

const STATUS_TONE: Record<SubscriptionRequest["status"], keyof typeof TONE> = {
  pending: "warn",
  paid: "good",
  failed: "bad",
  rejected: "bad",
  cancelled: "quiet",
};

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ paid?: string }> }) {
  const { session, store } = await requireStore();
  const { m, locale } = await getI18n();
  const t = m.dashboard.billing;

  const [u] = await sql<{ role: string }[]>`select role from users where id = ${session.uid}`;
  if (!u || u.role === "staff") {
    return (
      <div className="grid gap-6">
        <h1 className="text-3xl font-bold">{t.title}</h1>
        <p className="panel p-6 text-muted">{t.ownerOnly}</p>
      </div>
    );
  }

  const [settings, rows, { paid }] = await Promise.all([
    getSettings(),
    sql<Row[]>`
      select r.*,
        (r.created_at > now() - interval '1 day') as fresh,
        coalesce(r.decided_at > now() - interval '1 hour', false) as just_decided,
        (select a.detail->>'reason' from admin_audit a
          where a.action = 'reject_subscription' and a.target_type = 'store' and a.target_id = r.store_id::text
            and a.detail->>'request_id' = r.id::text
          order by a.id desc limit 1) as reason
      from subscription_requests r where r.store_id = ${store.id}
      order by r.created_at desc limit 20`,
    searchParams,
  ]);

  const access = storeAccess(store);
  const fmtDate = dateFmt(locale, { dateStyle: "medium" });
  const fmtDateTime = dateFmt(locale, { dateStyle: "medium", timeStyle: "short" });
  const monthLabel = (n: number) => (t.months as Record<string, string>)[`m${n}`] ?? num(n, locale);
  const planName = (p: string) => m.common.plans[p] ?? p;

  // ----- Current subscription -----
  const stateKey =
    access.state === "suspended" ? "suspended"
    : access.state === "trial_expired" ? "trialExpired"
    : access.state === "plan_expired" ? "planExpired"
    : access.kind === "trial" ? "trial"
    : "active";
  const stateTone: keyof typeof TONE =
    stateKey === "suspended" ? "bad" : stateKey === "active" ? "good" : stateKey === "trial" ? "info" : "warn";
  const isTrial = store.plan === "trial";
  const endsAt = isTrial ? store.trial_ends_at : store.plan_ends_at;
  const daysLeft = access.state === "open" ? access.daysLeft : null;

  // ----- Payment options -----
  const wayl = !!platformWayl();
  const accounts = bayoTransferAccounts();
  const support = settings.support_whatsapp;
  const supportHref = support
    ? `https://wa.me/${support}?text=${encodeURIComponent(f(t.pay.whatsappMessage, { name: store.name, slug: store.slug }))}`
    : null;
  const transfer = accounts.length || supportHref ? { accounts, supportHref } : null;
  const pendingTransfer = rows.some((r) => r.method === "transfer" && r.status === "pending");

  const featureLines = (key: "basic" | "pro") => {
    const p = PLAN_FEATURES[key];
    return [
      p.hideBranding ? t.features.hideBranding : t.features.showBranding,
      p.staffSeats > 0 ? f(p.staffSeats === 1 ? t.features.staff.one : t.features.staff.other, { n: num(p.staffSeats, locale) }) : t.features.noStaff,
      f(t.features.ai, { n: num(p.aiPerMonth, locale) }),
    ];
  };
  const currentPlan = !isTrial && (store.plan === "basic" || store.plan === "pro") ? store.plan : null;

  // ----- Back from Wayl -----
  const lastWayl = rows.find((r) => r.method === "wayl");
  const justPaid = !!lastWayl && lastWayl.status === "paid" && lastWayl.just_decided;

  return (
    <div className="grid gap-8">
      <div>
        <h1 className="text-3xl font-bold">{t.title}</h1>
        <p className="mt-2 text-muted max-w-2xl leading-relaxed">{t.intro}</p>
      </div>

      {paid === "1" &&
        (justPaid ? (
          <p role="status" className={`rounded-[20px] p-4 font-medium ${TONE.good}`}>
            {t.back.done}
          </p>
        ) : (
          <div role="status" className={`rounded-[20px] p-4 flex flex-wrap items-center gap-3 text-sm ${TONE.info}`}>
            <p className="flex-1 min-w-[14rem]">{t.back.waiting}</p>
            <Link href="/dashboard/billing?paid=1" className="btn btn-sm btn-quiet max-sm:w-full max-sm:min-h-11">
              {t.back.refresh}
            </Link>
          </div>
        ))}

      <section aria-labelledby="current-title" className="panel p-5 md:p-6">
        <h2 id="current-title" className="text-xl font-semibold">
          {t.current.title}
        </h2>
        <dl className="mt-4 grid sm:grid-cols-3 gap-4">
          <div>
            <dt className="text-sm text-muted">{t.current.plan}</dt>
            <dd className="mt-1 text-lg font-bold">{planName(isTrial ? "trial" : store.plan)}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted">{t.current.status}</dt>
            <dd className="mt-1">
              <span className={`inline-flex items-center rounded-full px-3 py-1 text-sm font-medium ${TONE[stateTone]}`}>
                {t.current.states[stateKey]}
              </span>
            </dd>
          </div>
          <div>
            <dt className="text-sm text-muted">{t.current.ends}</dt>
            <dd className="mt-1 font-medium">
              {endsAt ? fmtDate.format(new Date(endsAt)) : t.current.noEnd}
              {daysLeft != null && (
                <span className="tag tag-flat text-xs ms-2">
                  {f(daysLeft === 1 ? t.current.daysLeft.one : t.current.daysLeft.other, { n: num(daysLeft, locale) })}
                </span>
              )}
            </dd>
          </div>
        </dl>
        {!isTrial && store.plan_ends_at && <p className="mt-4 text-sm text-muted">{t.current.extendNote}</p>}
      </section>

      {wayl || transfer ? (
        <Checkout
          prices={{ basic: settings.price_basic, pro: settings.price_pro }}
          features={{ basic: featureLines("basic"), pro: featureLines("pro") }}
          initialPlan={currentPlan ?? "pro"}
          currentPlan={currentPlan}
          wayl={wayl}
          transfer={transfer}
          pendingTransfer={pendingTransfer}
        />
      ) : (
        <p className="panel p-6 text-muted">{t.pay.noneNoSupport}</p>
      )}

      <section aria-labelledby="history-title">
        <h2 id="history-title" className="text-xl font-semibold">
          {t.history.title}
        </h2>
        {rows.length === 0 ? (
          <p className="mt-4 panel p-6 text-muted">{t.history.empty}</p>
        ) : (
          <ul className="mt-4 grid gap-3">
            {rows.map((r) => {
              const created = new Date(r.created_at);
              const waitingPay = r.method === "wayl" && r.status === "pending";
              const canContinue = waitingPay && !!r.wayl_url && r.fresh;
              const label = waitingPay ? t.history.waitingPay : (t.history.status[r.status] ?? r.status);
              return (
                <li key={r.id} className="panel p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold">
                        {f(t.history.line, { plan: planName(r.plan), months: monthLabel(r.months) })}
                        <span className="text-muted font-normal"> · {money(r.amount, locale)}</span>
                      </p>
                      <p className="mt-1 text-sm text-muted">
                        {t.history.method[r.method] ?? r.method} · <time dateTime={created.toISOString()}>{fmtDateTime.format(created)}</time>
                      </p>
                    </div>
                    <span className={`shrink-0 rounded-full px-3 py-1 text-sm font-medium ${TONE[waitingPay ? "info" : STATUS_TONE[r.status]]}`}>
                      {label}
                    </span>
                  </div>
                  {r.status === "rejected" && r.reason && <p className="mt-3 text-sm">{f(t.history.reason, { reason: r.reason })}</p>}
                  {(r.receipt_image_id || r.status === "pending") && (
                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
                      {r.receipt_image_id && (
                        <a href={`/dashboard/billing/receipt/${r.id}`} target="_blank" rel="noopener" className="btn btn-sm btn-quiet max-sm:min-h-11">
                          {t.history.receipt}
                        </a>
                      )}
                      {canContinue && (
                        <a href={r.wayl_url!} className="btn btn-sm btn-primary max-sm:min-h-11">
                          {t.history.continue}
                        </a>
                      )}
                      {r.status === "pending" && (
                        <form action={cancelRequest} className="sm:ms-auto">
                          <input type="hidden" name="id" value={r.id} />
                          <SubmitButton className="btn btn-sm btn-quiet max-sm:min-h-11" pending={m.common.loading}>
                            <span aria-hidden>{t.history.cancel}</span>
                            <span className="sr-only">{f(t.history.cancelLabel, { date: fmtDateTime.format(created) })}</span>
                          </SubmitButton>
                        </form>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
