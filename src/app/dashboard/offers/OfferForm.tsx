"use client";

import { useActionState, useId, useState } from "react";
import { SubmitButton } from "@/components/FormBits";
import { useI18n } from "@/i18n/client";
import { count, f, money } from "@/i18n/format";
import { parseIqd } from "@/lib/money";
import { describeOffer, OFFER_LIMITS, parseOfferParams, type OfferKind } from "@/lib/order-hooks/offers";
import { deleteOffer, saveOffer, type OfferState } from "./actions";
import { CARD, H2, Icon, Notice } from "../_ui/kit";

export type PickProduct = { id: string; name: string; price: number; image: string | null; category: string };

/** An offer already saved (running, paused or scheduled), to warn before adding the same rule twice. */
export type ExistingOffer = { id: string; kind: OfferKind; params: unknown; label: string };

/** One spelling per rule (ids sorted), so two offers that do the same thing compare equal. null = not a valid rule. */
function ruleKey(kind: string, params: unknown) {
  const p = parseOfferParams(kind, params);
  if (!p) return null;
  const ids = "product_ids" in p && p.product_ids ? [...p.product_ids].sort() : null;
  return JSON.stringify({ kind, ...p, ...("product_ids" in p ? { product_ids: ids } : {}) });
}

/** What the edit form starts from (dates as Baghdad YYYY-MM-DD, "" = none). */
export type OfferInitial = { id: string; kind: OfferKind; params: Record<string, unknown>; starts: string; ends: string };

type V = {
  kind: OfferKind;
  minSubtotal: string;
  scope: "all" | "some";
  ids: string[];
  minQty: string;
  dtype: "percent" | "fixed";
  percent: string;
  fixed: string;
  bmode: "price" | "percent";
  bprice: string;
  bpercent: string;
  starts: string;
  ends: string;
};

const KINDS: OfferKind[] = ["free_delivery_over", "qty_discount", "bundle"];
const baghdadToday = () => new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);

function fromInitial(i?: OfferInitial): V {
  const p = i?.params ?? {};
  const str = (x: unknown) => (typeof x === "number" ? String(x) : "");
  const ids = Array.isArray(p.product_ids) ? (p.product_ids as string[]) : [];
  return {
    kind: i?.kind ?? "free_delivery_over",
    minSubtotal: str(p.min_subtotal),
    scope: i?.kind === "qty_discount" && ids.length ? "some" : "all",
    ids,
    minQty: str(p.min_qty) || "2",
    dtype: i?.kind === "qty_discount" && typeof p.fixed === "number" ? "fixed" : "percent",
    percent: i?.kind === "qty_discount" ? str(p.percent) : "",
    fixed: str(p.fixed),
    bmode: i?.kind === "bundle" && typeof p.percent === "number" ? "percent" : "price",
    bprice: str(p.price),
    bpercent: i?.kind === "bundle" ? str(p.percent) : "",
    starts: i?.starts ?? "",
    ends: i?.ends ?? "",
  };
}

/** The rule as the order API will read it, from what is typed now (null = not complete yet). For the live preview. */
function draftParams(v: V): Record<string, unknown> | null {
  const int = (s: string) => (/^\d+$/.test(s.trim()) ? Number(s.trim()) : null);
  if (v.kind === "free_delivery_over") {
    const min = parseIqd(v.minSubtotal);
    return min == null ? null : { min_subtotal: min };
  }
  if (v.kind === "qty_discount") {
    const base = { product_ids: v.scope === "all" ? null : v.ids, min_qty: int(v.minQty) };
    return v.dtype === "fixed" ? { ...base, fixed: parseIqd(v.fixed) } : { ...base, percent: int(v.percent) };
  }
  return v.bmode === "percent" ? { product_ids: v.ids, percent: int(v.bpercent) } : { product_ids: v.ids, price: parseIqd(v.bprice) };
}

/** Create (no `initial`) or edit an offer. Controlled, so a refused save keeps everything typed. */
export function OfferForm({
  products,
  initial,
  onDone,
  existing = [],
}: {
  products: PickProduct[];
  initial?: OfferInitial;
  onDone?: () => void;
  existing?: ExistingOffer[];
}) {
  const { m, locale } = useI18n();
  const t = m.dashboard.offers;
  const uid = useId();
  const [v, setV] = useState<V>(() => fromInitial(initial));
  const [state, action] = useActionState<OfferState, FormData>(async (prev, fd) => {
    const r = await saveOffer(prev, fd);
    if (r?.ok) {
      if (initial) onDone?.();
      else setV(fromInitial());
    }
    return r;
  }, undefined);
  const set = <K extends keyof V>(k: K, val: V[K]) => setV((cur) => ({ ...cur, [k]: val }));
  const err = (field: string) => (state?.error && state.field === field ? state.error : "");
  const a11y = (field: string) => (err(field) ? { "aria-invalid": true as const, "aria-describedby": `${uid}-${field}-e` } : {});
  const errLine = (field: string) =>
    err(field) ? (
      <p id={`${uid}-${field}-e`} role="alert" className="text-sm font-medium text-bad">
        {err(field)}
      </p>
    ) : null;

  const params = draftParams(v);
  const label = params ? describeOffer(m.store.offers.labels, { kind: v.kind, params }, locale) : "";
  // Same kind and same numbers as an offer already saved: say so (saving is still allowed, e.g. with other dates).
  const key = params ? ruleKey(v.kind, params) : null;
  const twin = key ? existing.find((o) => o.id !== initial?.id && ruleKey(o.kind, o.params) === key) : undefined;
  const picked = products.filter((p) => v.ids.includes(p.id));
  const full = picked.reduce((a, p) => a + p.price, 0);
  const bprice = parseIqd(v.bprice);
  const needsProducts = v.kind === "bundle" || (v.kind === "qty_discount" && v.scope === "some");

  const radio = (on: boolean) =>
    `flex items-center gap-2 rounded-[12px] px-3 min-h-12 cursor-pointer ring-1 text-sm transition-colors duration-(--dur-fast) ${
      on ? "ring-2 ring-bayo bg-chip font-semibold" : "ring-field bg-surface hover:bg-chip"
    }`;
  const moneyPreview = (raw: string) => {
    const n = parseIqd(raw);
    if (n == null || !raw.trim() || String(n) === raw.trim()) return null;
    return (
      <small className="tabular-nums text-ink" aria-live="polite">
        {f(t.moneyPreview, { amount: money(n, locale) })}
      </small>
    );
  };

  const body = (
    <form action={action} className="grid gap-5" noValidate>
      {initial && <input type="hidden" name="id" value={initial.id} />}
      {v.ids.map((id) => (
        <input key={id} type="hidden" name="product_ids" value={id} />
      ))}

      <fieldset className="field">
        <legend className="font-medium text-[0.95rem] mb-1.5">{t.kind}</legend>
        <div className="grid sm:grid-cols-3 gap-2">
          {KINDS.map((k) => (
            <label key={k} className={`${radio(v.kind === k)} !items-start py-3`}>
              <input
                type="radio"
                name="kind"
                value={k}
                checked={v.kind === k}
                onChange={() => setV((cur) => ({ ...cur, kind: k, ids: k === "bundle" ? cur.ids.slice(0, OFFER_LIMITS.bundleMax) : cur.ids }))}
                className="w-4 h-4 mt-0.5 shrink-0 accent-bayo"
              />
              <span className="grid gap-0.5">
                <span>{t.kinds[k]}</span>
                <span className="text-muted font-normal text-[0.8rem] leading-snug">{t.kindHelp[k]}</span>
              </span>
            </label>
          ))}
        </div>
        {errLine("kind")}
      </fieldset>

      {v.kind === "free_delivery_over" && (
        <label className="field sm:max-w-sm">
          <span>{t.minSubtotal}</span>
          <input
            name="min_subtotal"
            className="input rtl:text-right"
            dir="ltr"
            autoComplete="off"
            maxLength={20}
            placeholder="50000"
            value={v.minSubtotal}
            onChange={(e) => set("minSubtotal", e.target.value)}
            {...a11y("min_subtotal")}
          />
          {errLine("min_subtotal") ?? <small>{t.minSubtotalHelp}</small>}
          {moneyPreview(v.minSubtotal)}
        </label>
      )}

      {v.kind === "qty_discount" && (
        <>
          <div className="grid sm:grid-cols-2 gap-5 items-start">
            <label className="field">
              <span>{t.minQty}</span>
              <input
                name="min_qty"
                className="input rtl:text-right"
                dir="ltr"
                inputMode="numeric"
                autoComplete="off"
                maxLength={3}
                placeholder="2"
                value={v.minQty}
                onChange={(e) => set("minQty", e.target.value)}
                {...a11y("min_qty")}
              />
              {errLine("min_qty") ?? <small>{t.minQtyHelp}</small>}
            </label>
            <fieldset className="field">
              <legend className="font-medium text-[0.95rem] mb-1.5">{t.discountType}</legend>
              <div className="grid grid-cols-2 gap-2">
                {(["percent", "fixed"] as const).map((d) => (
                  <label key={d} className={radio(v.dtype === d)}>
                    <input type="radio" name="dtype" value={d} checked={v.dtype === d} onChange={() => set("dtype", d)} className="w-4 h-4 shrink-0 accent-bayo" />
                    {d === "percent" ? t.percent : t.fixed}
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
          {v.dtype === "percent" ? (
            <label className="field sm:max-w-sm">
              <span>{t.percentValue}</span>
              <input
                name="percent"
                className="input rtl:text-right"
                dir="ltr"
                inputMode="numeric"
                autoComplete="off"
                maxLength={3}
                placeholder="10"
                value={v.percent}
                onChange={(e) => set("percent", e.target.value)}
                {...a11y("percent")}
              />
              {errLine("percent") ?? <small>{t.percentHelp}</small>}
            </label>
          ) : (
            <label className="field sm:max-w-sm">
              <span>{t.fixedValue}</span>
              <input
                name="fixed"
                className="input rtl:text-right"
                dir="ltr"
                autoComplete="off"
                maxLength={20}
                placeholder="5000"
                value={v.fixed}
                onChange={(e) => set("fixed", e.target.value)}
                {...a11y("fixed")}
              />
              {errLine("fixed") ?? <small>{t.fixedHelp}</small>}
              {moneyPreview(v.fixed)}
            </label>
          )}
          <fieldset className="field">
            <legend className="font-medium text-[0.95rem] mb-1.5">{t.products}</legend>
            <div className="grid grid-cols-2 gap-2 sm:max-w-md">
              {(["all", "some"] as const).map((s) => (
                <label key={s} className={radio(v.scope === s)}>
                  <input type="radio" name="scope" value={s} checked={v.scope === s} onChange={() => set("scope", s)} className="w-4 h-4 shrink-0 accent-bayo" />
                  {s === "all" ? t.allProducts : t.pickProducts}
                </label>
              ))}
            </div>
          </fieldset>
        </>
      )}

      {v.kind === "bundle" && (
        <div className="grid sm:grid-cols-2 gap-5 items-start">
          <fieldset className="field">
            <legend className="font-medium text-[0.95rem] mb-1.5">{t.bundleMode}</legend>
            <div className="grid grid-cols-2 gap-2">
              {(["price", "percent"] as const).map((b) => (
                <label key={b} className={radio(v.bmode === b)}>
                  <input type="radio" name="bmode" value={b} checked={v.bmode === b} onChange={() => set("bmode", b)} className="w-4 h-4 shrink-0 accent-bayo" />
                  {b === "price" ? t.bundlePriceMode : t.bundlePercentMode}
                </label>
              ))}
            </div>
          </fieldset>
          {v.bmode === "price" ? (
            <label className="field">
              <span>{t.bundlePrice}</span>
              <input
                name="bprice"
                className="input rtl:text-right"
                dir="ltr"
                autoComplete="off"
                maxLength={20}
                placeholder="45000"
                value={v.bprice}
                onChange={(e) => set("bprice", e.target.value)}
                {...a11y("bprice")}
              />
              {errLine("bprice") ??
                (picked.length >= 2 && bprice != null && bprice < full ? (
                  <small className="tabular-nums text-ink" aria-live="polite">
                    {f(t.bundleFull, { full: money(full, locale), price: money(bprice, locale), save: money(full - bprice, locale) })}
                  </small>
                ) : (
                  <small>{t.bundlePriceHelp}</small>
                ))}
            </label>
          ) : (
            <label className="field">
              <span>{t.percentValue}</span>
              <input
                name="bpercent"
                className="input rtl:text-right"
                dir="ltr"
                inputMode="numeric"
                autoComplete="off"
                maxLength={3}
                placeholder="10"
                value={v.bpercent}
                onChange={(e) => set("bpercent", e.target.value)}
                {...a11y("bpercent")}
              />
              {errLine("bpercent") ?? <small>{t.percentHelp}</small>}
            </label>
          )}
        </div>
      )}

      {needsProducts && (
        <ProductPicker
          products={products}
          ids={v.ids}
          max={v.kind === "bundle" ? OFFER_LIMITS.bundleMax : OFFER_LIMITS.maxIds}
          onChange={(ids) => set("ids", ids)}
          hint={v.kind === "bundle" ? t.bundlePick : ""}
          error={errLine("products")}
        />
      )}

      <fieldset className="field">
        <legend className="sr-only">{`${t.starts} / ${t.ends}`}</legend>
        <div className="grid grid-cols-2 gap-4 sm:max-w-md">
          <label className="field">
            <span>{t.starts}</span>
            <input name="starts" type="date" className="input" value={v.starts} onChange={(e) => set("starts", e.target.value)} {...a11y("dates")} />
          </label>
          <label className="field">
            <span>{t.ends}</span>
            <input name="ends" type="date" className="input" min={v.starts || baghdadToday()} value={v.ends} onChange={(e) => set("ends", e.target.value)} {...a11y("dates")} />
          </label>
        </div>
        {errLine("dates") ?? <small>{t.datesHelp}</small>}
      </fieldset>

      {label && (
        <p className="rounded-[20px] bg-paper/70 px-4 py-3 text-sm flex items-start gap-2" aria-live="polite">
          <Icon name="sparkle" className="w-[18px] h-[18px] text-bayo mt-px" />
          <span>{f(t.preview, { label })}</span>
        </p>
      )}
      {twin && (
        <Notice tone="warn">
          <span className="flex-1 min-w-[12rem]">{f(t.duplicate, { label: twin.label })}</span>
        </Notice>
      )}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1">
        <SubmitButton className={initial ? "btn btn-sm btn-primary max-sm:min-h-11" : "btn btn-primary max-sm:w-full"} pending={m.common.loading}>
          {initial ? t.save : t.create}
        </SubmitButton>
        {initial && (
          <button type="button" className="btn btn-sm btn-quiet max-sm:min-h-11" onClick={onDone}>
            {t.cancel}
          </button>
        )}
        {state && (state.ok || (state.error && !state.field)) && (
          <p key={state.at} role={state.error ? "alert" : "status"} className={`text-sm font-medium ${state.error ? "text-bad" : "text-ok"}`}>
            {state.error ?? state.ok}
          </p>
        )}
      </div>
    </form>
  );

  if (initial) return <div className="mt-1 rounded-[20px] bg-paper/70 p-4">{body}</div>;
  return (
    <section className={CARD} aria-labelledby={`${uid}-new`}>
      <h2 id={`${uid}-new`} className={H2}>
        {t.newTitle}
      </h2>
      <div className="mt-5">{body}</div>
    </section>
  );
}

/** Search + checkbox list of the store's products. `max` caps how many can be ticked (bundles: 4). */
function ProductPicker({
  products,
  ids,
  max,
  onChange,
  hint,
  error,
}: {
  products: PickProduct[];
  ids: string[];
  max: number;
  onChange: (ids: string[]) => void;
  hint: string;
  error: React.ReactNode;
}) {
  const { m, locale } = useI18n();
  const t = m.dashboard.offers;
  const [q, setQ] = useState("");
  const uid = useId();
  if (!products.length) return <p className="text-sm text-muted">{t.noStoreProducts}</p>;
  const needle = q.trim().toLowerCase();
  const list = needle ? products.filter((p) => p.name.toLowerCase().includes(needle) || p.category.toLowerCase().includes(needle)) : products;
  const full = ids.length >= max;
  const toggle = (id: string) => onChange(ids.includes(id) ? ids.filter((x) => x !== id) : full ? ids : [...ids, id]);
  return (
    <fieldset className="field">
      <legend className="font-medium text-[0.95rem] mb-1.5">{t.products}</legend>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <small className="tabular-nums" aria-live="polite">
          {ids.length ? count(ids.length, t.pickedCount, locale) : hint || t.pickProducts}
        </small>
        {hint && ids.length > 0 && <small>{hint}</small>}
      </div>
      <input
        type="search"
        className="input"
        placeholder={t.search}
        aria-label={t.search}
        aria-controls={`${uid}-list`}
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <ul id={`${uid}-list`} className="max-h-72 overflow-y-auto rounded-[20px] border border-line bg-surface divide-y divide-line">
        {list.length === 0 && <li className="px-4 py-3 text-sm text-muted">{t.noProducts}</li>}
        {list.map((p) => {
          const on = ids.includes(p.id);
          const off = !on && full;
          return (
            <li key={p.id}>
              <label className={`flex items-center gap-3 px-4 min-h-14 py-2 ${off ? "opacity-50 cursor-not-allowed" : "cursor-pointer hover:bg-chip"}`}>
                <input type="checkbox" checked={on} disabled={off} onChange={() => toggle(p.id)} className="w-4 h-4 shrink-0 accent-bayo" />
                {p.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/img/${p.image}`} alt="" className="w-10 h-10 shrink-0 rounded-[12px] object-cover bg-chip" />
                ) : (
                  <span aria-hidden className="w-10 h-10 shrink-0 rounded-[12px] bg-chip" />
                )}
                <span className="flex-1 min-w-0 text-sm">
                  <span className="block truncate font-medium">{p.name}</span>
                  {p.category && <span className="block truncate text-muted text-xs">{p.category}</span>}
                </span>
                <span className="text-sm tabular-nums text-muted shrink-0">{money(p.price, locale)}</span>
              </label>
            </li>
          );
        })}
      </ul>
      {error}
    </fieldset>
  );
}

/** Delete with a confirm step; past orders keep their own copy of the offer. */
export function DeleteOfferButton({ id, label }: { id: string; label: string }) {
  const { m } = useI18n();
  const t = m.dashboard.offers;
  return (
    <form
      action={deleteOffer}
      onSubmit={(e) => {
        if (!window.confirm(f(t.confirmRemove, { label }))) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <SubmitButton className="btn btn-sm btn-quiet text-bad max-sm:min-h-11" pending={m.common.loading}>
        <span aria-hidden>{t.remove}</span>
        <span className="sr-only">{f(t.removeLabel, { label })}</span>
      </SubmitButton>
    </form>
  );
}

/** "تعديل" link that opens the same builder inline, prefilled. */
export function EditOffer({
  products,
  initial,
  label,
  existing,
}: {
  products: PickProduct[];
  initial: OfferInitial;
  label: string;
  existing?: ExistingOffer[];
}) {
  const { m } = useI18n();
  const t = m.dashboard.offers;
  const [open, setOpen] = useState(false);
  if (open) return <OfferForm products={products} initial={initial} existing={existing} onDone={() => setOpen(false)} />;
  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      aria-expanded={false}
      aria-label={f(t.editLabel, { label })}
      className="inline-flex min-h-11 items-center text-sm font-medium text-bayo hover:underline underline-offset-4"
    >
      {t.edit}
    </button>
  );
}
