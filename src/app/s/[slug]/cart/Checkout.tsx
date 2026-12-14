"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { useI18n } from "@/i18n/client";
import { f, money, num } from "@/i18n/format";
import { useCart, type CartLine } from "@/lib/cart";
import { imgUrl } from "@/lib/img";
import { normalizeIraqiPhone } from "@/lib/iraq";
import { rememberPlaced } from "../_ui/orderMemory";
import { TrackOnMount } from "../_ui/pixel";

type Zone = { governorate: string; fee: number };
type Props = {
  slug: string;
  zones: Zone[];
  cod: boolean;
  online: boolean;
  /** The store has a coupon that works now. */
  coupons?: boolean;
  /** Bank / wallet transfer is on and has at least one account. */
  transfer?: boolean;
};

/** The cart lives in localStorage, so the server can't know it: show a skeleton (not "your cart is empty") until hydrated. */
const noop = () => () => {};
function useHydrated() {
  return useSyncExternalStore(noop, () => true, () => false);
}

export function Checkout(props: Props) {
  const { m } = useI18n();
  const t = m.store.cart;
  const hydrated = useHydrated();
  const cart = useCart(props.slug);

  if (!hydrated)
    return (
      <div className="mt-6 grid lg:grid-cols-[1fr_380px] gap-8 items-start" aria-busy="true">
        <p className="sr-only" role="status">
          {t.loading}
        </p>
        <div className="grid gap-4 order-2 lg:order-1" aria-hidden>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="sf-card sf-ph h-12" />
          ))}
        </div>
        <div className="sf-card sf-ph h-44 order-1 lg:order-2" aria-hidden />
      </div>
    );

  if (cart.count === 0)
    return (
      <div className="sf-card mt-6 px-6 py-16 text-center grid justify-items-center gap-3">
        <span className="w-14 h-14 rounded-full grid place-items-center sf-muted" style={{ background: "var(--sf-bg)" }} aria-hidden>
          <svg viewBox="0 0 24 24" className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
            <path d="M4 7h16l-1.5 13h-13zM8 7a4 4 0 0 1 8 0" />
          </svg>
        </span>
        <p className="sf-muted text-lg">{t.empty}</p>
        <Link href={`/s/${props.slug}`} className="sf-btn mt-2">
          {t.browse}
        </Link>
      </div>
    );

  return <CheckoutForm {...props} cart={cart} />;
}

/* ---------- Saved customer details (this device only) ---------- */

type Customer = { name: string; phone: string; governorate: string; address: string; landmark: string };
const CUSTOMER_KEY = "bayo:customer";

function loadCustomer(): Customer | null {
  try {
    const raw = localStorage.getItem(CUSTOMER_KEY);
    if (!raw) return null;
    const c = JSON.parse(raw) as Partial<Customer>;
    const s = (v: unknown) => (typeof v === "string" ? v.slice(0, 300) : "");
    const out = { name: s(c.name), phone: s(c.phone), governorate: s(c.governorate), address: s(c.address), landmark: s(c.landmark).slice(0, 120) };
    return out.name || out.phone || out.address ? out : null;
  } catch {
    return null;
  }
}
function saveCustomer(c: Customer) {
  try {
    localStorage.setItem(CUSTOMER_KEY, JSON.stringify(c));
  } catch {
    /* private mode or full storage: nothing to remember */
  }
}
/** One id per checkout attempt: retries (double tap, flaky network) reuse it, so the API never makes the order twice. */
function makeNonce() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes); // works on plain http too, unlike crypto.randomUUID
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function forgetCustomer() {
  try {
    localStorage.removeItem(CUSTOMER_KEY);
  } catch {
    /* ignore */
  }
}

/* ---------- The form (mounted only in the browser, so reading localStorage on first render is safe) ---------- */

type Field = "name" | "phone" | "governorate" | "address";
const FIELDS: Field[] = ["name", "phone", "governorate", "address"];
type Values = Customer & { note: string; coupon: string };

function CheckoutForm({ slug, zones, cod, online, coupons, transfer, cart }: Props & { cart: ReturnType<typeof useCart> }) {
  const router = useRouter();
  const { m, locale, dir } = useI18n();
  const t = m.store.cart;
  const api = m.store.api;
  const govName = (g: string) => m.common.governorates[g] ?? g;
  const { lines, setQty, clear, subtotal } = cart;

  const [remembered, setRemembered] = useState(() => loadCustomer());
  const [v, setV] = useState<Values>(() => {
    const c = remembered;
    return {
      name: c?.name ?? "",
      phone: c?.phone ?? "",
      // A remembered governorate only if this store delivers there.
      governorate: c && zones.some((z) => z.governorate === c.governorate) ? c.governorate : "",
      address: c?.address ?? "",
      landmark: c?.landmark ?? "",
      note: "",
      coupon: "",
    };
  });
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);
  const [method, setMethod] = useState<"cod" | "wayl" | "transfer">(cod ? "cod" : online ? "wayl" : transfer ? "transfer" : "cod");
  const [busy, setBusy] = useState(false);
  const [serverErr, setServerErr] = useState<{ field?: string; message: string } | null>(null);
  const [nonce, setNonce] = useState(makeNonce);
  const [couponOpen, setCouponOpen] = useState(false);
  const couponErr = serverErr?.field === "coupon" ? serverErr.message : "";

  const fee = zones.find((z) => z.governorate === v.governorate)?.fee ?? 0;
  const total = subtotal + (v.governorate ? fee : 0);

  // Same rules as the order API, so most mistakes are caught before sending.
  const problems: Record<Field, string> = {
    name: v.name.trim().length < 2 ? api.name : "",
    phone: normalizeIraqiPhone(v.phone) ? "" : api.phone,
    governorate: v.governorate ? "" : api.governorate,
    address: v.address.trim().length < 4 ? api.address : "",
  };
  const errorOf = (k: Field) => (serverErr?.field === k ? serverErr.message : submitted || touched[k] ? problems[k] : "");

  function set<K extends keyof Values>(k: K, value: Values[K]) {
    setV((cur) => ({ ...cur, [k]: value }));
    if (serverErr?.field === k) setServerErr(null);
  }
  const blur = (k: Field) => () => setTouched((cur) => (cur[k] ? cur : { ...cur, [k]: true }));

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setServerErr(null);
    setSubmitted(true);
    const first = FIELDS.find((k) => problems[k]);
    if (first) {
      document.getElementById(`f-${first}`)?.focus();
      return;
    }
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    try {
      const res = await fetch(`/api/s/${slug}/order`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: v.name,
          phone: v.phone,
          governorate: v.governorate,
          address: v.address,
          landmark: v.landmark,
          note: v.note,
          coupon: couponOpen ? v.coupon.trim() : "",
          website: fd.get("website"),
          nonce,
          method,
          locale,
          items: lines.map((l) => ({ productId: l.productId, qty: l.qty, choices: l.choices })),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setServerErr({ field: body.field, message: body.error ?? t.sendFailed });
        setBusy(false);
        if (body.field) document.getElementById(`f-${body.field}`)?.focus();
        return;
      }
      saveCustomer({ name: v.name.trim(), phone: v.phone.trim(), governorate: v.governorate, address: v.address.trim(), landmark: v.landmark.trim() });
      // The order page's WhatsApp message reads the address from here, so the landmark rides along with it.
      if (typeof body.ref === "string") rememberPlaced(slug, body.ref, { name: v.name.trim(), phone: v.phone.trim(), address: v.address.trim(), landmark: v.landmark.trim() || undefined, note: v.note.trim() });
      setNonce(makeNonce()); // the next order is a new attempt
      clear();
      if (body.payUrl) window.location.assign(body.payUrl);
      else router.push(`/s/${slug}/order/${body.ref}`);
    } catch {
      setServerErr({ message: t.network });
      setBusy(false);
    }
  }

  const errProps = (k: Field) => {
    const err = errorOf(k);
    return { id: `f-${k}`, "aria-invalid": err ? true : undefined, "aria-describedby": err ? `err-${k}` : undefined };
  };
  const errText = (k: Field) =>
    errorOf(k) ? (
      <span id={`err-${k}`} className="sf-bad text-sm flex items-start gap-1.5">
        <svg viewBox="0 0 24 24" className="w-4 h-4 mt-[0.2em] shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7.5v5.5M12 16.5v.01" />
        </svg>
        {errorOf(k)}
      </span>
    ) : null;

  return (
    <div className="mt-6 grid lg:grid-cols-[1fr_380px] gap-8 items-start">
      <TrackOnMount event="InitiateCheckout" data={{ items: lines.map((l) => ({ id: l.productId, qty: l.qty, price: l.price })), value: subtotal }} />
      <form onSubmit={submit} className="grid gap-5 order-2 lg:order-1" noValidate>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 className="sf-display text-xl font-bold">{t.delivery}</h2>
          {remembered && (
            <p className="sf-muted text-sm">
              {t.remembered}{" "}
              <button
                type="button"
                className="underline underline-offset-4 min-h-11 px-1"
                onClick={() => {
                  forgetCustomer();
                  setRemembered(null);
                  setV({ name: "", phone: "", governorate: "", address: "", landmark: "", note: v.note, coupon: v.coupon });
                  setTouched({});
                  setSubmitted(false);
                }}
              >
                {t.forget}
              </button>
            </p>
          )}
        </div>
        {/* honeypot against spam bots */}
        <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />

        <label className="grid gap-1.5">
          <span className="font-medium">{t.name}</span>
          <input
            {...errProps("name")}
            name="name"
            className="sf-input"
            autoComplete="name"
            enterKeyHint="next"
            required
            maxLength={80}
            value={v.name}
            onChange={(e) => set("name", e.target.value)}
            onBlur={blur("name")}
          />
          {errText("name")}
        </label>

        <label className="grid gap-1.5">
          <span className="font-medium">{t.phone}</span>
          {/* Digits read left to right in every language; in RTL forms they sit on the start (right) edge like the other fields. */}
          <input
            {...errProps("phone")}
            name="phone"
            className={`sf-input ${dir === "rtl" ? "text-end" : ""}`}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            enterKeyHint="next"
            dir="ltr"
            placeholder={t.phonePlaceholder}
            required
            maxLength={20}
            value={v.phone}
            onChange={(e) => set("phone", e.target.value)}
            onBlur={blur("phone")}
          />
          {errText("phone")}
        </label>

        <label className="grid gap-1.5">
          <span className="font-medium">{t.governorate}</span>
          <select
            {...errProps("governorate")}
            name="governorate"
            className="sf-input sf-select"
            value={v.governorate}
            onChange={(e) => {
              set("governorate", e.target.value);
              setTouched((cur) => ({ ...cur, governorate: true }));
            }}
            onBlur={blur("governorate")}
            required
          >
            <option value="">{t.chooseGov}</option>
            {zones.map((z) => (
              <option key={z.governorate} value={z.governorate}>
                {f(t.govOption, { gov: govName(z.governorate), fee: money(z.fee, locale) })}
              </option>
            ))}
          </select>
          {errText("governorate")}
        </label>

        <label className="grid gap-1.5">
          <span className="font-medium">{t.address}</span>
          <input
            {...errProps("address")}
            name="address"
            className="sf-input"
            autoComplete="street-address"
            enterKeyHint="next"
            placeholder={m.store.landmark.addressPlaceholder}
            required
            maxLength={300}
            value={v.address}
            onChange={(e) => set("address", e.target.value)}
            onBlur={blur("address")}
          />
          {errText("address")}
        </label>

        <label className="grid gap-1.5">
          <span className="font-medium">{m.store.landmark.label}</span>
          <input
            name="landmark"
            className="sf-input"
            enterKeyHint="next"
            placeholder={m.store.landmark.placeholder}
            maxLength={120}
            value={v.landmark}
            onChange={(e) => set("landmark", e.target.value)}
          />
        </label>

        <label className="grid gap-1.5">
          <span className="font-medium">{t.note}</span>
          <input name="note" className="sf-input" placeholder={t.notePlaceholder} maxLength={300} value={v.note} onChange={(e) => set("note", e.target.value)} />
        </label>

        {/* Discount code: tucked behind a link so customers without one aren't slowed down. The server checks it;
            the discount shows on the order page. Shown only when the store has a usable coupon. */}
        {(coupons || couponOpen || couponErr) &&
          (couponOpen || couponErr ? (
            <div className="grid gap-1.5">
              <div className="flex items-baseline justify-between gap-3">
                <label htmlFor="f-coupon" className="font-medium">
                  {m.store.coupon.label}
                </label>
                <button
                  type="button"
                  className="sf-muted text-sm underline underline-offset-4 min-h-11 px-1"
                  onClick={() => {
                    set("coupon", ""); // also clears a coupon error
                    setCouponOpen(false);
                  }}
                >
                  {m.store.coupon.remove}
                </button>
              </div>
              <input
                id="f-coupon"
                name="coupon"
                className={`sf-input uppercase tracking-wide ${dir === "rtl" ? "text-end" : ""}`}
                dir="ltr"
                autoCapitalize="characters"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="done"
                maxLength={40}
                placeholder={m.store.coupon.placeholder}
                value={v.coupon}
                onChange={(e) => set("coupon", e.target.value)}
                aria-invalid={couponErr ? true : undefined}
                aria-describedby={couponErr ? "err-coupon" : "hint-coupon"}
              />
              {couponErr ? (
                <span id="err-coupon" role="alert" className="sf-bad text-sm flex items-start gap-1.5">
                  <svg viewBox="0 0 24 24" className="w-4 h-4 mt-[0.2em] shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 7.5v5.5M12 16.5v.01" />
                  </svg>
                  {couponErr}
                </span>
              ) : (
                <span id="hint-coupon" className="sf-muted text-sm">
                  {m.store.coupon.hint}
                </span>
              )}
            </div>
          ) : (
            <p>
              <button
                type="button"
                className="underline underline-offset-4 min-h-11 font-medium"
                aria-expanded={false}
                onClick={() => {
                  setCouponOpen(true);
                  requestAnimationFrame(() => document.getElementById("f-coupon")?.focus());
                }}
              >
                {m.store.coupon.toggle}
              </button>
            </p>
          ))}

        <fieldset className="grid gap-2">
          <legend className="font-medium mb-1">{t.payment}</legend>
          {cod && (
            <label className="sf-pay flex items-center gap-3 sf-card p-4 cursor-pointer min-h-16">
              <input type="radio" name="method" checked={method === "cod"} onChange={() => setMethod("cod")} className="w-5 h-5 shrink-0" style={{ accentColor: "var(--accent)" }} />
              <span>
                <span className="font-semibold block">{t.cod}</span>
                <span className="sf-muted text-sm">{t.codHint}</span>
              </span>
            </label>
          )}
          {online && (
            <label className="sf-pay flex items-center gap-3 sf-card p-4 cursor-pointer min-h-16">
              <input type="radio" name="method" checked={method === "wayl"} onChange={() => setMethod("wayl")} className="w-5 h-5 shrink-0" style={{ accentColor: "var(--accent)" }} />
              <span>
                <span className="font-semibold block">{t.online}</span>
                <span className="sf-muted text-sm">{t.onlineHint}</span>
              </span>
            </label>
          )}
          {transfer && (
            <label className="sf-pay flex items-center gap-3 sf-card p-4 cursor-pointer min-h-16">
              <input type="radio" name="method" checked={method === "transfer"} onChange={() => setMethod("transfer")} className="w-5 h-5 shrink-0" style={{ accentColor: "var(--accent)" }} />
              <span>
                <span className="font-semibold block">{m.store.transfer.option}</span>
                <span className="sf-muted text-sm">{m.store.transfer.optionHint}</span>
              </span>
            </label>
          )}
        </fieldset>

        {serverErr && !serverErr.field && (
          <p role="alert" className="sf-bad font-medium">
            {serverErr.message}
          </p>
        )}

        {/* Desktop: a normal button. Phones: total + button pinned to the bottom of the screen. */}
        <div className="sf-bar sf-bar-static-lg" data-show>
          <div className="min-w-0 flex-1 lg:hidden">
            <p className="sf-muted text-xs">{v.governorate ? t.total : t.subtotal}</p>
            <p className="sf-display font-bold whitespace-nowrap">{money(total, locale)}</p>
          </div>
          <button className="sf-btn lg:w-full lg:text-lg shrink-0 max-lg:min-w-[45%]" disabled={busy} aria-busy={busy}>
            {busy ? (
              t.sending
            ) : (
              <>
                <span className="lg:hidden">{method === "wayl" ? t.payNow : t.placeOrder}</span>
                <span className="max-lg:hidden">{f(method === "wayl" ? t.pay : t.confirm, { total: money(total, locale) })}</span>
              </>
            )}
          </button>
        </div>
      </form>

      <aside className="sf-card p-5 order-1 lg:order-2 lg:sticky lg:top-6" aria-label={t.summary}>
        <ul className="grid gap-4">
          {lines.map((l) => (
            <SummaryLine key={l.key} line={l} setQty={setQty} />
          ))}
        </ul>
        <dl className="mt-5 pt-4 border-t sf-line grid gap-1.5">
          <div className="flex justify-between gap-3">
            <dt className="sf-muted">{t.subtotal}</dt>
            <dd className="whitespace-nowrap">{money(subtotal, locale)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="sf-muted">{t.deliveryFee}</dt>
            <dd className={v.governorate ? "whitespace-nowrap" : "sf-muted text-end"}>{v.governorate ? money(fee, locale) : t.pickGov}</dd>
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

function SummaryLine({ line: l, setQty }: { line: CartLine; setQty: (key: string, qty: number) => void }) {
  const { m, locale } = useI18n();
  const t = m.store.cart;
  return (
    <li className="flex gap-3">
      <span className="sf-ph block w-16 h-20 shrink-0 overflow-hidden rounded-[10px]">
        {l.image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imgUrl(l.image, 160)!} width={64} height={80} alt="" decoding="async" className="sf-img w-full h-full object-cover" />
        )}
      </span>
      <div className="flex-1 min-w-0">
        <p className="font-medium leading-snug">{l.name}</p>
        {Object.values(l.choices).length > 0 && <p className="sf-muted text-sm">{Object.values(l.choices).join(m.store.listSep)}</p>}
        <div className="mt-1 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1" role="group" aria-label={f(t.qtyOf, { qty: num(l.qty, locale) })}>
            <button type="button" className="sf-qty" onClick={() => setQty(l.key, l.qty - 1)} aria-label={f(t.lessItem, { name: l.name })}>
              −
            </button>
            <span className="w-7 text-center tabular-nums">{num(l.qty, locale)}</span>
            <button type="button" className="sf-qty" onClick={() => setQty(l.key, l.qty + 1)} disabled={l.qty >= 99} aria-label={f(t.moreItem, { name: l.name })}>
              +
            </button>
          </div>
          <span className="font-semibold whitespace-nowrap">{money(l.price * l.qty, locale)}</span>
        </div>
      </div>
    </li>
  );
}
