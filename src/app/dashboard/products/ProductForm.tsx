"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { ImageUploader } from "@/components/ImageUploader";
import { SubmitButton, keepFormValues } from "@/components/FormBits";
import { useI18n } from "@/i18n/client";
import { f, num } from "@/i18n/format";
import type { Product, ProductOption } from "@/lib/db";
import { saveProduct, type ActionState } from "../actions";
import { AiDescribe } from "./AiDescribe";
import { PriceInput } from "./PriceInput";
import { useLeaveGuard } from "./useLeaveGuard";
import { useHiddenValue } from "../design/useHiddenValue";
import { CARD, H2, Icon, Notice } from "../_ui/kit";

/** What the form holds, as typed (prices stay raw text: the server parses them). */
type Values = {
  name: string;
  price: string;
  compare_price: string;
  cost_price: string;
  category: string;
  description: string;
  images: string[];
  options: ProductOption[];
  track_stock: boolean;
  stock: string;
  is_visible: boolean;
};

/** The saved cost price as text ("" when none). Read loosely: the column came with the profit report. */
function costOf(product?: Product): string {
  const v = (product as { cost_price?: number | null } | undefined)?.cost_price;
  return v != null ? String(v) : "";
}

/** New-product form only: survives an Android tab reload (sessionStorage, this tab only). */
const DRAFT_KEY = "bayo:new-product";

function readDraft(): Values | null {
  try {
    const raw = window.sessionStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as Partial<Values>;
    const str = (v: unknown) => (typeof v === "string" ? v : "");
    return {
      name: str(d.name),
      price: str(d.price),
      compare_price: str(d.compare_price),
      cost_price: str(d.cost_price),
      category: str(d.category),
      description: str(d.description),
      images: Array.isArray(d.images) ? d.images.filter((x): x is string => typeof x === "string").slice(0, 10) : [],
      options: Array.isArray(d.options)
        ? d.options
            .filter((o): o is ProductOption => !!o && typeof o.name === "string" && Array.isArray(o.values))
            .map((o) => ({ name: o.name, values: o.values.filter((v): v is string => typeof v === "string") }))
        : [],
      track_stock: d.track_stock === true,
      stock: str(d.stock),
      is_visible: d.is_visible !== false,
    };
  } catch {
    return null;
  }
}
/** The form's fields as a draft (the options travel in their hidden JSON input). */
function valuesOf(fd: FormData): Values {
  const g = (k: string) => String(fd.get(k) ?? "");
  let options: ProductOption[] = [];
  try {
    const parsed = JSON.parse(g("options") || "[]");
    if (Array.isArray(parsed)) options = parsed;
  } catch {
    /* keep none */
  }
  return {
    name: g("name"),
    price: g("price"),
    compare_price: g("compare_price"),
    cost_price: g("cost_price"),
    category: g("category"),
    description: g("description"),
    images: g("images").split(",").filter(Boolean),
    options,
    track_stock: fd.get("track_stock") === "on",
    stock: g("stock"),
    is_visible: fd.get("is_visible") === "on",
  };
}
function keepDraft(v: Values) {
  try {
    window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(v));
  } catch {
    /* storage full or private mode: the leave warning still protects the typing */
  }
}
function clearDraft() {
  try {
    window.sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    /* private mode: nothing was kept */
  }
}

export function ProductForm({ product, categories, aiEnabled }: { product?: Product; categories: string[]; aiEnabled?: boolean }) {
  // A saved draft is read after mounting (sessionStorage isn't there on the server); the form then re-mounts with it.
  const [draft, setDraft] = useState<Values | null>(null);
  useEffect(() => {
    if (product) return;
    const d = readDraft();
    if (d) queueMicrotask(() => setDraft(d));
  }, [product]);
  return (
    <ProductFormInner
      key={draft ? "draft" : "fresh"}
      product={product}
      categories={categories}
      aiEnabled={aiEnabled}
      draft={draft}
      onDiscard={() => {
        clearDraft();
        setDraft(null);
      }}
    />
  );
}

function ProductFormInner({
  product,
  categories,
  aiEnabled,
  draft,
  onDiscard,
}: {
  product?: Product;
  categories: string[];
  aiEnabled?: boolean;
  draft: Values | null;
  onDiscard: () => void;
}) {
  const { m, locale } = useI18n();
  const t = m.dashboard.form;
  const s = m.dashboard.stock;
  const x = m.dashboard.productsExtra;
  const init: Values = draft ?? {
    name: product?.name ?? "",
    price: product ? String(product.price) : "",
    compare_price: product?.compare_price != null ? String(product.compare_price) : "",
    // Not in the shared Product type yet (column added with the profit report).
    cost_price: costOf(product),
    category: product?.category ?? "",
    description: product?.description ?? "",
    images: product?.images ?? [],
    options: product?.options ?? [],
    track_stock: product?.stock != null,
    stock: product?.stock != null ? String(product.stock) : "",
    is_visible: product ? product.is_draft || product.is_visible : true,
  };
  const formRef = useRef<HTMLFormElement>(null);
  const [options, setOptions] = useState<ProductOption[]>(init.options);
  const [tracking, setTracking] = useState(init.track_stock);
  /** Bumped on every edit: marks the form dirty and (new product) re-saves the draft. */
  const [rev, setRev] = useState(0);
  const images = useHiddenValue(formRef, "images", init.images.join(","));
  const dirty = !!draft || rev > 0 || images !== init.images.join(",") || JSON.stringify(options) !== JSON.stringify(init.options);
  const leavingRef = useLeaveGuard(dirty, x.leave);

  // New product: keep a copy in this tab after each edit (a phone may reload the tab when the camera opens).
  useEffect(() => {
    if (product || !dirty) return;
    const id = window.setTimeout(() => {
      if (formRef.current) keepDraft(valuesOf(new FormData(formRef.current)));
    }, 300);
    return () => window.clearTimeout(id);
  }, [product, dirty, rev, images, options]);

  const [state, action] = useActionState<ActionState, FormData>(async (prev, fd) => {
    // A successful save redirects to the list: nothing to warn about or keep.
    leavingRef.current = true;
    if (!product) clearDraft();
    const r = await saveProduct(prev, fd);
    // Still here (the server said what to fix): keep warning and keep the draft.
    leavingRef.current = false;
    if (!product) keepDraft(valuesOf(fd));
    return r;
  }, undefined);
  const err = (k: string) => state?.field === k;
  // Quick-add presets in the merchant's language (what they type is what customers see).
  const presets: ProductOption[] = [t.presets.size, t.presets.color];

  const updateOption = (i: number, patch: Partial<ProductOption>) =>
    setOptions((prev) => prev.map((o, j) => (j === i ? { ...o, ...patch } : o)));

  return (
    <form
      ref={formRef}
      action={action}
      onReset={keepFormValues}
      onChange={() => setRev((n) => n + 1)}
      className="grid gap-6"
      noValidate
    >
      {product && <input type="hidden" name="id" value={product.id} />}
      <input type="hidden" name="options" value={JSON.stringify(options)} />

      {draft && (
        <Notice tone="info" className="justify-between">
          <p className="flex-1 min-w-[12rem]">{x.restored}</p>
          <button type="button" onClick={onDiscard} className="btn btn-sm btn-quiet min-h-11 sm:min-h-10">
            {x.restoredClear}
          </button>
        </Notice>
      )}

      {state?.error && (
        <Notice tone="bad">{state.error}</Notice>
      )}

      <section className={`${CARD} grid gap-5`}>
        <ImageUploader name="images" initial={init.images} label={t.images} />
        {err("images") && <p role="alert" className="text-sm font-medium text-bad -mt-3">{t.imagesRequired}</p>}

        <label className="field">
          <span>{t.name}</span>
          <input name="name" className="input" defaultValue={init.name} placeholder={t.namePlaceholder} aria-invalid={err("name") || undefined} />
        </label>

        {/* items-start: the help line under one field must not stretch the other input. */}
        <div className="grid sm:grid-cols-2 gap-5 items-start">
          <label className="field">
            <span>{t.price}</span>
            <PriceInput name="price" className="input" defaultValue={init.price} placeholder="25000" aria-invalid={err("price") || undefined} />
          </label>
          <label className="field">
            <span>{t.comparePrice}</span>
            <PriceInput name="compare_price" className="input" defaultValue={init.compare_price} placeholder="30000" aria-invalid={err("compare_price") || undefined} />
            <small>{t.compareHelp}</small>
          </label>
        </div>

        {/* Cost price: private to the merchant, feeds the profit report (orders keep the cost they were placed at). */}
        <label className="field sm:max-w-[calc(50%-0.625rem)]">
          <span>{m.dashboard.reports.costField.label}</span>
          <PriceInput name="cost_price" className="input" defaultValue={init.cost_price} placeholder="18000" allowZero aria-invalid={err("cost_price") || undefined} />
          <small>{m.dashboard.reports.costField.help}</small>
        </label>

        <label className="field">
          <span>{t.category}</span>
          <input name="category" className="input" list="cats" defaultValue={init.category} placeholder={t.categoryPlaceholder} />
          <datalist id="cats">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <small>{t.categoryHelp}</small>
        </label>

        {/* A div, not a label: the AI button must not sit inside the textarea's label. */}
        <div className="field">
          <label htmlFor="product-description" className="font-medium text-[0.95rem]">{t.description}</label>
          <textarea id="product-description" name="description" className="input" defaultValue={init.description} placeholder={t.descriptionPlaceholder} />
          <AiDescribe textareaId="product-description" enabled={aiEnabled} />
        </div>
      </section>

      <section className={`${CARD} grid gap-4`}>
        <div>
          <h2 className={H2}>{t.optionsTitle}</h2>
          <p className="mt-1 text-sm text-muted">{t.optionsHelp}</p>
        </div>
        {options.map((o, i) => (
          // Phones: each option is its own card so name, values and remove read as one group.
          <div key={i} className="grid sm:grid-cols-[180px_1fr_auto] gap-3 items-end rounded-[20px] bg-paper/70 p-4 sm:p-0 sm:bg-transparent sm:rounded-none">
            <label className="field">
              <span className="text-sm">{t.optionName}</span>
              <input className="input" value={o.name} onChange={(e) => updateOption(i, { name: e.target.value })} />
            </label>
            <label className="field">
              <span className="text-sm">{t.optionValues}</span>
              <input
                className="input"
                value={o.values.join(t.valuesSeparator)}
                onChange={(e) => updateOption(i, { values: e.target.value.split(/\s*[,،]\s*/) })}
              />
            </label>
            <button
              type="button"
              className="btn btn-sm btn-quiet text-bad justify-self-start sm:justify-self-auto max-sm:min-h-11 sm:mb-1"
              onClick={() => setOptions((p) => p.filter((_, j) => j !== i))}
            >
              {t.removeOption}
            </button>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          {presets
            .filter((p) => !options.some((o) => o.name === p.name))
            .map((p) => (
              <button key={p.name} type="button" className="btn btn-sm btn-quiet max-sm:min-h-11" onClick={() => setOptions((prev) => [...prev, p])}>
                <Icon name="plus" className="w-4 h-4" /> {p.name}
              </button>
            ))}
          <button type="button" className="btn btn-sm btn-quiet max-sm:min-h-11" onClick={() => setOptions((prev) => [...prev, { name: "", values: [] }])}>
            <Icon name="plus" className="w-4 h-4" /> {t.addOption}
          </button>
        </div>
      </section>

      {/* Stock: off = unlimited (stock null). On + a number = orders take from it; blank still means not tracked. */}
      <section className={`${CARD} grid gap-4`}>
        <label className="flex items-center gap-3 cursor-pointer">
          <input
            type="checkbox"
            name="track_stock"
            checked={tracking}
            onChange={(e) => setTracking(e.target.checked)}
            aria-controls="stock-qty"
            className="w-5 h-5 shrink-0 accent-[var(--color-bayo)]"
          />
          <span>
            <span className="font-semibold">{s.track}</span>
            <span className="block text-sm text-muted">{s.trackHelp}</span>
          </span>
        </label>
        <label id="stock-qty" className="field max-w-xs" hidden={!tracking}>
          <span>{s.qty}</span>
          <input
            name="stock"
            inputMode="numeric"
            autoComplete="off"
            className="input"
            defaultValue={init.stock}
            placeholder="10"
            disabled={!tracking}
            aria-invalid={err("stock") || undefined}
          />
          <small>{f(s.qtyHelp, { max: num(100000, locale) })}</small>
        </label>
      </section>

      <label className={`${CARD} flex items-center gap-3 cursor-pointer`}>
        <input type="checkbox" name="is_visible" defaultChecked={init.is_visible} className="w-5 h-5 shrink-0 accent-[var(--color-bayo)]" />
        <span>
          <span className="font-semibold">{t.visible}</span>
          <span className="block text-sm text-muted">{t.visibleHelp}</span>
        </span>
      </label>

      {/* Floats above the bottom nav on phones (64px + home-indicator inset); the shadow lifts it off the fields it passes over. */}
      <div className="sticky z-10 bottom-[calc(5rem+env(safe-area-inset-bottom))] md:static">
        <SubmitButton
          pending={t.saving}
          className="btn btn-primary w-full md:w-auto md:min-w-56 min-h-[52px] shadow-lift"
        >
          {product ? t.saveChanges : t.addProduct}
        </SubmitButton>
      </div>
    </form>
  );
}
