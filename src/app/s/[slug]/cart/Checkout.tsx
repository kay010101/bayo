"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { useI18n } from "@/i18n/client";
import type { Locale } from "@/i18n/config";
import { f, money, num } from "@/i18n/format";
import {
  MAX_QTY,
  markPlaced,
  parsePlacedMarker,
  readCart,
  readPlacedMarkerRaw,
  subscribeCart,
  useCart,
  type CartLine,
} from "@/lib/cart";
import { imgUrl } from "@/lib/img";
import { normalizeIraqiPhone } from "@/lib/iraq";
import { couponDiscount } from "@/lib/order-hooks/coupons";
import { applyOffers, describeOffer, freeDeliveryProgress, type Offer } from "@/lib/order-hooks/offers";
import { Suggestions, type SuggestItem } from "../p/[id]/Suggestions";
import { rememberPlaced } from "../_ui/orderMemory";
import { BagIcon, BankIcon, CardIcon, CashIcon, ChatCheckIcon, CheckIcon, MinusIcon, PlusIcon, TrashIcon, TruckIcon } from "../_ui/icons";
import { TrackOnMount } from "../_ui/pixel";
import { useCartRestore, useCheckoutCapture } from "./useCheckoutCapture";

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
  /** Kinds of the store's transfer accounts, in order, without repeats (zaincash, fib, qi…), for the option label. */
  transferKinds?: string[];
};

/** Product as the server sells it now (GET-like POST /api/s/[slug]/cart/check). stock: null = not tracked. */
type Live = { id: string; name: string; price: number; stock: number | null; options: { name: string; values: string[] }[]; image: string | null };
/** Stock left per product id (null = no limit). */
type StockMap = Record<string, number | null>;
type Notice = { notes: string[]; atSubmit: boolean };

/** The cart lives in localStorage, so the server can't know it: show a skeleton (not "your cart is empty") until hydrated. */
const noop = () => () => {};
function useHydrated() {
  return useSyncExternalStore(noop, () => true, () => false);
}

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * Compare the stored cart with what the store sells now: drop products that are gone (or whose chosen option is gone),
 * take the current price and name, and cut quantities to the stock left (stock is per product, shared by its lines).
 */
function reconcile(lines: CartLine[], live: Map<string, Live>, t: { priceChanged: string; gone: string; optionGone: string; reduced: string }, locale: Locale) {
  const notes: string[] = [];
  const note = (s: string) => {
    if (!notes.includes(s)) notes.push(s);
  };
  const left = new Map<string, number | null>();
  for (const p of live.values()) left.set(p.id, p.stock);
  const next: CartLine[] = [];
  let changed = false;
  for (const l of lines) {
    const p = live.get(l.productId);
    if (!p) {
      note(f(t.gone, { name: l.name }));
      changed = true;
      continue;
    }
    const name = p.name || l.name;
    if (p.options.some((o) => !Object.hasOwn(l.choices, o.name) || !o.values.includes(l.choices[o.name]))) {
      note(f(t.optionGone, { name }));
      changed = true;
      continue;
    }
    if (p.price !== l.price) {
      note(f(t.priceChanged, { name, from: money(l.price, locale), to: money(p.price, locale) }));
      changed = true;
    }
    let qty = l.qty;
    const room = left.get(p.id);
    if (room !== null && room !== undefined) {
      if (room <= 0) {
        note(f(t.gone, { name }));
        changed = true;
        continue;
      }
      if (qty > room) {
        note(f(t.reduced, { name, left: num(p.stock ?? room, locale) }));
        qty = room;
        changed = true;
      }
      left.set(p.id, room - qty);
    }
    if (name !== l.name || p.image !== l.image) changed = true;
    next.push({ ...l, name, price: p.price, image: p.image ?? l.image, qty });
  }
  const stock: StockMap = {};
  for (const p of live.values()) stock[p.id] = p.stock;
  return { next, notes, stock, changed };
}

export function Checkout(props: Props) {
  const { m, locale } = useI18n();
  const t = m.store.cart;
  const tc = m.store.checkout;
  const hydrated = useHydrated();
  const cart = useCart(props.slug);
  const { replace } = cart;
  const restored = useCartRestore(props.slug);
  const marker = parsePlacedMarker(useSyncExternalStore(subscribeCart, () => readPlacedMarkerRaw(props.slug), () => null));
  const [leaving, setLeaving] = useState(false);
  const [stock, setStock] = useState<StockMap>({});
  const [notice, setNotice] = useState<Notice | null>(null);
  const [live, setLive] = useState("");
  const noticeRef = useRef<HTMLDivElement>(null);
  const checkedRef = useRef(false);
  const hadItems = useRef(false);

  /** Polite screen-reader announcement (quantity changes, removals). */
  const announce = useCallback((msg: string) => setLive((cur) => (cur === msg ? `${msg}​` : msg)), []);

  /**
   * Ask the server for current prices/stock and fix the stored cart. Returns whether anything the customer pays
   * for changed, or null when the check couldn't run (offline: the order API still checks everything).
   */
  const refresh = useCallback(
    async (atSubmit: boolean): Promise<boolean | null> => {
      const before = readCart(props.slug);
      if (!before.length) return false;
      let products: Live[];
      try {
        const res = await fetch(`/api/s/${props.slug}/cart/check`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids: [...new Set(before.map((l) => l.productId))] }),
        });
        if (!res.ok) return null;
        const body = (await res.json()) as { products?: Live[] };
        if (!Array.isArray(body.products)) return null;
        products = body.products;
      } catch {
        return null;
      }
      // Reconcile against the cart as it is now (the customer may have tapped + while we waited).
      const r = reconcile(readCart(props.slug), new Map(products.map((p) => [p.id, p])), tc, locale);
      setStock(r.stock);
      if (r.changed) replace(r.next);
      if (r.notes.length) {
        setNotice({ notes: r.notes, atSubmit });
        return true;
      }
      return false;
    },
    [props.slug, replace, tc, locale],
  );

  // Once, when the cart is first shown.
  useEffect(() => {
    if (!hydrated || checkedRef.current || !cart.lines.length) return;
    checkedRef.current = true;
    void refresh(false);
  }, [hydrated, cart.lines.length, refresh]);

  // The notice after a pre-submit check: bring it into view and give it focus, so nobody confirms a total they didn't see.
  useEffect(() => {
    if (!notice?.atSubmit) return;
    const el = noticeRef.current;
    el?.scrollIntoView({ block: "center", behavior: reducedMotion() ? "auto" : "smooth" });
    el?.focus({ preventScroll: true });
  }, [notice]);

  // The last item was taken out with the keyboard: focus lands on the empty-cart message instead of the page body.
  useEffect(() => {
    if (cart.count > 0) {
      hadItems.current = true;
      return;
    }
    if (hydrated && hadItems.current) {
      hadItems.current = false;
      document.getElementById("cart-empty")?.focus();
    }
  }, [cart.count, hydrated]);

  const liveRegion = (
    <p className="sr-only" role="status" aria-live="polite">
      {live}
    </p>
  );

  if (!hydrated)
    return (
      <div className="mt-3 grid lg:grid-cols-[1fr_380px] gap-x-8 lg:gap-x-12 gap-y-8 items-start" aria-busy="true">
        {/* Same height as the step row, so nothing jumps when the cart arrives. */}
        <div className="sf-card sf-ph h-7 w-64 max-w-full my-2 -mb-2 lg:col-span-2" aria-hidden />
        <p className="sr-only" role="status">
          {t.loading}
        </p>
        <div className="grid gap-5 order-2 lg:order-1" aria-hidden>
          <div className="sf-card sf-ph h-7 w-40" />
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="grid gap-2">
              <div className="sf-card sf-ph h-4 w-24" />
              <div className="sf-card sf-ph h-12" />
            </div>
          ))}
        </div>
        <div className="sf-card sf-ph h-64 order-1 lg:order-2" aria-hidden />
      </div>
    );

  // The order API accepted an order but the order page never opened (connection dropped): say so plainly.
  const placedBanner =
    marker && !leaving ? (
      <div className="sf-card mt-6 px-5 py-4 flex flex-wrap items-center gap-x-4 gap-y-3" role="status">
        <span className="sf-icon-well !w-10 !h-10 shrink-0" aria-hidden>
          <CheckIcon className="w-5 h-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold leading-snug">
            {tc.placedTitle.split("{ref}")[0]}
            <bdi dir="ltr">{marker.ref}</bdi>
            {tc.placedTitle.split("{ref}")[1]}
          </p>
          <p className="sf-muted text-sm mt-0.5">{tc.placedHint}</p>
        </div>
        <Link href={`/s/${props.slug}/order/${marker.ref}`} className="sf-btn max-sm:w-full">
          {tc.placedOpen}
        </Link>
      </div>
    ) : null;

  const noticeBox = notice ? (
    <div ref={noticeRef} tabIndex={-1} className="sf-card mt-6 px-5 py-4 outline-offset-2 scroll-mt-24" role="status" aria-labelledby="cart-notice-h">
      <div className="flex items-start justify-between gap-3">
        <h2 id="cart-notice-h" className="font-semibold">
          {tc.changedTitle}
        </h2>
        <button type="button" className="sf-link sf-muted text-sm min-h-11 -my-3 px-1" onClick={() => setNotice(null)}>
          {tc.dismiss}
        </button>
      </div>
      <ul className="mt-2 grid gap-1.5 text-[0.95rem] list-disc ps-5">
        {notice.notes.map((n) => (
          <li key={n} className="text-pretty">
            {n}
          </li>
        ))}
      </ul>
      {notice.atSubmit && cart.count > 0 && <p className="mt-2 font-medium">{tc.reviewChanges}</p>}
    </div>
  ) : null;

  if (cart.count === 0)
    return (
      <>
        {liveRegion}
        {placedBanner}
        {noticeBox}
        <div className="sf-card mt-6 px-6 py-16 text-center grid justify-items-center">
          <span className="sf-icon-well" aria-hidden>
            <BagIcon className="w-7 h-7" />
          </span>
          <p id="cart-empty" tabIndex={-1} className="sf-muted mt-4 text-lg outline-offset-4">
            {t.empty}
          </p>
          <Link href={`/s/${props.slug}`} className="sf-btn mt-6">
            {t.browse}
          </Link>
        </div>
      </>
    );

  return (
    <>
      {liveRegion}
      {placedBanner}
      {noticeBox}
      {/* Opened from the store's WhatsApp reminder: the bag is back, only the details and the tap on "confirm" are left. */}
      {restored && !marker && (
        <p className="sf-card mt-6 px-5 py-4 flex items-center gap-3 font-medium text-pretty" role="status">
          <span className="sf-icon-well !w-10 !h-10 shrink-0" aria-hidden>
            <CheckIcon className="w-5 h-5" />
          </span>
          {t.restored}
        </p>
      )}
      <CheckoutForm {...props} cart={cart} stock={stock} refresh={refresh} announce={announce} onLeaving={() => setLeaving(true)} />
    </>
  );
}

/* ---------- Saved customer details (this device only) ---------- */

type Customer = { name: string; phone: string; governorate: string; address: string; landmark: string };
const CUSTOMER_KEY = "bayo:customer";
const LAST_GOV_KEY = "bayo:lastGov";
const draftKey = (slug: string) => `bayo:checkout:${slug}`;
const nonceKey = (slug: string) => `bayo:nonce:${slug}`;

const str = (v: unknown, max = 300) => (typeof v === "string" ? v.slice(0, max) : "");

function loadCustomer(): Customer | null {
  try {
    const raw = localStorage.getItem(CUSTOMER_KEY);
    if (!raw) return null;
    const c = JSON.parse(raw) as Partial<Customer>;
    const out = { name: str(c.name), phone: str(c.phone), governorate: str(c.governorate), address: str(c.address), landmark: str(c.landmark, 120) };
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
function forgetCustomer() {
  try {
    localStorage.removeItem(CUSTOMER_KEY);
  } catch {
    /* ignore */
  }
}

/** What the customer typed in this tab, kept in sessionStorage so a reload or a language switch doesn't wipe it. */
type Draft = Customer & { note: string };
function loadDraft(slug: string): Draft | null {
  try {
    const raw = sessionStorage.getItem(draftKey(slug));
    if (!raw) return null;
    const d = JSON.parse(raw) as Partial<Draft>;
    return { name: str(d.name, 80), phone: str(d.phone, 20), governorate: str(d.governorate, 40), address: str(d.address), landmark: str(d.landmark, 120), note: str(d.note) };
  } catch {
    return null;
  }
}
function saveDraft(slug: string, d: Draft) {
  try {
    sessionStorage.setItem(draftKey(slug), JSON.stringify(d));
  } catch {
    /* ignore */
  }
}
function lastGov() {
  try {
    return localStorage.getItem(LAST_GOV_KEY) ?? "";
  } catch {
    return "";
  }
}

/** One id per checkout attempt: retries (double tap, flaky network, a reload) reuse it, so the API never makes the order twice. */
function makeNonce() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes); // works on plain http too, unlike crypto.randomUUID
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
function loadNonce(slug: string) {
  try {
    const n = sessionStorage.getItem(nonceKey(slug));
    if (n && /^[a-f0-9]{32}$/.test(n)) return n;
  } catch {
    /* ignore */
  }
  return makeNonce();
}
function storeNonce(slug: string, n: string | null) {
  try {
    if (n) sessionStorage.setItem(nonceKey(slug), n);
    else sessionStorage.removeItem(nonceKey(slug));
  } catch {
    /* ignore */
  }
}

/** Kurdish-language shoppers mostly live in the Kurdistan Region: its governorates go first for ckb/bad. */
const KURDISTAN = ["أربيل", "دهوك", "السليمانية", "حلبجة"];
function orderZones(zones: Zone[], locale: Locale) {
  if (locale !== "ckb" && locale !== "bad") return zones;
  const kr = zones.filter((z) => KURDISTAN.includes(z.governorate)).sort((a, b) => KURDISTAN.indexOf(a.governorate) - KURDISTAN.indexOf(b.governorate));
  return [...kr, ...zones.filter((z) => !KURDISTAN.includes(z.governorate))];
}

/** A Latin code inside an RTL sentence: isolate it so dashes and digits keep their order. */
function withCode(template: string, code: string) {
  const [a, b = ""] = template.split("{code}");
  return (
    <>
      {a}
      <bdi dir="ltr">{code}</bdi>
      {b}
    </>
  );
}

/* ---------- The form (mounted only in the browser, so reading storage on first render is safe) ---------- */

type Field = "name" | "phone" | "governorate" | "address";
const FIELDS: Field[] = ["name", "phone", "governorate", "address"];
type Values = Draft & { coupon: string };
type Applied = { code: string; kind: "percent" | "fixed"; value: number; min: number };

function CheckoutForm({
  slug,
  zones,
  cod,
  online,
  coupons,
  transfer,
  transferKinds = [],
  cart,
  stock,
  refresh,
  announce,
  onLeaving,
}: Props & {
  cart: ReturnType<typeof useCart>;
  stock: StockMap;
  refresh: (atSubmit: boolean) => Promise<boolean | null>;
  announce: (msg: string) => void;
  onLeaving: () => void;
}) {
  const router = useRouter();
  const { m, locale, dir } = useI18n();
  const t = m.store.cart;
  const tc = m.store.checkout;
  const api = m.store.api;
  const govName = (g: string) => m.common.governorates[g] ?? g;
  const { lines, setQty, subtotal } = cart;
  const zoneList = orderZones(zones, locale);
  const delivers = (g: string) => zones.some((z) => z.governorate === g);

  const [remembered, setRemembered] = useState(() => loadCustomer());
  const [v, setV] = useState<Values>(() => {
    // This tab's draft first (reload, language switch), then the details saved after the last order.
    const d = loadDraft(slug);
    const c = remembered;
    const pick = (draft: string | undefined, saved: string | undefined) => (draft ? draft : saved ?? "");
    const gov = [d?.governorate, c?.governorate, lastGov()].find((g) => g && delivers(g)) ?? "";
    return {
      name: pick(d?.name, c?.name),
      phone: pick(d?.phone, c?.phone),
      governorate: gov,
      address: pick(d?.address, c?.address),
      landmark: pick(d?.landmark, c?.landmark),
      note: d?.note ?? "",
      coupon: "",
    };
  });
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);
  const [method, setMethod] = useState<"cod" | "wayl" | "transfer">(cod ? "cod" : online ? "wayl" : transfer ? "transfer" : "cod");
  const [busy, setBusy] = useState(false);
  const [serverErr, setServerErr] = useState<{ field?: string; message: string } | null>(null);
  const [nonce, setNonce] = useState(() => loadNonce(slug));
  const [couponOpen, setCouponOpen] = useState(false);
  const [applied, setApplied] = useState<Applied | null>(null);
  const [couponBusy, setCouponBusy] = useState(false);
  const alertRef = useRef<HTMLParagraphElement>(null);
  const pendingFocus = useRef<string | null>(null);
  useCheckoutCapture(slug, v, lines, locale);

  const fee = zones.find((z) => z.governorate === v.governorate)?.fee ?? 0;
  // Automatic offers (Pro): the same applyOffers the order API runs. Offers first, then the coupon on what is left.
  const offerData = useStoreOffers(slug);
  const offers = applyOffers({ autoOffers: true }, lines, subtotal, v.governorate ? fee : 0, offerData.offers);
  const afterOffers = subtotal - offers.discount;
  const freeDelivery = freeDeliveryProgress({ autoOffers: true }, subtotal, offerData.offers);
  const deliveryWaived = offers.applied.some((o) => o.kind === "free_delivery_over");
  // A suggested bundle partner: how much more the bundle offers would take off if one piece of it were added now.
  const bundleOff = (r: typeof offers) => r.applied.reduce((a, o) => (o.kind === "bundle" ? a + o.amount : a), 0);
  const bundleSaving = (p: SuggestItem) => {
    if (!p.bundle) return 0;
    const withIt = applyOffers({ autoOffers: true }, [...lines, { productId: p.id, price: p.price, qty: 1 }], subtotal + p.price, 0, offerData.offers);
    return Math.max(0, bundleOff(withIt) - bundleOff(offers));
  };
  // The applied code follows the cart: below its minimum it gives nothing (and says why).
  const belowMin = !!applied && afterOffers < applied.min;
  const discount = applied && !belowMin ? couponDiscount(applied.kind, applied.value, afterOffers) : 0;
  const total = afterOffers - discount + (v.governorate ? offers.deliveryFee : 0);
  const couponErr =
    serverErr?.field === "coupon"
      ? serverErr.message
      : belowMin && applied
        ? // Same wording as the order API: when offers lowered the amount, the minimum counts after them.
          offers.discount > 0
          ? f(api.couponMinAfterOffers, { min: money(applied.min, locale), amount: money(afterOffers, locale) })
          : f(api.couponMin, { min: money(applied.min, locale) })
        : "";

  // Same rules as the order API, so most mistakes are caught before sending.
  const problems: Record<Field, string> = {
    name: v.name.trim().length < 2 ? api.name : "",
    phone: normalizeIraqiPhone(v.phone) ? "" : api.phone,
    governorate: v.governorate ? "" : api.governorate,
    address: v.address.trim().length < 4 ? api.address : "",
  };
  const errorOf = (k: Field) => (serverErr?.field === k ? serverErr.message : submitted || touched[k] ? problems[k] : "");

  function set<K extends keyof Values>(k: K, value: Values[K]) {
    const next = { ...v, [k]: value };
    setV(next);
    saveDraft(slug, { name: next.name, phone: next.phone, governorate: next.governorate, address: next.address, landmark: next.landmark, note: next.note });
    if (serverErr?.field === k) setServerErr(null);
  }
  const blur = (k: Field) => () => setTouched((cur) => (cur[k] ? cur : { ...cur, [k]: true }));

  // A failed send (offline, server error) is shown above the sticky bar: scroll it into view and move focus to it.
  useEffect(() => {
    if (!serverErr || serverErr.field) return;
    const el = alertRef.current;
    el?.scrollIntoView({ block: "center", behavior: reducedMotion() ? "auto" : "smooth" });
    el?.focus({ preventScroll: true });
  }, [serverErr]);

  // After an item is taken out, focus the next item's stepper (or the bag heading), never the page body.
  useEffect(() => {
    const want = pendingFocus.current;
    if (!want) return;
    pendingFocus.current = null;
    const row = [...document.querySelectorAll<HTMLElement>("[data-line]")].find((el) => el.dataset.line === want);
    (row?.querySelector<HTMLElement>("button.sf-qty") ?? document.getElementById("step-bag-h"))?.focus();
  }, [lines]);

  function changeQty(l: CartLine, qty: number) {
    if (qty <= 0) {
      const i = lines.findIndex((x) => x.key === l.key);
      pendingFocus.current = lines[i + 1]?.key ?? lines[i - 1]?.key ?? "heading";
      setQty(l.key, 0);
      announce(f(tc.removed, { name: l.name }));
    } else {
      setQty(l.key, qty);
      announce(f(tc.qtyNow, { name: l.name, qty: num(qty, locale) }));
    }
  }

  /** "Apply": ask the server what the code gives now. Never counts a use (the order does that). */
  async function applyCoupon() {
    const code = v.coupon.trim();
    if (!code || couponBusy) return;
    setCouponBusy(true);
    setServerErr(null);
    try {
      const res = await fetch(`/api/s/${slug}/coupon`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // The coupon counts on what is left after automatic offers (same as the order API).
        body: JSON.stringify({ code, subtotal: afterOffers, afterOffers: offers.discount > 0, locale }),
      });
      const body = await res.json().catch(() => ({}));
      if (body.ok) {
        setApplied({ code: body.code, kind: body.kind, value: body.value, min: body.min });
        announce(f(tc.applied, { amount: money(couponDiscount(body.kind, body.value, afterOffers), locale) }));
      } else {
        setApplied(null);
        setServerErr({ field: "coupon", message: body.error ?? api.couponInvalid });
      }
    } catch {
      setServerErr({ field: "coupon", message: t.network });
    }
    setCouponBusy(false);
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    // The "we received your order" banner is up: a second tap would place a duplicate, so ask first.
    const placed = parsePlacedMarker(readPlacedMarkerRaw(slug));
    if (placed && !window.confirm(tc.placedAgain.replace("{ref}", placed.ref))) return;
    setServerErr(null);
    setSubmitted(true);
    const first = FIELDS.find((k) => problems[k]);
    if (first) {
      document.getElementById(`f-${first}`)?.focus();
      return;
    }
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    // Last look at prices and stock: if anything changed, show it and let the customer confirm the new total.
    if ((await refresh(true)) === true) {
      setBusy(false);
      return;
    }
    const items = readCart(slug);
    if (!items.length) {
      setBusy(false);
      return;
    }
    storeNonce(slug, nonce); // a reload during a slow request retries with the same id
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
          items: items.map((l) => ({ productId: l.productId, qty: l.qty, choices: l.choices })),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (body.field === "coupon") setApplied(null);
        setServerErr({ field: body.field, message: body.error ?? t.sendFailed });
        setBusy(false);
        if (body.field) document.getElementById(`f-${body.field}`)?.focus();
        // Sold out / gone since the cart was checked: refresh the bag so the customer sees what's left.
        else if (res.status === 400) void refresh(false);
        return;
      }
      saveCustomer({ name: v.name.trim(), phone: v.phone.trim(), governorate: v.governorate, address: v.address.trim(), landmark: v.landmark.trim() });
      // The order page's WhatsApp message reads the address from here, so the landmark rides along with it.
      if (typeof body.ref === "string") {
        rememberPlaced(slug, body.ref, { name: v.name.trim(), phone: v.phone.trim(), address: v.address.trim(), landmark: v.landmark.trim() || undefined, note: v.note.trim() });
        // The cart is cleared by the order page once it opens. If the connection drops on the way, the cart page
        // shows "your order arrived" with a link instead of an empty bag or a browser error.
        onLeaving();
        markPlaced(slug, body.ref);
      }
      try {
        sessionStorage.removeItem(draftKey(slug));
      } catch {
        /* ignore */
      }
      storeNonce(slug, null);
      setNonce(makeNonce()); // the next order is a new attempt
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
  const errIcon = (
    <svg viewBox="0 0 24 24" className="w-4 h-4 mt-[0.2em] shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5v5.5M12 16.5v.01" />
    </svg>
  );
  const errText = (k: Field) =>
    errorOf(k) ? (
      <span id={`err-${k}`} className="sf-bad text-sm flex items-start gap-1.5">
        {errIcon}
        {errorOf(k)}
      </span>
    ) : null;

  const deliveryDone = !FIELDS.some((k) => problems[k]);
  const stepNo = (n: number, done?: boolean) => (
    <span className="sf-stepno" data-done={done || undefined} aria-hidden>
      {done ? <CheckIcon className="w-3.5 h-3.5" /> : num(n, locale)}
    </span>
  );

  // Pieces of one product across its lines (sizes/colours share the product's stock).
  const qtyOfProduct = (id: string) => lines.reduce((a, l) => a + (l.productId === id ? l.qty : 0), 0);
  const maxFor = (l: CartLine) => {
    const s = stock[l.productId];
    return s === null || s === undefined ? MAX_QTY : Math.max(0, Math.min(MAX_QTY, s - (qtyOfProduct(l.productId) - l.qty)));
  };

  const transferLabel = transferKinds.length
    ? f(tc.transferOption, { kinds: transferKinds.map((k) => m.store.transfer.kinds[k] ?? k).join(" / ") })
    : m.store.transfer.option;

  return (
    <>
    {/* Bag → delivery → payment: where the shopper is, and a tap away from each part. */}
    <nav aria-label={t.stepsNav} className="mt-3">
      <ol className="sf-steps">
        <li>
          <a href="#step-bag" data-on>
            {stepNo(1, true)}
            <span>{t.title}</span>
          </a>
        </li>
        <li>
          <a href="#step-delivery" data-on>
            {stepNo(2, deliveryDone)}
            <span>{t.delivery}</span>
          </a>
        </li>
        <li>
          <a href="#step-pay" data-on={deliveryDone || undefined}>
            {stepNo(3)}
            <span>{t.payment}</span>
          </a>
        </li>
      </ol>
    </nav>
    <div className="mt-4 grid lg:grid-cols-[1fr_380px] gap-8 lg:gap-12 items-start">
      <TrackOnMount event="InitiateCheckout" data={{ items: lines.map((l) => ({ id: l.productId, qty: l.qty, price: l.price })), value: subtotal }} />
      <form onSubmit={submit} className="grid gap-5 order-2 lg:order-1" noValidate>
        <div id="step-delivery" className="scroll-mt-20 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <h2 className="sf-section-h">
            {stepNo(2, deliveryDone)}
            {t.delivery}
          </h2>
          {remembered && (
            <p className="sf-muted text-sm">
              {t.remembered}{" "}
              <button
                type="button"
                className="sf-link min-h-11 px-1"
                onClick={() => {
                  forgetCustomer();
                  setRemembered(null);
                  const next = { name: "", phone: "", governorate: "", address: "", landmark: "", note: v.note, coupon: v.coupon };
                  setV(next);
                  saveDraft(slug, { name: "", phone: "", governorate: "", address: "", landmark: "", note: v.note });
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
          <span className="sf-label">{t.name}</span>
          <input
            {...errProps("name")}
            name="name"
            className="sf-input"
            autoComplete="name"
            enterKeyHint="next"
            dir="auto"
            required
            maxLength={80}
            value={v.name}
            onChange={(e) => set("name", e.target.value)}
            onBlur={blur("name")}
          />
          {errText("name")}
        </label>

        <label className="grid gap-1.5">
          <span className="sf-label">{t.phone}</span>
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
          <span className="text-xs text-muted">{tc.captureNote}</span>
        </label>

        <label className="grid gap-1.5">
          <span className="sf-label">{t.governorate}</span>
          <select
            {...errProps("governorate")}
            name="governorate"
            className="sf-input sf-select"
            value={v.governorate}
            onChange={(e) => {
              set("governorate", e.target.value);
              setTouched((cur) => ({ ...cur, governorate: true }));
              try {
                if (e.target.value) localStorage.setItem(LAST_GOV_KEY, e.target.value);
              } catch {
                /* ignore */
              }
            }}
            onBlur={blur("governorate")}
            required
          >
            <option value="">{t.chooseGov}</option>
            {zoneList.map((z) => (
              <option key={z.governorate} value={z.governorate}>
                {f(t.govOption, { gov: govName(z.governorate), fee: money(z.fee, locale) })}
              </option>
            ))}
          </select>
          {errText("governorate")}
        </label>

        <label className="grid gap-1.5">
          <span className="sf-label">{t.address}</span>
          <input
            {...errProps("address")}
            name="address"
            className="sf-input"
            autoComplete="street-address"
            enterKeyHint="next"
            dir="auto"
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
          <span className="sf-label">{m.store.landmark.label}</span>
          <input
            name="landmark"
            className="sf-input"
            enterKeyHint="next"
            dir="auto"
            placeholder={m.store.landmark.placeholder}
            maxLength={120}
            value={v.landmark}
            onChange={(e) => set("landmark", e.target.value)}
          />
        </label>

        <label className="grid gap-1.5">
          <span className="sf-label">{t.note}</span>
          <input name="note" className="sf-input" dir="auto" placeholder={t.notePlaceholder} maxLength={300} value={v.note} onChange={(e) => set("note", e.target.value)} />
        </label>

        {/* Discount code: tucked behind a link so customers without one aren't slowed down. "Apply" previews the
            discount (the server checks it again when the order is placed). Shown only when the store has a usable coupon. */}
        {(coupons || couponOpen || couponErr) &&
          (couponOpen || couponErr ? (
            <div className="grid gap-1.5">
              <div className="flex items-baseline justify-between gap-3">
                <label htmlFor="f-coupon" className="sf-label">
                  {m.store.coupon.label}
                </label>
                <button
                  type="button"
                  className="sf-muted sf-link text-sm min-h-11 px-1"
                  onClick={() => {
                    set("coupon", ""); // also clears a coupon error
                    setApplied(null);
                    setCouponOpen(false);
                  }}
                >
                  {m.store.coupon.remove}
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  id="f-coupon"
                  name="coupon"
                  className={`sf-input min-w-0 flex-1 uppercase tracking-wide ${dir === "rtl" ? "text-end" : ""}`}
                  dir="ltr"
                  autoCapitalize="characters"
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="done"
                  maxLength={40}
                  placeholder={m.store.coupon.placeholder}
                  value={v.coupon}
                  onChange={(e) => {
                    set("coupon", e.target.value);
                    if (applied) setApplied(null);
                  }}
                  // Enter applies the code; it must never place the order.
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void applyCoupon();
                    }
                  }}
                  aria-invalid={couponErr ? true : undefined}
                  aria-describedby={couponErr ? "err-coupon" : applied ? "ok-coupon" : "hint-coupon"}
                />
                <button
                  type="button"
                  className="sf-btn sf-btn-outline shrink-0 !px-5"
                  onClick={() => void applyCoupon()}
                  disabled={!v.coupon.trim() || couponBusy}
                  aria-busy={couponBusy}
                >
                  {couponBusy && <span className="sf-spin" aria-hidden />}
                  {couponBusy ? tc.applying : tc.apply}
                </button>
              </div>
              {couponErr ? (
                <span id="err-coupon" role="alert" className="sf-bad text-sm flex items-start gap-1.5">
                  {errIcon}
                  {couponErr}
                </span>
              ) : applied ? (
                <span id="ok-coupon" className="text-sm font-medium flex items-center gap-1.5">
                  <CheckIcon className="sf-tick w-4 h-4" />
                  {f(tc.applied, { amount: money(discount, locale) })}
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
                className="sf-link min-h-11 font-medium"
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

        <fieldset id="step-pay" className="scroll-mt-20 grid gap-2.5 border-t sf-line pt-6 mt-1">
          <legend className="sf-section-h float-start w-full mb-3">
            {stepNo(3)}
            {t.payment}
          </legend>
          {cod && (
            <label className="sf-pay flex items-center gap-3.5 sf-card px-4 py-3.5 cursor-pointer min-h-[4.25rem]">
              <input type="radio" name="method" checked={method === "cod"} onChange={() => setMethod("cod")} />
              <span className="sf-radio" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="font-semibold block leading-snug">{t.cod}</span>
                <span className="sf-muted text-sm block leading-snug mt-0.5">{t.codHint}</span>
              </span>
              <CashIcon className="sf-pay-ico" />
            </label>
          )}
          {online && (
            <label className="sf-pay flex items-center gap-3.5 sf-card px-4 py-3.5 cursor-pointer min-h-[4.25rem]">
              <input type="radio" name="method" checked={method === "wayl"} onChange={() => setMethod("wayl")} />
              <span className="sf-radio" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="font-semibold block leading-snug">{t.online}</span>
                <span className="sf-muted text-sm block leading-snug mt-0.5">{t.onlineHint}</span>
              </span>
              <CardIcon className="sf-pay-ico" />
            </label>
          )}
          {transfer && (
            <label className="sf-pay flex items-center gap-3.5 sf-card px-4 py-3.5 cursor-pointer min-h-[4.25rem]">
              <input type="radio" name="method" checked={method === "transfer"} onChange={() => setMethod("transfer")} />
              <span className="sf-radio" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="font-semibold block leading-snug">{transferLabel}</span>
                <span className="sf-muted text-sm block leading-snug mt-0.5">{m.store.transfer.optionHint}</span>
              </span>
              <BankIcon className="sf-pay-ico" />
            </label>
          )}
        </fieldset>

        {/* What happens next, in plain words (the cash-on-delivery line already sits in its payment card). */}
        {method !== "wayl" && (
          <ul className="sf-trust">
            <li>
              <ChatCheckIcon />
              <span>{m.store.polish.trustWa}</span>
            </li>
          </ul>
        )}

        {serverErr && !serverErr.field && (
          <p ref={alertRef} id="checkout-alert" role="alert" tabIndex={-1} className="sf-bad sf-card px-4 py-3 font-medium text-pretty scroll-mb-28 outline-offset-2">
            {serverErr.message}
          </p>
        )}

        {/* Desktop: a normal button. Phones: total + button pinned to the bottom of the screen. */}
        <div className="sf-bar sf-bar-static-lg" data-show>
          <div className="min-w-0 flex-1 lg:hidden">
            {/* "المنتجات" only while the amount really is the products' price; after offers or a code it is the total so far
                (the same "المجموع" the summary shows, delivery added once a governorate is picked). */}
            <p className="sf-muted text-xs leading-tight">{v.governorate || offers.discount > 0 || discount > 0 ? t.total : t.subtotal}</p>
            <p className="sf-price text-lg leading-snug">{money(total, locale)}</p>
          </div>
          <button className="sf-btn lg:w-full lg:text-lg shrink-0 max-lg:min-w-[45%]" disabled={busy} aria-busy={busy}>
            {busy ? (
              <>
                <span className="sf-spin" aria-hidden />
                {t.sending}
              </>
            ) : (
              <>
                <span className="lg:hidden">{method === "wayl" ? t.payNow : t.placeOrder}</span>
                <span className="max-lg:hidden">{f(method === "wayl" ? t.pay : t.confirm, { total: money(total, locale) })}</span>
              </>
            )}
          </button>
        </div>
      </form>

      <aside id="step-bag" className="sf-card p-5 order-1 lg:order-2 lg:sticky lg:top-20 scroll-mt-20" aria-labelledby="step-bag-h">
        <h2 id="step-bag-h" tabIndex={-1} className="sf-section-h outline-offset-4">
          {stepNo(1, true)}
          {t.summary}
        </h2>
        <ul className="mt-5 grid gap-5">
          {lines.map((l) => (
            <SummaryLine key={l.key} line={l} max={maxFor(l)} tracked={stock[l.productId] != null} onQty={changeQty} />
          ))}
        </ul>
        {freeDelivery && <FreeDeliveryNudge progress={freeDelivery} subtotal={subtotal} />}
        <dl className="sf-rows mt-5 pt-4 border-t sf-line grid gap-2 text-[0.95rem]">
          <div className="flex justify-between gap-3">
            <dt className="sf-muted">{t.subtotal}</dt>
            <dd className="whitespace-nowrap">{money(subtotal, locale)}</dd>
          </div>
          {offers.applied
            .filter((o) => o.kind !== "free_delivery_over")
            .map((o) => (
              <div key={o.id} className="flex justify-between gap-3">
                <dt className="sf-muted">{f(m.store.offers.line, { label: describeOffer(m.store.offers.labels, o, locale) })}</dt>
                <dd className="whitespace-nowrap">−{money(o.amount, locale)}</dd>
              </div>
            ))}
          <div className="flex justify-between gap-3">
            <dt className="sf-muted">{t.deliveryFee}</dt>
            {v.governorate && deliveryWaived ? (
              <dd className="whitespace-nowrap flex items-baseline gap-2">
                <s className="sf-was text-sm">
                  <span className="sr-only">{m.store.home.oldPrice}: </span>
                  {money(fee, locale)}
                </s>
                <span className="font-semibold">{m.store.offers.free}</span>
              </dd>
            ) : (
              <dd className={v.governorate ? "whitespace-nowrap" : "sf-muted text-end"}>{v.governorate ? money(fee, locale) : t.pickGov}</dd>
            )}
          </div>
          {discount > 0 && applied && (
            <div className="flex justify-between gap-3">
              <dt className="sf-muted">{withCode(m.store.track.discountCode, applied.code)}</dt>
              <dd className="whitespace-nowrap">−{money(discount, locale)}</dd>
            </div>
          )}
          <div className="flex items-baseline justify-between gap-3 border-t sf-line pt-3 mt-1">
            <dt className="font-bold">{t.total}</dt>
            <dd className="sf-price text-xl">{money(total, locale)}</dd>
          </div>
        </dl>
        {/* "يكمّل طلبك" (Pro, when the store keeps suggestions on): one tap adds. */}
        <Suggestions
          slug={slug}
          items={offerData.suggestions}
          title={m.store.offers.suggestTitle}
          inCard
          className="mt-6 pt-5 border-t sf-line"
          saving={bundleSaving}
        />
      </aside>
    </div>
    </>
  );
}

/* ---------- Automatic offers (Pro) ---------- */

type StoreOffers = { offers: Offer[]; suggestions: SuggestItem[] };
const NO_OFFERS: StoreOffers = { offers: [], suggestions: [] };

/**
 * The store's live offers and "يكمّل طلبك" suggestions, fetched once when the form opens (with the cart's product ids).
 * The API answers empty lists for Basic stores; if the request fails the checkout simply shows no offers (the order API
 * still applies them, and the order page shows what was applied).
 */
function useStoreOffers(slug: string): StoreOffers {
  const [data, setData] = useState<StoreOffers>(NO_OFFERS);
  useEffect(() => {
    const ids = [...new Set(readCart(slug).map((l) => l.productId))].slice(0, 30);
    const ctrl = new AbortController();
    fetch(`/api/s/${slug}/offers?ids=${encodeURIComponent(ids.join(","))}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((b: Partial<StoreOffers> | null) => {
        if (b && Array.isArray(b.offers)) setData({ offers: b.offers, suggestions: Array.isArray(b.suggestions) ? b.suggestions : [] });
      })
      .catch(() => {});
    return () => ctrl.abort();
  }, [slug]);
  return data;
}

/** "ضيف 8,000 د.ع وصير التوصيل مجاني" with a thin progress bar; "توصيل طلبك صار مجاني" once reached. */
function FreeDeliveryNudge({ progress, subtotal }: { progress: { min: number; missing: number; ratio: number }; subtotal: number }) {
  const { m, locale } = useI18n();
  const t = m.store.offers;
  const done = progress.missing <= 0;
  return (
    <div className="mt-5 grid gap-2" aria-live="polite">
      <p className="text-sm font-medium flex items-start gap-2 text-pretty">
        {done ? <CheckIcon className="sf-tick w-4 h-4 mt-[0.2em]" /> : <TruckIcon className="w-4 h-4 mt-[0.2em] shrink-0" />}
        <span>{done ? t.nudgeDone : f(t.nudge, { amount: money(progress.missing, locale) })}</span>
      </p>
      <div
        role="progressbar"
        aria-label={t.nudgeLabel}
        aria-valuemin={0}
        aria-valuemax={progress.min}
        aria-valuenow={Math.min(subtotal, progress.min)}
        aria-valuetext={done ? t.nudgeDone : f(t.nudge, { amount: money(progress.missing, locale) })}
        className="h-1.5 rounded-full overflow-hidden"
        style={{ background: "var(--sf-line)" }}
      >
        <span
          className="block h-full rounded-full motion-safe:transition-[width] motion-safe:duration-500"
          style={{ width: `${Math.round(progress.ratio * 100)}%`, background: "var(--accent)" }}
        />
      </div>
    </div>
  );
}

function SummaryLine({
  line: l,
  max,
  tracked,
  onQty,
}: {
  line: CartLine;
  /** Most pieces this line can have (stock left for the product, minus its other lines). */
  max: number;
  tracked: boolean;
  onQty: (line: CartLine, qty: number) => void;
}) {
  const { m, locale } = useI18n();
  const t = m.store.cart;
  const tc = m.store.checkout;
  const atMax = l.qty >= max;
  const maxId = useId();
  return (
    <li className="flex gap-3.5" data-line={l.key}>
      <span className="sf-ph block w-16 h-20 shrink-0 overflow-hidden" style={{ borderRadius: "min(var(--sf-radius), 10px)", background: "var(--sf-bg)" }}>
        {l.image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imgUrl(l.image, 160)!} width={64} height={80} alt="" decoding="async" className="sf-img w-full h-full object-cover" />
        )}
      </span>
      <div className="flex-1 min-w-0 grid content-between gap-2">
        <div>
          <p className="font-medium leading-snug line-clamp-2">{l.name}</p>
          {Object.values(l.choices).length > 0 && <p className="sf-muted text-sm mt-0.5">{Object.values(l.choices).join(m.store.listSep)}</p>}
        </div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1" role="group" aria-label={f(t.qtyOf, { qty: num(l.qty, locale) })}>
            {/* At one piece, "less" takes the item out of the bag: the icon and the label say so. */}
            <button
              type="button"
              className="sf-qty"
              onClick={() => onQty(l, l.qty - 1)}
              aria-label={l.qty <= 1 ? f(tc.removeItem, { name: l.name }) : f(t.lessItem, { name: l.name })}
            >
              {l.qty <= 1 ? <TrashIcon className="w-4 h-4" /> : <MinusIcon className="w-4 h-4" />}
            </button>
            <span className="w-7 text-center font-medium tabular-nums">{num(l.qty, locale)}</span>
            <button
              type="button"
              className="sf-qty"
              // aria-disabled keeps it focusable (a disabled button drops focus to the page body).
              onClick={() => {
                if (!atMax) onQty(l, l.qty + 1);
              }}
              aria-disabled={atMax || undefined}
              aria-label={f(t.moreItem, { name: l.name })}
              aria-describedby={atMax && tracked ? maxId : undefined}
              style={atMax ? { opacity: 0.4, cursor: "not-allowed" } : undefined}
            >
              <PlusIcon className="w-4 h-4" />
            </button>
          </div>
          <span className="font-semibold whitespace-nowrap tabular-nums">{money(l.price * l.qty, locale)}</span>
        </div>
        {atMax && tracked && (
          <p id={maxId} className="sf-muted text-sm">
            {f(m.store.stock.max, { n: num(max, locale) })}
          </p>
        )}
      </div>
    </li>
  );
}
