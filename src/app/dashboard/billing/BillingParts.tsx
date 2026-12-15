"use client";

import { useActionState, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CopyButton } from "@/components/CopyButton";
import { SubmitButton } from "@/components/FormBits";
import { useI18n } from "@/i18n/client";
import { f, money } from "@/i18n/format";
import type { TransferAccount } from "@/lib/db";
import { startWaylPayment, type BillingState } from "./actions";

type Plan = "basic" | "pro";
const MONTHS = [1, 3, 6, 12] as const;
type Months = (typeof MONTHS)[number];
type Method = "wayl" | "transfer";

export type CheckoutProps = {
  prices: Record<Plan, number>;
  /** Feature lines per plan, already in the merchant's language. */
  features: Record<Plan, string[]>;
  initialPlan: Plan;
  /** The store's current paid plan, marked "your plan" (null on trial). */
  currentPlan: Plan | null;
  wayl: boolean;
  /** null when transfers are not offered (no Bayo accounts and no support WhatsApp). */
  transfer: { accounts: TransferAccount[]; supportHref: string | null } | null;
  /** A receipt is already waiting for review: no second one until it is decided or cancelled. */
  pendingTransfer: boolean;
};

// The selected card/chip: a violet ring, plus a filled dot so the choice never rests on color alone.
const choice =
  "group relative cursor-pointer ring-1 ring-line has-[:checked]:ring-2 has-[:checked]:ring-bayo has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-bayo";

function Dot() {
  return (
    <span aria-hidden className="w-5 h-5 shrink-0 rounded-full border-2 border-line grid place-items-center group-has-[:checked]:border-bayo">
      <span className="w-2.5 h-2.5 rounded-full bg-bayo scale-0 group-has-[:checked]:scale-100 motion-safe:transition-transform" />
    </span>
  );
}

export function Checkout(p: CheckoutProps) {
  const { m, locale } = useI18n();
  const t = m.dashboard.billing;
  const [plan, setPlan] = useState<Plan>(p.initialPlan);
  const [months, setMonths] = useState<Months>(1);
  const methods: Method[] = [...(p.wayl ? (["wayl"] as const) : []), ...(p.transfer ? (["transfer"] as const) : [])];
  const [method, setMethod] = useState<Method | undefined>(methods[0]);
  const total = p.prices[plan] * months;
  const monthLabel = (n: Months) => t.months[`m${n}`];

  return (
    <div className="grid gap-8">
      <fieldset>
        <legend className="text-xl font-semibold">{t.plans.title}</legend>
        <div className="mt-4 grid sm:grid-cols-2 gap-4">
          {(["basic", "pro"] as const).map((key) => (
            <label key={key} className={`${choice} panel p-5 md:p-6 grid gap-4 content-start`}>
              <input type="radio" name="plan-choice" value={key} checked={plan === key} onChange={() => setPlan(key)} className="sr-only" />
              <span className="flex items-start justify-between gap-3">
                <span className="grid gap-1">
                  <span className="text-lg font-bold">{m.common.plans[key]}</span>
                  <span className="tag text-sm w-fit">{f(t.plans.perMonth, { price: money(p.prices[key], locale) })}</span>
                </span>
                <span className="flex items-center gap-2">
                  {p.currentPlan === key && <span className="rounded-full bg-chip text-muted text-xs font-medium px-2.5 py-1">{t.plans.yours}</span>}
                  <Dot />
                </span>
              </span>
              <ul className="grid gap-2 text-sm">
                {p.features[key].map((line) => (
                  <li key={line} className="flex gap-2">
                    <svg viewBox="0 0 24 24" aria-hidden className="w-4 h-4 mt-0.5 shrink-0 text-ok" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5 12.5l4.5 4.5L19 7.5" />
                    </svg>
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </label>
          ))}
        </div>
        <p className="mt-3 text-sm text-muted">{t.features.rest}</p>
      </fieldset>

      <fieldset>
        <legend className="text-xl font-semibold">{t.months.title}</legend>
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          {MONTHS.map((n) => (
            <label key={n} className={`${choice} rounded-[18px] bg-surface px-4 min-h-12 flex items-center gap-3 font-medium`}>
              <input type="radio" name="months-choice" value={n} checked={months === n} onChange={() => setMonths(n)} className="sr-only" />
              <Dot />
              {monthLabel(n)}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="panel p-5 md:p-6 flex flex-wrap items-end justify-between gap-3" aria-live="polite">
        <div>
          <p className="text-sm text-muted">{t.total}</p>
          <p className="text-3xl font-bold tabular-nums">{money(total, locale)}</p>
        </div>
        <p className="text-sm text-muted">
          {m.common.plans[plan]} · {f(t.totalLine, { price: money(p.prices[plan], locale), months: monthLabel(months) })}
        </p>
      </div>

      <section aria-labelledby="pay-title" className="grid gap-4">
        <h2 id="pay-title" className="text-xl font-semibold">
          {t.pay.title}
        </h2>
        {methods.length > 1 && (
          <fieldset>
            <legend className="sr-only">{t.pay.title}</legend>
            <div className="grid sm:grid-cols-2 gap-3">
              {methods.map((key) => (
                <label key={key} className={`${choice} rounded-[18px] bg-surface p-4 flex items-center gap-3`}>
                  <input type="radio" name="method-choice" value={key} checked={method === key} onChange={() => setMethod(key)} className="sr-only" />
                  <Dot />
                  <span className="font-semibold">{key === "wayl" ? t.pay.wayl : t.pay.transfer}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {method === "wayl" && <WaylPay plan={plan} months={months} total={total} />}
        {method === "transfer" && p.transfer && (
          <TransferPay plan={plan} months={months} accounts={p.transfer.accounts} supportHref={p.transfer.supportHref} pending={p.pendingTransfer} />
        )}
      </section>
    </div>
  );
}

function WaylPay({ plan, months, total }: { plan: Plan; months: Months; total: number }) {
  const { m, locale } = useI18n();
  const t = m.dashboard.billing.pay;
  const [state, action] = useActionState<BillingState, FormData>(startWaylPayment, undefined);
  return (
    <form action={action} className="panel p-5 md:p-6 grid gap-4">
      <p className="text-muted leading-relaxed">{t.waylHelp}</p>
      <input type="hidden" name="plan" value={plan} />
      <input type="hidden" name="months" value={months} />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <SubmitButton className="btn btn-primary max-sm:w-full" pending={m.common.loading}>
          {f(t.waylButton, { total: money(total, locale) })}
        </SubmitButton>
        {state?.error && (
          <p role="alert" className="text-sm font-medium text-bad">
            {state.error}
          </p>
        )}
      </div>
    </form>
  );
}

function TransferPay({ plan, months, accounts, supportHref, pending }: {
  plan: Plan;
  months: Months;
  accounts: TransferAccount[];
  supportHref: string | null;
  pending: boolean;
}) {
  const { m } = useI18n();
  const t = m.dashboard.billing;
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ error?: string; field?: string; ok?: boolean } | null>(null);
  const fileErr = result?.error && result.field === "file";

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const fd = new FormData(e.currentTarget);
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) return setResult({ error: t.errors.noFile, field: "file" });
    if (file.size > 12 * 1024 * 1024) return setResult({ error: t.errors.tooBig, field: "file" });
    fd.set("plan", plan);
    fd.set("months", String(months));
    setBusy(true);
    setResult(null);
    try {
      const res = await fetch("/dashboard/billing/transfer", { method: "POST", body: fd });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; field?: string };
      if (res.ok && body.ok) {
        setResult({ ok: true });
        formRef.current?.reset();
        router.refresh();
      } else setResult({ error: body.error ?? t.errors.failed, field: body.field });
    } catch {
      setResult({ error: t.errors.failed });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="panel p-5 md:p-6 grid gap-5">
      <p className="text-muted leading-relaxed">{t.pay.transferHelp}</p>
      {accounts.length > 0 ? (
        <div>
          <p className="font-medium">{t.pay.accountsTitle}</p>
          <ul className="mt-3 grid gap-3">
            {accounts.map((a, i) => (
              <li key={i} className="rounded-[18px] bg-paper ring-1 ring-line p-4 flex flex-wrap items-center gap-x-4 gap-y-2">
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-muted">
                    {t.kinds[a.kind] ?? a.kind}
                    {a.name && ` · ${a.name}`}
                  </p>
                  <p className="text-lg font-bold tabular-nums [overflow-wrap:anywhere]">
                    <bdi dir="ltr">{a.number}</bdi>
                  </p>
                </div>
                <CopyButton text={a.number} label={t.pay.copy} done={t.pay.copied} className="btn btn-sm btn-quiet max-sm:min-h-11" />
              </li>
            ))}
          </ul>
        </div>
      ) : (
        supportHref && (
          <div className="grid gap-3">
            <p>{t.pay.noAccounts}</p>
            <a href={supportHref} target="_blank" rel="noopener" className="btn btn-ghost w-fit max-sm:w-full">
              {t.pay.whatsapp}
            </a>
          </div>
        )
      )}

      {result?.ok ? (
        <p role="status" className="rounded-[18px] bg-[#e3f4ec] text-[#17603f] dark:bg-[#123325] dark:text-[#8fe0b6] p-4 font-medium">
          {t.pay.sent}
        </p>
      ) : pending ? (
        <p role="status" className="rounded-[18px] bg-chip p-4 text-sm">
          {t.errors.pendingExists}
        </p>
      ) : (
        <form ref={formRef} onSubmit={submit} className="grid gap-4 border-t border-line pt-5" noValidate>
          <div className="field">
            <label htmlFor="receipt-file" className="font-medium text-[0.95rem]">
              {t.pay.receipt}
            </label>
            <input
              id="receipt-file"
              name="file"
              type="file"
              accept="image/*"
              className="input py-2.5 file:me-3 file:rounded-full file:border-0 file:bg-chip file:px-4 file:py-1.5 file:font-medium file:text-ink"
              aria-invalid={fileErr || undefined}
              aria-describedby={fileErr ? "receipt-help receipt-err" : "receipt-help"}
            />
            <p id="receipt-help" className="text-sm text-muted">
              {t.pay.receiptHelp}
            </p>
            {fileErr && (
              <p id="receipt-err" role="alert" className="text-sm text-bad">
                {result?.error}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <button type="submit" className="btn btn-primary max-sm:w-full" disabled={busy} aria-busy={busy}>
              {busy ? t.pay.sending : t.pay.send}
            </button>
            {result?.error && !fileErr && (
              <p role="alert" className="text-sm font-medium text-bad">
                {result.error}
              </p>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
