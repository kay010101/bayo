"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useSyncExternalStore } from "react";
import { useI18n } from "@/i18n/client";
import { f } from "@/i18n/format";
import { normalizeIraqiPhone } from "@/lib/iraq";
import { CameraIcon, CheckIcon, CopyIcon } from "../../_ui/icons";
import { findPlaced, readPlacedRaw } from "../../_ui/orderMemory";
import { prepareReceipt } from "./receiptImage";

export type TransferState = "waiting" | "sent" | "paid" | "rejected" | "closed";
type Account = { kind: string; name: string; number: string };

const noop = () => () => {};

function Copy({ text, label, done, aria }: { text: string; label: string; done: string; aria: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      aria-label={aria}
      className="sf-btn sf-btn-outline shrink-0 !min-h-11 !px-3.5 text-sm"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
        } catch {
          const ta = document.createElement("textarea");
          ta.value = text;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand("copy");
          ta.remove();
        }
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      }}
    >
      {copied ? <CheckIcon className="sf-tick w-4 h-4" /> : <CopyIcon className="w-4 h-4" />}
      <span aria-live="polite">{copied ? done : label}</span>
    </button>
  );
}

/**
 * Transfer orders: the amount (big), the store's accounts with copy buttons, the payment status and the receipt upload.
 * The upload proves ownership with the order ref + the phone the order was placed with: taken from this browser's
 * order memory when it placed the order, otherwise typed by the customer. The receipt itself is never shown here
 * (anyone with the ref can open this page).
 */
export function TransferBox({
  slug,
  orderRef,
  total,
  amount,
  accounts,
  state,
}: {
  slug: string;
  orderRef: string;
  /** Formatted total, e.g. "25,000 د.ع". */
  total: string;
  /** Plain digits for the copy button. */
  amount: string;
  accounts: Account[];
  state: TransferState;
}) {
  const { m, locale, dir } = useI18n();
  const t = m.store.transfer;
  const router = useRouter();
  const raw = useSyncExternalStore(noop, readPlacedRaw, () => null);
  const mine = findPlaced(raw, slug, orderRef);
  const [phone, setPhone] = useState("");
  const [phase, setPhase] = useState<"preparing" | "uploading" | null>(null);
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);
  const [done, setDone] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const canUpload = state === "waiting" || state === "sent";
  const knownPhone = mine?.phone ?? "";

  async function onFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    setDone(false);
    const usePhone = knownPhone || phone;
    if (!normalizeIraqiPhone(usePhone)) {
      setError({ message: m.store.api.phone, field: "phone" });
      if (inputRef.current) inputRef.current.value = "";
      document.getElementById("receipt-phone")?.focus();
      return;
    }
    try {
      setPhase("preparing");
      const ready = await prepareReceipt(file);
      setPhase("uploading");
      const fd = new FormData();
      fd.append("ref", orderRef);
      fd.append("phone", usePhone);
      fd.append("locale", locale);
      fd.append("file", ready);
      const res = await fetch(`/api/s/${slug}/receipt`, { method: "POST", body: fd });
      const body = await res.json().catch(() => ({}));
      if (res.ok && body.ok) {
        setDone(true);
        router.refresh();
      } else setError({ message: body.error ?? t.errors.failed, field: body.field });
    } catch {
      setError({ message: t.errors.failed });
    }
    setPhase(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  const status =
    state === "paid" ? t.paid : state === "rejected" ? t.rejected : state === "sent" ? t.sent : state === "waiting" ? t.waiting : null;
  const statusHint = state === "waiting" ? t.waitingHint : state === "sent" ? t.sentHint : null;
  const dot = state === "paid" ? "var(--accent)" : state === "rejected" ? "var(--sf-bad)" : "var(--sf-muted)";
  const phoneErr = !knownPhone && error?.field === "phone" ? error.message : "";

  return (
    <section className="sf-card mt-6 p-5 text-start" aria-labelledby="transfer-title">
      <h2 id="transfer-title" className="sf-display text-lg font-bold">{t.title}</h2>

      <p className="sf-muted text-sm mt-4">{t.amount}</p>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
        <p className="sf-price text-3xl sm:text-4xl leading-tight">{total}</p>
        <Copy text={amount} label={t.copy} done={t.copied} aria={`${t.copy}: ${t.amount}`} />
      </div>

      {accounts.length > 0 && state !== "paid" && state !== "closed" && (
        <>
          <p className="sf-label mt-6">{t.to}</p>
          <ul className="mt-2 grid gap-2">
            {accounts.map((a, i) => {
              const kind = t.kinds[a.kind] ?? a.kind;
              return (
                <li key={i} className="flex items-center gap-3 px-4 py-3" style={{ background: "var(--sf-bg)", borderRadius: "min(var(--sf-radius), 16px)" }}>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm sf-muted [overflow-wrap:anywhere]">
                      <span className="font-semibold" style={{ color: "var(--sf-fg)" }}>{kind}</span>
                      {m.store.listSep}
                      <bdi>{a.name}</bdi>
                    </p>
                    <p className="font-semibold text-lg tabular-nums [overflow-wrap:anywhere]">
                      <bdi dir="ltr">{a.number}</bdi>
                    </p>
                  </div>
                  <Copy text={a.number} label={t.copy} done={t.copied} aria={f(t.copyAria, { kind, name: a.name })} />
                </li>
              );
            })}
          </ul>
        </>
      )}

      {status && (
        <div className="mt-6 border-t sf-line pt-4">
          <p className="sf-muted text-sm">{t.status}</p>
          <p className="mt-1 flex items-start gap-2 font-semibold" role="status">
            <span className="mt-[0.55em] w-2.5 h-2.5 shrink-0 rounded-full" style={{ background: dot }} aria-hidden />
            {status}
          </p>
          {statusHint && <p className="sf-muted text-sm mt-1">{statusHint}</p>}
        </div>
      )}

      {canUpload && (
        <div className="mt-4 grid gap-3">
          {!knownPhone && (
            <label className="grid gap-1.5">
              <span className="sf-label">{t.phone}</span>
              <input
                id="receipt-phone"
                className={`sf-input ${dir === "rtl" ? "text-end" : ""}`}
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                dir="ltr"
                maxLength={20}
                placeholder={m.store.cart.phonePlaceholder}
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  if (phoneErr) setError(null);
                }}
                aria-invalid={phoneErr ? true : undefined}
                aria-describedby={phoneErr ? "receipt-phone-err" : "receipt-phone-hint"}
              />
              {phoneErr ? (
                <span id="receipt-phone-err" className="sf-bad text-sm">{phoneErr}</span>
              ) : (
                <span id="receipt-phone-hint" className="sf-muted text-sm">{t.phoneHint}</span>
              )}
            </label>
          )}
          <label className={`sf-btn w-full cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 ${phase ? "opacity-60 pointer-events-none" : ""}`} aria-busy={!!phase}>
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif" /* iPhone converts HEIC to JPEG when HEIC is not listed */
              className="sr-only"
              disabled={!!phase}
              onChange={(e) => onFile(e.target.files?.[0])}
            />
            {phase ? <span className="sf-spin" aria-hidden /> : <CameraIcon />}
            {phase === "preparing" ? t.preparing : phase === "uploading" ? t.uploading : state === "sent" ? t.replace : t.upload}
          </label>
          {done && !phase && (
            <p role="status" className="text-sm font-medium flex items-center gap-2">
              <CheckIcon className="sf-tick w-4 h-4" />
              {t.uploaded}
            </p>
          )}
          {error && !phoneErr && (
            <p role="alert" className="sf-bad text-sm font-medium">{error.message}</p>
          )}
        </div>
      )}
    </section>
  );
}
