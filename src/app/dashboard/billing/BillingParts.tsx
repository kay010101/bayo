"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CopyButton } from "@/components/CopyButton";
import { SubmitButton } from "@/components/FormBits";
import { useI18n } from "@/i18n/client";
import { f, money } from "@/i18n/format";
import type { TransferAccount } from "@/lib/db";
import { startWaylPayment, type BillingState } from "./actions";
import { Spinner } from "@/components/FormBits";
import { prepareImage } from "@/components/ImageUploader";
import { Badge, CARD, H2, Icon, Notice } from "../_ui/kit";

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
  "group relative cursor-pointer ring-1 ring-line transition-shadow duration-(--dur-base) ease-(--ease-soft) motion-reduce:transition-none hover:shadow-lift has-[:checked]:ring-2 has-[:checked]:ring-bayo has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-bayo";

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
        <legend className={H2}>{t.plans.title}</legend>
        <div className="mt-4 grid sm:grid-cols-2 gap-4">
          {(["basic", "pro"] as const).map((key) => (
            <label key={key} className={`${choice} ${CARD} grid gap-4 content-start`}>
              <input type="radio" name="plan-choice" value={key} checked={plan === key} onChange={() => setPlan(key)} className="sr-only" />
              <span className="flex items-start justify-between gap-3">
                <span className="grid gap-1">
                  <span className="text-lg font-bold">{m.common.plans[key]}</span>
                  <span className="tag text-sm w-fit">{f(t.plans.perMonth, { price: money(p.prices[key], locale) })}</span>
                </span>
                <span className="flex items-center gap-2">
                  {p.currentPlan === key && <Badge tone="neutral">{t.plans.yours}</Badge>}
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
        <legend className={H2}>{t.months.title}</legend>
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          {MONTHS.map((n) => (
            <label key={n} className={`${choice} rounded-[20px] bg-surface px-4 min-h-14 flex items-center gap-3 font-medium`}>
              <input type="radio" name="months-choice" value={n} checked={months === n} onChange={() => setMonths(n)} className="sr-only" />
              <Dot />
              {monthLabel(n)}
            </label>
          ))}
        </div>
      </fieldset>

      <div className={`${CARD} flex flex-wrap items-end justify-between gap-3`} aria-live="polite">
        <div>
          <p className="text-sm text-muted">{t.total}</p>
          <p className="mt-1 text-3xl font-bold tabular-nums leading-tight">{money(total, locale)}</p>
        </div>
        <p className="text-sm text-muted">
          {m.common.plans[plan]} · {f(t.totalLine, { price: money(p.prices[plan], locale), months: monthLabel(months) })}
        </p>
      </div>

      <section aria-labelledby="pay-title" className="grid gap-4">
        <h2 id="pay-title" className={H2}>
          {t.pay.title}
        </h2>
        {methods.length > 1 && (
          <fieldset>
            <legend className="sr-only">{t.pay.title}</legend>
            <div className="grid sm:grid-cols-2 gap-3">
              {methods.map((key) => (
                <label key={key} className={`${choice} rounded-[20px] bg-surface p-4 flex items-center gap-3`}>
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
    <form action={action} className={`${CARD} grid gap-4`}>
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
  const [phase, setPhase] = useState<"preparing" | "sending" | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileErr = result?.error && result.field === "file";

  // The preview is a local object URL: let it go when the photo changes (in pick) or the form goes away.
  const urlRef = useRef<string | null>(null);
  useEffect(() => () => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
  }, []);

  function pick(next: File | null) {
    if (next && !next.type.startsWith("image/") && !/\.(jpe?g|png|webp|gif|heic|heif|avif)$/i.test(next.name)) {
      setResult({ error: t.errors.notImage, field: "file" });
      if (inputRef.current) inputRef.current.value = "";
      return;
    }
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = next ? URL.createObjectURL(next) : null;
    setPreviewUrl(urlRef.current);
    setFile(next);
    if (next) setResult(null);
    if (!next && inputRef.current) inputRef.current.value = "";
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    if (!file || file.size === 0) return setResult({ error: t.errors.noFile, field: "file" });
    setBusy(true);
    setResult(null);
    try {
      // Phone photos are often bigger than the server takes: shrink them here first (same as product photos).
      setPhase("preparing");
      const ready = await prepareImage(file);
      setPhase("sending");
      if (ready.size > 12 * 1024 * 1024) {
        setResult({ error: t.errors.tooBig, field: "file" });
        return;
      }
      const fd = new FormData();
      fd.set("file", ready);
      fd.set("plan", plan);
      fd.set("months", String(months));
      const res = await fetch("/dashboard/billing/transfer", { method: "POST", body: fd });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; field?: string };
      if (res.ok && body.ok) {
        setResult({ ok: true });
        pick(null);
        router.refresh();
      } else setResult({ error: body.error ?? t.errors.failed, field: body.field });
    } catch {
      setResult({ error: t.errors.failed });
    } finally {
      setBusy(false);
      setPhase(null);
    }
  }

  return (
    <div className={`${CARD} grid gap-5`}>
      <p className="text-muted leading-relaxed">{t.pay.transferHelp}</p>
      {accounts.length > 0 ? (
        <div>
          <p className="font-medium">{t.pay.accountsTitle}</p>
          <ul className="mt-3 grid gap-3">
            {accounts.map((a, i) => (
              <li key={i} className="rounded-[20px] bg-paper/70 ring-1 ring-line p-4 flex flex-wrap items-center gap-x-4 gap-y-2">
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
          {supportHref && (
            <p className="mt-3 text-sm text-muted flex flex-wrap items-center gap-x-2">
              {t.pay.question}
              <a href={supportHref} target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 min-h-11 sm:min-h-9 text-bayo font-medium hover:underline underline-offset-4">
                <Icon name="chat" className="w-4 h-4" />
                {t.pay.whatsapp}
              </a>
            </p>
          )}
        </div>
      ) : (
        supportHref && (
          <div className="grid gap-3">
            <p>{t.pay.noAccounts}</p>
            <a href={supportHref} target="_blank" rel="noopener" className="btn btn-quiet w-fit max-sm:w-full">
              <Icon name="chat" />
              {t.pay.whatsapp}
            </a>
          </div>
        )
      )}

      {result?.ok ? (
        <Notice>{t.pay.sent}</Notice>
      ) : pending ? (
        <Notice tone="warn">{t.errors.pendingExists}</Notice>
      ) : (
        <form ref={formRef} onSubmit={submit} className="grid gap-4 border-t border-line pt-5" noValidate>
          <div className="field">
            <span id="receipt-label">{t.pay.receipt}</span>
            {/* The same dashed tile as the product photo uploader; the chosen photo shows as a thumbnail. */}
            <div className="flex flex-wrap items-center gap-4">
              {file && previewUrl ? (
                <div className="w-28 h-28 shrink-0 rounded-[12px] overflow-hidden ring-1 ring-line bg-surface">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={previewUrl} alt={t.pay.preview} className="w-full h-full object-cover" />
                </div>
              ) : null}
              <label
                className={`${file ? "btn btn-sm btn-quiet min-h-11 sm:min-h-10 cursor-pointer" : "w-full min-h-28 rounded-[12px] border-2 border-dashed grid place-items-center gap-1 p-4 text-center text-sm font-medium cursor-pointer transition-colors duration-(--dur-fast) hover:border-bayo hover:text-bayo"} ${
                  fileErr && !file ? "border-bad text-bad" : file ? "" : "border-line text-muted"
                } has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-bayo ${busy ? "opacity-60 pointer-events-none" : ""}`}
              >
                <input
                  ref={inputRef}
                  id="receipt-file"
                  name="file"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif" /* iPhone converts HEIC to JPEG when HEIC is not listed */
                  className="sr-only"
                  disabled={busy}
                  onChange={(e) => pick(e.target.files?.[0] ?? null)}
                  aria-labelledby="receipt-label receipt-action"
                  aria-invalid={fileErr || undefined}
                  aria-describedby={fileErr ? "receipt-help receipt-err" : "receipt-help"}
                />
                {file ? (
                  <Icon name="refresh" className="w-4 h-4" />
                ) : (
                  <svg viewBox="0 0 24 24" aria-hidden className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M4 8h3l2-3h6l2 3h3v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z" />
                  </svg>
                )}
                <span id="receipt-action">{file ? t.pay.change : t.pay.choose}</span>
              </label>
            </div>
            {file && <p className="text-sm text-muted [overflow-wrap:anywhere]"><bdi>{file.name}</bdi></p>}
            <p id="receipt-help" className="text-sm text-muted">
              {t.pay.receiptHelp}
            </p>
            {fileErr && (
              <p id="receipt-err" role="alert" className="text-sm font-medium text-bad">
                {result?.error}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <button type="submit" className="btn btn-primary max-sm:w-full" disabled={busy} aria-busy={busy}>
              {busy && <Spinner />}
              {phase === "preparing" ? t.pay.preparing : busy ? t.pay.sending : t.pay.send}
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
