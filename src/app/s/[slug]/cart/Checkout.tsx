"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useI18n } from "@/i18n/client";
import { f, money, num } from "@/i18n/format";
import { useCart } from "@/lib/cart";

type Props = { slug: string; zones: { governorate: string; fee: number }[]; cod: boolean; online: boolean };

export function Checkout({ slug, zones, cod, online }: Props) {
  const router = useRouter();
  const { m, locale, dir } = useI18n();
  const t = m.store.cart;
  const govName = (g: string) => m.common.governorates[g] ?? g;
  const { lines, setQty, clear, subtotal, count } = useCart(slug);
  const [gov, setGov] = useState("");
  const [method, setMethod] = useState<"cod" | "wayl">(cod ? "cod" : "wayl");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ field?: string; message: string } | null>(null);

  const fee = zones.find((z) => z.governorate === gov)?.fee ?? 0;
  const total = subtotal + (gov ? fee : 0);

  if (count === 0)
    return (
      <div className="py-16 text-center">
        <p className="sf-muted text-lg">{t.empty}</p>
        <Link href={`/s/${slug}`} className="sf-btn mt-6">
          {t.browse}
        </Link>
      </div>
    );

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    try {
      const res = await fetch(`/api/s/${slug}/order`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: fd.get("name"),
          phone: fd.get("phone"),
          governorate: gov,
          address: fd.get("address"),
          note: fd.get("note"),
          website: fd.get("website"),
          method,
          locale,
          items: lines.map((l) => ({ productId: l.productId, qty: l.qty, choices: l.choices })),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError({ field: body.field, message: body.error ?? t.sendFailed });
        setBusy(false);
        return;
      }
      clear();
      if (body.payUrl) window.location.href = body.payUrl;
      else router.push(`/s/${slug}/order/${body.ref}`);
    } catch {
      setError({ message: t.network });
      setBusy(false);
    }
  }

  const fieldErr = (name: string) => (error?.field === name ? error.message : "");
  const errId = (name: string) => (fieldErr(name) ? `err-${name}` : undefined);

  return (
    <div className="mt-6 grid lg:grid-cols-[1fr_380px] gap-8 items-start">
      <form onSubmit={submit} className="grid gap-5 order-2 lg:order-1" noValidate>
        <h2 className="sf-display text-xl font-bold">{t.delivery}</h2>
        {/* honeypot against spam bots */}
        <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
        <label className="grid gap-1.5">
          <span className="font-medium">{t.name}</span>
          <input name="name" className="sf-input" autoComplete="name" required aria-invalid={!!fieldErr("name") || undefined} aria-describedby={errId("name")} />
          {fieldErr("name") && <span id="err-name" role="alert" className="sf-bad text-sm">{fieldErr("name")}</span>}
        </label>
        <label className="grid gap-1.5">
          <span className="font-medium">{t.phone}</span>
          {/* Digits read left to right in every language; in RTL forms they sit on the start (right) edge like the other fields. */}
          <input
            name="phone"
            className={`sf-input ${dir === "rtl" ? "text-end" : ""}`}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            dir="ltr"
            placeholder={t.phonePlaceholder}
            required
            aria-invalid={!!fieldErr("phone") || undefined}
            aria-describedby={errId("phone")}
          />
          {fieldErr("phone") && <span id="err-phone" role="alert" className="sf-bad text-sm">{fieldErr("phone")}</span>}
        </label>
        <label className="grid gap-1.5">
          <span className="font-medium">{t.governorate}</span>
          <select
            className="sf-input"
            value={gov}
            onChange={(e) => setGov(e.target.value)}
            required
            aria-invalid={!!fieldErr("governorate") || undefined}
            aria-describedby={errId("governorate")}
          >
            <option value="">{t.chooseGov}</option>
            {zones.map((z) => (
              <option key={z.governorate} value={z.governorate}>
                {f(t.govOption, { gov: govName(z.governorate), fee: money(z.fee, locale) })}
              </option>
            ))}
          </select>
          {fieldErr("governorate") && <span id="err-governorate" role="alert" className="sf-bad text-sm">{fieldErr("governorate")}</span>}
        </label>
        <label className="grid gap-1.5">
          <span className="font-medium">{t.address}</span>
          <input
            name="address"
            className="sf-input"
            autoComplete="street-address"
            placeholder={t.addressPlaceholder}
            required
            aria-invalid={!!fieldErr("address") || undefined}
            aria-describedby={errId("address")}
          />
          {fieldErr("address") && <span id="err-address" role="alert" className="sf-bad text-sm">{fieldErr("address")}</span>}
        </label>
        <label className="grid gap-1.5">
          <span className="font-medium">{t.note}</span>
          <input name="note" className="sf-input" placeholder={t.notePlaceholder} />
        </label>

        <fieldset className="grid gap-2">
          <legend className="font-medium mb-1">{t.payment}</legend>
          {cod && (
            <label className="flex items-center gap-3 sf-card p-4 cursor-pointer">
              <input type="radio" name="method" checked={method === "cod"} onChange={() => setMethod("cod")} className="w-5 h-5 shrink-0" style={{ accentColor: "var(--accent)" }} />
              <span>
                <span className="font-semibold block">{t.cod}</span>
                <span className="sf-muted text-sm">{t.codHint}</span>
              </span>
            </label>
          )}
          {online && (
            <label className="flex items-center gap-3 sf-card p-4 cursor-pointer">
              <input type="radio" name="method" checked={method === "wayl"} onChange={() => setMethod("wayl")} className="w-5 h-5 shrink-0" style={{ accentColor: "var(--accent)" }} />
              <span>
                <span className="font-semibold block">{t.online}</span>
                <span className="sf-muted text-sm">{t.onlineHint}</span>
              </span>
            </label>
          )}
        </fieldset>

        {error && !error.field && (
          <p role="alert" className="sf-bad font-medium">
            {error.message}
          </p>
        )}

        <button className="sf-btn w-full text-lg" disabled={busy} aria-busy={busy}>
          {busy ? t.sending : f(method === "wayl" ? t.pay : t.confirm, { total: money(total, locale) })}
        </button>
      </form>

      <aside className="sf-card p-5 order-1 lg:order-2 lg:sticky lg:top-6" aria-label={t.summary}>
        <ul className="grid gap-4">
          {lines.map((l) => (
            <li key={l.key} className="flex gap-3">
              {l.image && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/img/${l.image}`} alt="" className="w-16 h-20 shrink-0 object-cover rounded-[10px]" />
              )}
              <div className="flex-1 min-w-0">
                <p className="font-medium leading-snug">{l.name}</p>
                {Object.values(l.choices).length > 0 && <p className="sf-muted text-sm">{Object.values(l.choices).join(m.store.listSep)}</p>}
                <div className="mt-1 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1" role="group" aria-label={f(t.qtyOf, { qty: num(l.qty, locale) })}>
                    <button type="button" className="w-8 h-8 rounded-full border sf-line" onClick={() => setQty(l.key, l.qty - 1)} aria-label={f(t.lessItem, { name: l.name })}>
                      −
                    </button>
                    <span className="w-6 text-center">{num(l.qty, locale)}</span>
                    <button type="button" className="w-8 h-8 rounded-full border sf-line" onClick={() => setQty(l.key, l.qty + 1)} aria-label={f(t.moreItem, { name: l.name })}>
                      +
                    </button>
                  </div>
                  <span className="font-semibold whitespace-nowrap">{money(l.price * l.qty, locale)}</span>
                </div>
              </div>
            </li>
          ))}
        </ul>
        <dl className="mt-5 pt-4 border-t sf-line grid gap-1.5">
          <div className="flex justify-between gap-3">
            <dt className="sf-muted">{t.subtotal}</dt>
            <dd className="whitespace-nowrap">{money(subtotal, locale)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="sf-muted">{t.deliveryFee}</dt>
            <dd className={gov ? "whitespace-nowrap" : "sf-muted text-end"}>{gov ? money(fee, locale) : t.pickGov}</dd>
          </div>
          <div className="flex justify-between gap-3 text-lg font-bold mt-1">
            <dt>{t.total}</dt>
            <dd className="whitespace-nowrap">{money(total, locale)}</dd>
          </div>
        </dl>
      </aside>
    </div>
  );
}
